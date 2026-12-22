using System.Data;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Unicode;
using Dainynas.Catalog;
using Microsoft.EntityFrameworkCore;

if (args.Length != 1)
    throw new ArgumentException("Expected a catalog output directory.");

var connection = Environment.GetEnvironmentVariable("CATALOG_CONNECTION")
    ?? "Host=127.0.0.1;Port=55432;Database=catalog;Username=catalog;Password=local-catalog";
var options = new DbContextOptionsBuilder<CatalogDb>().UseNpgsql(connection).Options;
await using var db = new CatalogDb(options);
await db.Database.EnsureCreatedAsync();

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

var json = new JsonSerializerOptions(JsonSerializerDefaults.Web)
{
    Encoder = JavaScriptEncoder.Create(UnicodeRanges.All)
};
const int schemaVersion = 1;
var snapshot = JsonSerializer.SerializeToUtf8Bytes(new { schemaVersion, performers, songs, albums }, json);
var revision = Convert.ToHexStringLower(SHA256.HashData(snapshot));
var directory = Directory.CreateDirectory(args[0]).FullName;
var file = $"{revision}.json";
var latest = Path.Combine(directory, "latest.json");
var previous = File.Exists(latest)
    ? JsonSerializer.Deserialize<Manifest>(await File.ReadAllBytesAsync(latest), json) : null;

void Publish(string name, byte[] bytes)
{
    var destination = Path.Combine(directory, name);
    var temp = destination + ".tmp";
    File.WriteAllBytes(temp, bytes);
    File.Move(temp, destination, overwrite: true);
}

using var compressed = new MemoryStream();
using (var gzip = new GZipStream(compressed, CompressionLevel.SmallestSize, leaveOpen: true))
    gzip.Write(snapshot);

Publish(file, snapshot);
Publish(file + ".gz", compressed.ToArray());
var url = "/catalog/" + file;
if (previous?.Revision != revision || previous.SchemaVersion != schemaVersion ||
    previous.Size != snapshot.Length || previous.Url != url)
{
    var manifest = new Manifest(schemaVersion, revision, DateTimeOffset.UtcNow, snapshot.Length, url);
    Publish("latest.json", JsonSerializer.SerializeToUtf8Bytes(manifest, json));
    // Keep superseded snapshots out of the next static site build.
    if (previous is not null && previous.Revision != revision &&
        System.Text.RegularExpressions.Regex.IsMatch(previous.Revision, "^[a-f0-9]{64}$"))
    {
        var old = Path.Combine(directory, previous.Revision + ".json");
        File.Delete(old);
        File.Delete(old + ".gz");
    }
}
Console.WriteLine($"{performers.Count} performers, {songs.Count} songs, {albums.Count} albums");
Console.WriteLine($"{revision} ({snapshot.Length} bytes, gzip {compressed.Length})");

record Manifest(int SchemaVersion, string Revision, DateTimeOffset PublishedAt, int Size, string Url);
