using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

public enum PublicationState { Pending, Cancelled, Rejected, Approved, Published }

public record SongContent(string Title, int? RecordingYear, string? RecordingPlace,
    string? Lyrics, string? AudioUrl, string? ExternalArchiveUrl)
{
    public static SongContent From(PersonalSong s) => new(s.Title, s.RecordingYear, s.RecordingPlace,
        s.Lyrics, s.AudioUrl, s.ExternalArchiveUrl);
}

// Keep only the fields selected for disclosure in the review snapshots.
// Source IDs survive deletion of the personal original without cascading to public data.
public sealed class PublicationRequest
{
    public int Id { get; set; }
    public Guid Key { get; set; } = Guid.NewGuid();
    public int OwnerId { get; set; }
    public int SongId { get; set; }
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public PublicationState State { get; set; }
    public required string SongJson { get; set; }
    public required string PerformerJson { get; set; }
    public int? PublicPerformerId { get; set; }
    public Guid? ProposalId { get; set; }
    public PerformerProposal? Proposal { get; set; }
    public PublicationDecision? Decision { get; set; }
    public PublicationJob? Job { get; set; }
    public PublicationLink? Link { get; set; }

    public SongContent Song => JsonSerializer.Deserialize<SongContent>(SongJson)!;
    public PerformerInput Performer => JsonSerializer.Deserialize<PerformerInput>(PerformerJson)!;
    public int? Target => PublicPerformerId ?? Proposal?.PublicPerformerId;
    public object Summary() => new
    {
        Id, Status = State.ToString(), SubmittedAt, Decision?.Note, DecidedAt = Decision?.CreatedAt,
        Link?.PublicSongId, Link?.PublishedAt, Link?.Revision
    };

    public static void Configure(ModelBuilder builder)
    {
        var requests = builder.Entity<PublicationRequest>();
        requests.Property(r => r.State).HasConversion<string>();
        requests.HasOne<Account>().WithMany().HasForeignKey(r => r.OwnerId);
        requests.HasIndex(r => r.Key).IsUnique();
        requests.HasIndex(r => new { r.OwnerId, r.SongId }).IsUnique()
            .HasFilter(""" "State" IN ('Pending','Approved','Published') """);
        requests.HasOne(r => r.Decision).WithOne().HasForeignKey<PublicationDecision>(d => d.Id);
        requests.HasOne(r => r.Job).WithOne().HasForeignKey<PublicationJob>(j => j.Id);
        requests.HasOne(r => r.Link).WithOne().HasForeignKey<PublicationLink>(l => l.Id);
        builder.Entity<PublicationLink>().HasIndex(l => l.PublicSongId).IsUnique();
        builder.Entity<PublicationJob>().HasIndex(j => j.NextAttempt);
    }
}

public sealed class PerformerProposal
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public int PerformerId { get; set; }
    public required string Snapshot { get; set; }
    public int? PublicPerformerId { get; set; }
    public bool Resolved { get; set; }
}

public sealed class PublicationDecision
{
    public int Id { get; set; }
    public int ModeratorId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool Approved { get; set; }
    public string? Note { get; set; }
    public int? ExistingPerformerId { get; set; }
}

public sealed class PublicationJob
{
    public int Id { get; set; }
    public int Failures { get; set; }
    public DateTime? NextAttempt { get; set; } = DateTime.UtcNow;
}

public sealed class PublicationLink
{
    public int Id { get; set; }
    public int PublicSongId { get; set; }
    public int PublicPerformerId { get; set; }
    public DateTime PublishedAt { get; set; } = DateTime.UtcNow;
    public required string Revision { get; set; }
}
