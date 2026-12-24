using Dainynas.Catalog;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

// Jobs and decisions are committed together. The wake signal is only a latency
// optimization: restart and missed signals recover from the durable queue.
public sealed class PublicationWorker(IServiceScopeFactory scopes, IConfiguration configuration,
    IWebHostEnvironment host, PublishedCatalog published, ILogger<PublicationWorker> log) : BackgroundService
{
    readonly SemaphoreSlim signal = new(0, 1);
    static readonly TimeSpan[] delays = [TimeSpan.FromMinutes(1), TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(15)];

    public void Wake()
    {
        try { signal.Release(); } catch (SemaphoreFullException) { }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var delay = await ProcessNext();
                if (delay > TimeSpan.Zero) await signal.WaitAsync(delay, stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                log.LogError(ex, "Unable to process publication queue");
                await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
            }
        }
    }

    async Task<TimeSpan> ProcessNext()
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AccountsDb>();
        var next = await db.PublicationJobs.AsNoTracking().Where(j => j.NextAttempt != null)
            .OrderBy(j => j.NextAttempt).ThenBy(j => j.Id).FirstOrDefaultAsync();
        if (next?.NextAttempt is not DateTime at) return TimeSpan.FromMinutes(1);
        var delay = at - DateTime.UtcNow;
        if (delay > TimeSpan.Zero) return delay > TimeSpan.FromMinutes(1) ? TimeSpan.FromMinutes(1) : delay;

        await using var tx = await db.Database.BeginTransactionAsync();
        var owner = await db.PublicationRequests.Where(r => r.Id == next.Id).Select(r => r.OwnerId).SingleAsync();
        await db.LockAccount(owner);
        var r = await db.Requests.SingleAsync(r => r.Id == next.Id);
        if (r.State != PublicationState.Approved || r.Job?.NextAttempt is not DateTime due || due > DateTime.UtcNow)
            return TimeSpan.Zero;

        try
        {
            var connection = configuration.GetConnectionString("Catalog") ??
                (host.IsDevelopment() ? CatalogPublisher.Local : throw new InvalidOperationException("Set ConnectionStrings__Catalog."));
            if (string.IsNullOrWhiteSpace(published.DirectoryPath))
                throw new InvalidOperationException("Set Catalog__Directory.");
            var p = r.Performer;
            var s = r.Song;
            var performer = r.Target == null ? new Performer(0, p.Name, p.BirthYear, p.Residence, p.PhotoUrl, true) : null;
            var song = new Song(0, s.Title, r.Target ?? 0, s.RecordingYear, s.RecordingPlace, s.Lyrics,
                s.AudioUrl, s.ExternalArchiveUrl, true);

            var result = await CatalogPublisher.Run(connection, published.DirectoryPath,
                new Publication(r.Key, r.ProposalId, song, performer));
            var receipt = result.Receipt!;
            if (r.Proposal != null) r.Proposal.PublicPerformerId = receipt.PerformerId;
            r.Link = new PublicationLink
            {
                PublicSongId = receipt.SongId, PublicPerformerId = receipt.PerformerId, Revision = result.Revision
            };
            r.Job.NextAttempt = null;
            r.State = PublicationState.Published;
            log.LogInformation("Published request {Id} in catalog {Revision}", r.Id, result.Revision);
        }
        catch (Exception ex)
        {
            var failure = r.Job.Failures++;
            r.Job.NextAttempt = failure < delays.Length ? DateTime.UtcNow + delays[failure] : null;
            log.LogError(ex, "Publication {Id} failed. Next attempt {NextAttempt}", r.Id, r.Job.NextAttempt);
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return TimeSpan.Zero;
    }
}
