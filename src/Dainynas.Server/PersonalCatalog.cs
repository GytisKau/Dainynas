using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

public sealed class PersonalPerformer
{
    public int Id { get; set; }
    public int OwnerId { get; set; }
    public string Name { get; set; } = "";
    public int? BirthYear { get; set; }
    public string? Residence { get; set; }
    public string? PhotoUrl { get; set; }
}

public sealed class PersonalSong
{
    public int Id { get; set; }
    public int OwnerId { get; set; }
    public string Title { get; set; } = "";
    public int? PersonalPerformerId { get; set; }
    public int? PublicPerformerId { get; set; }
    public int? RecordingYear { get; set; }
    public string? RecordingPlace { get; set; }
    public string? Lyrics { get; set; }
    public string? AudioUrl { get; set; }
    public string? ExternalArchiveUrl { get; set; }
}

public sealed class PersonalAlbum
{
    public int Id { get; set; }
    public int OwnerId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public List<PersonalTrack> Tracks { get; set; } = [];
}

public sealed class PersonalTrack
{
    public int OwnerId { get; set; }
    public int AlbumId { get; set; }
    public int Position { get; set; }
    public int? PersonalSongId { get; set; }
    public int? PublicSongId { get; set; }
}

internal static class PersonalCatalog
{
    public static void Configure(ModelBuilder builder)
    {
        var performers = builder.Entity<PersonalPerformer>();
        var songs = builder.Entity<PersonalSong>();
        var albums = builder.Entity<PersonalAlbum>();
        var tracks = builder.Entity<PersonalTrack>();
        performers.HasOne<Account>().WithMany().HasForeignKey(p => p.OwnerId);
        songs.HasOne<Account>().WithMany().HasForeignKey(s => s.OwnerId);
        albums.HasOne<Account>().WithMany().HasForeignKey(a => a.OwnerId);

        // A private reference must share the owner's key, even outside the API.
        songs.ToTable(t => t.HasCheckConstraint("one_performer",
            """num_nonnulls("PublicPerformerId", "PersonalPerformerId") = 1"""));
        songs.HasOne<PersonalPerformer>().WithMany()
            .HasForeignKey(s => new { s.OwnerId, s.PersonalPerformerId })
            .HasPrincipalKey(p => new { p.OwnerId, p.Id }).OnDelete(DeleteBehavior.Restrict);

        tracks.HasKey(t => new { t.AlbumId, t.Position });
        tracks.ToTable(t => t.HasCheckConstraint("one_song",
            """num_nonnulls("PublicSongId", "PersonalSongId") = 1"""));
        tracks.HasIndex(t => new { t.AlbumId, t.PersonalSongId }).IsUnique();
        tracks.HasIndex(t => new { t.AlbumId, t.PublicSongId }).IsUnique();
        tracks.HasOne<PersonalAlbum>().WithMany(a => a.Tracks)
            .HasForeignKey(t => new { t.OwnerId, t.AlbumId })
            .HasPrincipalKey(a => new { a.OwnerId, a.Id }).OnDelete(DeleteBehavior.Cascade);
        tracks.HasOne<PersonalSong>().WithMany()
            .HasForeignKey(t => new { t.OwnerId, t.PersonalSongId })
            .HasPrincipalKey(s => new { s.OwnerId, s.Id }).OnDelete(DeleteBehavior.Restrict);
    }
}
