using System.Security.Cryptography;
using System.Text.Json;

namespace Dainynas.Server;

// Only resolve references against the files served to public catalog clients.
// Use the digest as a local filename, never a URL supplied by a caller.
public sealed class PublishedCatalog(IConfiguration configuration, IWebHostEnvironment host,
    ILogger<PublishedCatalog> logger)
{
    public string? DirectoryPath { get; } = configuration["Catalog:Directory"]
        ?? (host.IsDevelopment() ? Path.Combine(host.ContentRootPath, "..", "pwa", "public", "catalog") : null);

    record Manifest(int SchemaVersion, string Revision, long Size);
    record Entry(int Id);
    public record PublicPerformer(int Id, string Name, int? BirthYear, string? Residence, string? PhotoUrl);
    record Snapshot(int SchemaVersion, PublicPerformer[] Performers, Entry[] Songs);

    public async Task<PublicPerformer[]?> Performers() => (await Read())?.Performers;

    public async Task<bool?> Contains(bool performers, int[] ids)
    {
        if (ids.Length == 0) return true;
        var snapshot = await Read();
        if (snapshot == null) return null;
        var available = (performers ? snapshot.Performers.Select(p => p.Id) : snapshot.Songs.Select(s => s.Id)).ToHashSet();
        return ids.All(available.Contains);
    }

    async Task<Snapshot?> Read()
    {
        var directory = DirectoryPath;
        if (string.IsNullOrWhiteSpace(directory)) return null;
        try
        {
            var json = JsonSerializerOptions.Web;
            var manifest = JsonSerializer.Deserialize<Manifest>(
                await File.ReadAllBytesAsync(Path.Combine(directory, "latest.json")), json);
            if (manifest is not { SchemaVersion: 1, Revision.Length: 64 }
                || !manifest.Revision.All(char.IsAsciiHexDigit)) throw new InvalidDataException();
            var bytes = await File.ReadAllBytesAsync(Path.Combine(directory, manifest.Revision + ".json"));
            if (bytes.Length != manifest.Size || Convert.ToHexStringLower(SHA256.HashData(bytes)) != manifest.Revision)
                throw new InvalidDataException();
            var snapshot = JsonSerializer.Deserialize<Snapshot>(bytes, json);
            if (snapshot is not { SchemaVersion: 1, Performers: not null, Songs: not null })
                throw new InvalidDataException();
            return snapshot;
        }
        catch (Exception ex) when (ex is IOException or InvalidDataException or UnauthorizedAccessException or JsonException)
        {
            logger.LogWarning(ex, "Cannot validate references against the published catalog");
            return null;
        }
    }
}
