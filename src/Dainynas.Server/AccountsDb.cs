using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Dainynas.Server;

public static class Roles
{
    public const string User = "User", Moderator = "Moderator", Admin = "Admin";
    public static bool Valid(string? role) => role is User or Moderator or Admin;
}

public sealed class Account : IdentityUser<int>
{
    public string Role { get; set; } = Roles.User;
    public bool IsBlocked { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class RefreshSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public int UserId { get; set; }
    public Account User { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
}

// Keep consumed hashes until session expiry for replay detection.
public sealed class RefreshToken
{
    public required string Hash { get; set; }
    public Guid SessionId { get; set; }
    public RefreshSession Session { get; set; } = null!;
    public DateTime? ConsumedAt { get; set; }
}

public sealed class AccountsDb(DbContextOptions<AccountsDb> options)
    : IdentityUserContext<Account, int>(options)
{
    public const string Local = "Host=127.0.0.1;Port=55433;Database=accounts;Username=accounts;Password=local-accounts";
    public DbSet<RefreshSession> Sessions => Set<RefreshSession>();
    public DbSet<RefreshToken> Tokens => Set<RefreshToken>();
    public DbSet<PersonalPerformer> Performers => Set<PersonalPerformer>();
    public DbSet<PersonalSong> Songs => Set<PersonalSong>();
    public DbSet<PersonalAlbum> Albums => Set<PersonalAlbum>();
    public DbSet<PersonalTrack> Tracks => Set<PersonalTrack>();
    public DbSet<PublicationRequest> PublicationRequests => Set<PublicationRequest>();
    public DbSet<PublicationJob> PublicationJobs => Set<PublicationJob>();
    public DbSet<PublicationDecision> PublicationDecisions => Set<PublicationDecision>();
    public DbSet<PublicationLink> PublicationLinks => Set<PublicationLink>();
    public DbSet<PerformerProposal> PerformerProposals => Set<PerformerProposal>();

    public IQueryable<PublicationRequest> Requests => PublicationRequests
        .Include(r => r.Proposal).Include(r => r.Decision).Include(r => r.Job).Include(r => r.Link);
    public IQueryable<PublicationRequest> LockedRequests => PublicationRequests
        .Where(r => r.State == PublicationState.Pending || r.State == PublicationState.Approved);

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        var users = builder.Entity<Account>();
        users.ToTable("Accounts", table => table.HasCheckConstraint("role_valid",
            "\"Role\" IN ('User', 'Moderator', 'Admin')"));
        users.HasIndex(x => x.NormalizedEmail).IsUnique();
        builder.Entity<RefreshToken>().HasKey(t => t.Hash);
        builder.Entity<RefreshSession>().HasIndex(s => s.ExpiresAt);
        PersonalCatalog.Configure(builder);
        PublicationRequest.Configure(builder);
    }

    // All session changes take the account lock first, including login and revocation.
    public Task<Account?> LockAccount(int id) => Users
        .FromSqlInterpolated($"SELECT * FROM \"Accounts\" WHERE \"Id\" = {id} FOR UPDATE")
        .SingleOrDefaultAsync();

    public Task<int> RevokeAll(int userId) => Sessions
        .Where(s => s.UserId == userId && s.RevokedAt == null)
        .ExecuteUpdateAsync(set => set.SetProperty(s => s.RevokedAt, DateTime.UtcNow));
}

public sealed class DesignTimeDb : IDesignTimeDbContextFactory<AccountsDb>
{
    public AccountsDb CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<AccountsDb>()
        .UseNpgsql(Environment.GetEnvironmentVariable("ConnectionStrings__Accounts") ?? AccountsDb.Local).Options);
}
