using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

public record SubmitPublication([Required] SongContent Song, [Required] CatalogRef Performer,
    PerformerInput? Proposed, bool Confirmed);

public sealed partial class PersonalCatalogController
{
    IQueryable<PublicationRequest> MyRequests => db.Requests.Where(r => r.OwnerId == Owner);

    [HttpGet("publication-requests")]
    public async Task<IActionResult> History()
    {
        var requests = await MyRequests.OrderByDescending(r => r.Id).ToListAsync();
        return Ok(requests.Select(r => new { r.SongId, r.Song.Title, Publication = r.Summary() }));
    }

    [HttpGet("publication-requests/{id:int}")]
    public async Task<IActionResult> HistoryItem(int id)
    {
        var r = await MyRequests.SingleOrDefaultAsync(r => r.Id == id);
        return r == null ? NotFound() : Ok(new
        {
            r.SongId, r.Song, r.Performer, PublicPerformerId = r.Target, Publication = r.Summary()
        });
    }

    [HttpGet("publication-requests/performers")]
    public async Task<IActionResult> PublicPerformers() =>
        await published.Performers() is { } list ? Ok(list) : StatusCode(503);

    [HttpPost("songs/{id:int}/publication-requests")]
    public Task<IActionResult> Submit(int id, SubmitPublication input) => Write(async () =>
    {
        if (!input.Confirmed) return BadRequest();
        var song = await Songs.SingleOrDefaultAsync(s => s.Id == id);
        if (song == null) return NotFound();
        // Compare the reviewed preview with the current original while holding its owner lock.
        var content = SongContent.From(song);
        if (content != input.Song || await MyRequests.AnyAsync(r => r.SongId == id &&
            r.State != PublicationState.Rejected && r.State != PublicationState.Cancelled)) return Conflict();

        PerformerProposal? proposal = null;
        int? publicId = null;
        PerformerInput performer;
        if (input.Performer.Source == "public")
        {
            if (input.Proposed != null || (song.PublicPerformerId != null && song.PublicPerformerId != input.Performer.Id))
                return BadRequest();
            publicId = input.Performer.Id;
            var choices = await published.Performers();
            if (choices == null) return StatusCode(503);
            var p = choices.SingleOrDefault(p => p.Id == publicId);
            if (p == null) return BadRequest();
            performer = new(p.Name, p.BirthYear, p.Residence, p.PhotoUrl);
        }
        else
        {
            if (song.PersonalPerformerId != input.Performer.Id || input.Proposed == null) return BadRequest();
            var p = await Performers.SingleAsync(p => p.Id == input.Performer.Id);
            performer = input.Proposed;
            if (p.Name != performer.Name ||
                (performer.BirthYear != null && p.BirthYear != performer.BirthYear) ||
                (performer.Residence != null && p.Residence != performer.Residence) ||
                (performer.PhotoUrl != null && p.PhotoUrl != performer.PhotoUrl)) return Conflict();

            var shared = await MyRequests.FirstOrDefaultAsync(r => r.Proposal != null &&
                r.Proposal.PerformerId == p.Id && r.State != PublicationState.Rejected &&
                r.State != PublicationState.Cancelled);
            var snapshot = JsonSerializer.Serialize(performer);
            proposal = shared?.Proposal ?? new PerformerProposal { PerformerId = p.Id, Snapshot = snapshot };
            if (proposal.PublicPerformerId != null || proposal.Snapshot != snapshot) return Conflict();
        }

        var request = new PublicationRequest
        {
            OwnerId = Owner, SongId = id, Proposal = proposal, PublicPerformerId = publicId,
            SongJson = JsonSerializer.Serialize(content), PerformerJson = JsonSerializer.Serialize(performer)
        };
        db.PublicationRequests.Add(request);
        await db.SaveChangesAsync();
        return Created("/api/me/publication-requests/" + request.Id, request.Summary());
    });

    [HttpPost("publication-requests/{id:int}/cancel")]
    public Task<IActionResult> Cancel(int id) => Write(async () =>
    {
        var request = await MyRequests.SingleOrDefaultAsync(r => r.Id == id);
        if (request == null) return NotFound();
        if (request.State != PublicationState.Pending) return Conflict();
        request.State = PublicationState.Cancelled;
        await db.SaveChangesAsync();
        return NoContent();
    });
}
