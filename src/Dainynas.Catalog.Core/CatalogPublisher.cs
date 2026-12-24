using System.Data;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Unicode;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Catalog;

public record Publication(Guid Id, Guid? ProposalId, Song Song, Performer? NewPerformer);
public record ExportResult(string Revision, PublicationReceipt? Receipt, int Performers, int Songs, int Albums, int Size, int CompressedSize);

public static class CatalogPublisher
{
    public const string Local = "Host=127.0.0.1;Port=55432;Database=catalog;Username=catalog;Password=local-catalog";

    // One writer from database commit through the final manifest swap, including CLI exports.
    public static async Task<ExportResult> Run(string connection, string output, Publication? publication = null)
    {
        await using var db = new CatalogDb(new DbContextOptionsBuilder<CatalogDb>().UseNpgsql(connection).Options);
        await db.Database.OpenConnectionAsync();
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_lock(182322351)");
        try
        {
            // Only the CLI initializes and seeds a new catalog.
            if (publication == null) await db.Database.EnsureCreatedAsync();
            var receipt = publication == null ? null : await Apply(db, publication);
            return await Export(db, output, receipt);
        }
        finally
        {
            await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_unlock(182322351)");
        }
    }

    static async Task<PublicationReceipt> Apply(CatalogDb db, Publication publication)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        // Older static catalogs predate this table and were initialized with EnsureCreated.
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "PublicationReceipts" (
                "Id" uuid PRIMARY KEY, "ProposalId" uuid, "SongId" integer NOT NULL, "PerformerId" integer NOT NULL)
            """);
        var previous = await db.PublicationReceipts.FindAsync(publication.Id);
        if (previous != null)
        {
            await tx.CommitAsync();
            return previous;
        }

        // Two approved songs may share a proposal even if the first export failed.
        var linked = publication.ProposalId is Guid proposal
            ? await db.PublicationReceipts.Where(r => r.ProposalId == proposal)
                .Select(r => (int?)r.PerformerId).FirstOrDefaultAsync() : null;
        var performerId = linked ?? publication.Song.PerformerId;
        if (performerId == 0 && publication.NewPerformer is { } performer)
        {
            db.Performers.Add(performer);
            await db.SaveChangesAsync();
            performerId = performer.Id;
        }
        else if (!await db.Performers.AnyAsync(p => p.Id == performerId && p.Published))
            throw new InvalidDataException("Performer is unavailable.");

        var song = publication.Song with { PerformerId = performerId };
        db.Songs.Add(song);
        await db.SaveChangesAsync();
        var result = new PublicationReceipt(publication.Id, publication.ProposalId, song.Id, performerId);
        db.PublicationReceipts.Add(result);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return result;
    }

    static async Task<ExportResult> Export(CatalogDb db, string output, PublicationReceipt? receipt)
    {
        // Read every table from the same point in time. Project only public fields.
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead);
        var visiblePerformers = db.Performers.Where(p => p.Published);
        var visibleSongs = db.Songs.Where(s => s.Published && visiblePerformers.Any(p => p.Id == s.PerformerId));
        var performers = await visiblePerformers.OrderBy(p => p.Id)
            .Select(p => new { p.Id, p.Name, p.BirthYear, p.Residence, p.PhotoUrl }).ToListAsync();
        var songs = await visibleSongs.OrderBy(s => s.Id)
            .Select(s => new { s.Id, s.Title, s.PerformerId, s.RecordingYear, s.RecordingPlace,
                s.Lyrics, s.AudioUrl, s.ExternalArchiveUrl }).ToListAsync();
        var albums = await db.Albums.Where(a => a.Published &&
                !db.Tracks.Any(t => t.AlbumId == a.Id && !visibleSongs.Any(s => s.Id == t.SongId)))
            .OrderBy(a => a.Id)
            .Select(a => new { a.Id, a.Title, a.Description,
                SongIds = db.Tracks.Where(t => t.AlbumId == a.Id).OrderBy(t => t.Position).Select(t => t.SongId).ToArray() })
            .ToListAsync();
        await transaction.CommitAsync();

        // Do not advance latest.json to a revision that guests cannot safely use.
        static bool PublicLink(string? link) => link is null ||
            (Uri.TryCreate(link, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps &&
             uri.UserInfo.Length == 0 && !string.IsNullOrEmpty(uri.Host));

        if (performers.Any(p => p.Id <= 0 || string.IsNullOrWhiteSpace(p.Name) || !PublicLink(p.PhotoUrl)) ||
            songs.Any(s => s.Id <= 0 || string.IsNullOrWhiteSpace(s.Title) ||
                           !PublicLink(s.AudioUrl) || !PublicLink(s.ExternalArchiveUrl)) ||
            albums.Any(a => a.Id <= 0 || string.IsNullOrWhiteSpace(a.Title)))
            throw new InvalidDataException("Expected positive IDs, non-empty titles and public HTTPS URLs without credentials.");

        if (receipt != null && !songs.Any(s => s.Id == receipt.SongId && s.PerformerId == receipt.PerformerId))
            throw new InvalidDataException("Approved song is not visible.");

        var json = new JsonSerializerOptions(JsonSerializerDefaults.Web)
        {
            Encoder = JavaScriptEncoder.Create(UnicodeRanges.All)
        };
        const int schemaVersion = 1;
        var snapshot = JsonSerializer.SerializeToUtf8Bytes(new { schemaVersion, performers, songs, albums }, json);
        var revision = Convert.ToHexStringLower(SHA256.HashData(snapshot));
        var directory = Directory.CreateDirectory(output).FullName;
        var file = $"{revision}.json";
        var latest = Path.Combine(directory, "latest.json");
        var previous = File.Exists(latest)
            ? JsonSerializer.Deserialize<Manifest>(await File.ReadAllBytesAsync(latest), json) : null;

        void Publish(string name, byte[] bytes)
        {
            var destination = Path.Combine(directory, name);
            var temp = destination + ".tmp";
            try
            {
                File.WriteAllBytes(temp, bytes);
                File.Move(temp, destination, overwrite: true);
            }
            finally
            {
                if (File.Exists(temp)) File.Delete(temp);
            }
        }

        using var compressed = new MemoryStream();
        using (var gzip = new GZipStream(compressed, CompressionLevel.SmallestSize, leaveOpen: true))
            gzip.Write(snapshot);

        var url = "/catalog/" + file;
        var written = new List<string>();
        try
        {
            Publish(file, snapshot);
            written.Add(file);
            Publish(file + ".gz", compressed.ToArray());
            written.Add(file + ".gz");
            if (previous?.Revision != revision || previous.SchemaVersion != schemaVersion ||
                previous.Size != snapshot.Length || previous.Url != url)
            {
                var manifest = new Manifest(schemaVersion, revision, DateTimeOffset.UtcNow, snapshot.Length, url);
                Publish("latest.json", JsonSerializer.SerializeToUtf8Bytes(manifest, json));
            }
        }
        catch
        {
            // The manifest still points at the previous version. Never remove its files.
            if (previous?.Revision != revision)
                foreach (var name in written) File.Delete(Path.Combine(directory, name));
            throw;
        }
        // Keep superseded snapshots out of the next static site build.
        if (previous is not null && previous.Revision != revision &&
            System.Text.RegularExpressions.Regex.IsMatch(previous.Revision, "^[a-f0-9]{64}$"))
        {
            var old = Path.Combine(directory, previous.Revision + ".json");
            File.Delete(old);
            File.Delete(old + ".gz");
        }
        return new(revision, receipt, performers.Count, songs.Count, albums.Count, snapshot.Length, (int)compressed.Length);
    }

    record Manifest(int SchemaVersion, string Revision, DateTimeOffset PublishedAt, int Size, string Url);
}
