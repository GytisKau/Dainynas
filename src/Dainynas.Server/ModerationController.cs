using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

public record Review([MaxLength(2000)] string? Note, [Range(1, int.MaxValue)] int? PublicPerformerId);

[ApiController, Authorize(Roles = Roles.Moderator), Route("api/moderation/requests")]
public sealed class ModerationController(AccountsDb db, PublishedCatalog published, PublicationWorker worker)
    : ControllerBase
{
    int Actor => int.Parse(User.FindFirstValue("sub")!);
    IQueryable<PublicationRequest> Visible => db.Requests
        .Where(r => r.State != PublicationState.Cancelled && r.OwnerId != Actor);

    static object Row(PublicationRequest r) => new
    {
        r.Id, r.Song.Title, PerformerName = r.Performer.Name, r.SubmittedAt, Status = r.State.ToString(),
        NewPerformer = r.ProposalId != null && r.Target == null,
        Failed = r.Job is { NextAttempt: null } && r.State == PublicationState.Approved,
        r.Link?.PublicSongId
    };

    [HttpGet]
    public async Task<IActionResult> List()
    {
        var items = await Visible.OrderBy(r => r.SubmittedAt).ThenBy(r => r.Id).ToListAsync();
        return Ok(items.Select(Row));
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Item(int id)
    {
        var r = await Visible.SingleOrDefaultAsync(r => r.Id == id);
        if (r == null) return NotFound();
        var choices = await published.Performers();
        return Ok(new
        {
            Request = Row(r), r.Song, r.Performer, PublicPerformerId = r.Target,
            CanMatch = r.Proposal is { Resolved: false } && r.State == PublicationState.Pending,
            Performers = choices, r.Decision?.Note, DecidedAt = r.Decision?.CreatedAt,
            r.Job?.NextAttempt, r.Job?.Failures
        });
    }

    [HttpPost("{id:int}/approve")]
    public Task<IActionResult> Approve(int id, Review review) => Decide(id, review, true);

    [HttpPost("{id:int}/reject")]
    public Task<IActionResult> Reject(int id, Review review) => Decide(id, review, false);

    [HttpPost("{id:int}/retry")]
    public Task<IActionResult> Retry(int id) => Decide(id, null, true);

    async Task<IActionResult> Decide(int id, Review? review, bool approve)
    {
        if (!approve && string.IsNullOrWhiteSpace(review?.Note)) return BadRequest();
        var owner = await db.PublicationRequests.Where(r => r.Id == id).Select(r => (int?)r.OwnerId).SingleOrDefaultAsync();
        if (owner == null) return NotFound();
        if (Actor == owner) return Forbid();

        await using var tx = await db.Database.BeginTransactionAsync();
        // Same lock as submission, cancellation and profile changes. Read fresh state after waiting.
        var accounts = await db.Users.FromSqlInterpolated(
            $"""SELECT * FROM "Accounts" WHERE "Id" IN ({Actor}, {owner.Value}) ORDER BY "Id" FOR UPDATE""")
            .ToListAsync();
        var sid = Guid.Parse(User.FindFirstValue("sid")!);
        if (!accounts.Any(a => a.Id == Actor && a.Role == Roles.Moderator && !a.IsBlocked) ||
            !await db.Sessions.AnyAsync(s => s.Id == sid && s.UserId == Actor &&
                s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow)) return Unauthorized();

        var r = await db.Requests.SingleAsync(r => r.Id == id);
        if (review == null)
        {
            if (r.State != PublicationState.Approved || r.Job is not { NextAttempt: null }) return Conflict();
            r.Job.Failures = 0;
            r.Job.NextAttempt = DateTime.UtcNow;
        }
        else
        {
            if (r.State != PublicationState.Pending) return Conflict();
            if (approve)
            {
                var target = review.PublicPerformerId ?? r.PublicPerformerId;
                if (r.Proposal is { Resolved: false } proposal)
                {
                    proposal.Resolved = true;
                    proposal.PublicPerformerId = target;
                }
                else if (target != r.Target) return Conflict();

                if (target is int performer)
                {
                    var exists = await published.Contains(true, [performer]);
                    if (exists == null) return StatusCode(503);
                    if (!exists.Value) return BadRequest();
                }
                r.Job = new PublicationJob();
            }
            r.Decision = new PublicationDecision
            {
                ModeratorId = Actor, Approved = approve, Note = review.Note?.Trim(),
                ExistingPerformerId = approve ? r.Target : null
            };
            r.State = approve ? PublicationState.Approved : PublicationState.Rejected;
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        if (approve) worker.Wake();
        return NoContent();
    }
}
