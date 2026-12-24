using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

public sealed class HttpsLinkAttribute : ValidationAttribute
{
    public override bool IsValid(object? value)
    {
        if (value is not string raw) return value == null;
        var text = raw.Trim();
        return text.Length == 0 || (text.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
            && !text.Any(char.IsWhiteSpace) && Uri.IsWellFormedUriString(text, UriKind.Absolute)
            && Uri.TryCreate(text, UriKind.Absolute, out var url) && url.Host.Length > 0 && url.UserInfo == "");
    }
}

public record CatalogRef([Required, RegularExpression("public|personal")] string Source,
    [Range(1, int.MaxValue)] int Id)
{
    public static CatalogRef FromIds(int? personal, int? published) =>
        personal is int id ? new("personal", id) : new("public", published!.Value);
}

public record PerformerInput([Required, MaxLength(200)] string Name, [Range(1800, 2100)] int? BirthYear,
    [MaxLength(200)] string? Residence, [HttpsLink, MaxLength(2048)] string? PhotoUrl);
public record SongInput([Required, MaxLength(200)] string Title, [Required] CatalogRef Performer,
    [Range(1800, 2100)] int? RecordingYear, [MaxLength(200)] string? RecordingPlace,
    [MaxLength(50000)] string? Lyrics, [HttpsLink, MaxLength(2048)] string? AudioUrl,
    [HttpsLink, MaxLength(2048)] string? ExternalArchiveUrl);
public record AlbumInput([Required, MaxLength(200)] string Title, [MaxLength(2000)] string? Description,
    CatalogRef[]? Songs);

[ApiController, Authorize(Roles = Roles.User), Route("api/me")]
public sealed partial class PersonalCatalogController(AccountsDb db, PublishedCatalog published) : ControllerBase
{
    int Owner => int.Parse(User.FindFirstValue("sub")!);
    IQueryable<PersonalPerformer> Performers => db.Performers.Where(p => p.OwnerId == Owner);
    IQueryable<PersonalSong> Songs => db.Songs.Where(s => s.OwnerId == Owner);
    IQueryable<PersonalAlbum> Albums => db.Albums.Where(a => a.OwnerId == Owner);

    [HttpGet("catalog")]
    public async Task<IActionResult> Catalog()
    {
        // A concurrent edit must not split the snapshot across two versions.
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead);
        var requests = await MyRequests.OrderByDescending(r => r.Id).ToListAsync();
        var bySong = requests.ToLookup(r => r.SongId);
        var proposals = requests.Where(r => r.Proposal != null && r.State is
            PublicationState.Pending or PublicationState.Approved or PublicationState.Published)
            .ToLookup(r => r.Proposal!.PerformerId);
        var performers = (await Performers.OrderBy(p => p.Id).ToListAsync()).Select(p => new
        {
            p.Id, p.Name, p.BirthYear, p.Residence, p.PhotoUrl,
            Proposal = proposals[p.Id].FirstOrDefault() is { } r ? new {
                Fields = r.Performer, PublicId = r.Proposal!.PublicPerformerId,
                Locked = proposals[p.Id].Any(x => x.State != PublicationState.Published)
            } : null
        }).ToList();
        var songs = (await Songs.OrderBy(s => s.Id).ToListAsync()).Select(s => new
        {
            s.Id, s.Title, Performer = CatalogRef.FromIds(s.PersonalPerformerId, s.PublicPerformerId),
            s.RecordingYear, s.RecordingPlace, s.Lyrics, s.AudioUrl, s.ExternalArchiveUrl,
            Publication = bySong[s.Id].FirstOrDefault()?.Summary()
        }).ToList();
        var albums = await Albums.OrderBy(a => a.Id).Select(a => new
        {
            a.Id, a.Title, a.Description,
            Songs = a.Tracks.OrderBy(t => t.Position)
                .Select(t => CatalogRef.FromIds(t.PersonalSongId, t.PublicSongId)).ToList()
        }).ToListAsync();
        await tx.CommitAsync();
        return Ok(new { performers, songs, albums });
    }

    // Serialize writes for one owner, including reference checks and track replacement.
    async Task<IActionResult> Write(Func<Task<IActionResult>> change)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        var account = await db.LockAccount(Owner);
        var sid = Guid.Parse(User.FindFirstValue("sid")!);
        if (account is not { IsBlocked: false, Role: Roles.User }
            || !await db.Sessions.AnyAsync(s => s.Id == sid && s.UserId == Owner
                && s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow)) return Unauthorized();
        var result = await change();
        if (result is OkObjectResult or CreatedResult or NoContentResult) await tx.CommitAsync();
        return result;
    }

    static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    IActionResult Saved(int? original, int id) => original == null
        ? Created(Request.Path + "/" + id, new { id }) : Ok(new { id });

    [HttpPost("performers")]
    public Task<IActionResult> CreatePerformer(PerformerInput input) => SavePerformer(null, input);

    [HttpPut("performers/{id:int:min(1)}")]
    public Task<IActionResult> UpdatePerformer(int id, PerformerInput input) => SavePerformer(id, input);

    Task<IActionResult> SavePerformer(int? id, PerformerInput input) => Write(async () =>
    {
        if (id != null && await db.LockedRequests.AnyAsync(r => r.OwnerId == Owner &&
            r.Proposal != null && r.Proposal.PerformerId == id)) return Conflict();
        var item = id == null ? db.Performers.Add(new() { OwnerId = Owner }).Entity
            : await Performers.SingleOrDefaultAsync(p => p.Id == id);
        if (item == null) return NotFound();
        item.Name = input.Name.Trim();
        item.BirthYear = input.BirthYear;
        item.Residence = Clean(input.Residence);
        item.PhotoUrl = Clean(input.PhotoUrl);
        await db.SaveChangesAsync();
        return Saved(id, item.Id);
    });

    [HttpPost("songs")]
    public Task<IActionResult> CreateSong(SongInput input) => SaveSong(null, input);

    [HttpPut("songs/{id:int:min(1)}")]
    public Task<IActionResult> UpdateSong(int id, SongInput input) => SaveSong(id, input);

    Task<IActionResult> SaveSong(int? id, SongInput input) => Write(async () =>
    {
        if (id != null && await db.LockedRequests.AnyAsync(r => r.OwnerId == Owner && r.SongId == id))
            return Conflict();
        var item = id == null ? db.Songs.Add(new() { OwnerId = Owner }).Entity
            : await Songs.SingleOrDefaultAsync(s => s.Id == id);
        if (item == null) return NotFound();
        var performer = input.Performer;
        bool? valid = performer.Source == "personal" ? await Performers.AnyAsync(p => p.Id == performer.Id)
            : await published.Contains(performers: true, [performer.Id]);
        if (valid == null) return StatusCode(503);
        if (!valid.Value) return BadRequest();
        item.PersonalPerformerId = performer.Source == "personal" ? performer.Id : null;
        item.PublicPerformerId = performer.Source == "public" ? performer.Id : null;
        item.Title = input.Title.Trim();
        item.RecordingYear = input.RecordingYear;
        item.RecordingPlace = Clean(input.RecordingPlace);
        item.Lyrics = Clean(input.Lyrics);
        item.AudioUrl = Clean(input.AudioUrl);
        item.ExternalArchiveUrl = Clean(input.ExternalArchiveUrl);
        await db.SaveChangesAsync();
        return Saved(id, item.Id);
    });

    [HttpPost("albums")]
    public Task<IActionResult> CreateAlbum(AlbumInput input) => SaveAlbum(null, input);

    [HttpPut("albums/{id:int:min(1)}")]
    public Task<IActionResult> UpdateAlbum(int id, AlbumInput input) => SaveAlbum(id, input);

    Task<IActionResult> SaveAlbum(int? id, AlbumInput input) => Write(async () =>
    {
        var item = id == null ? db.Albums.Add(new() { OwnerId = Owner }).Entity
            : await Albums.SingleOrDefaultAsync(a => a.Id == id);
        if (item == null) return NotFound();
        var refs = input.Songs ?? [];
        if (refs.Any(r => r == null) || refs.Distinct().Count() != refs.Length) return BadRequest();
        var personal = refs.Where(r => r.Source == "personal").Select(r => r.Id).ToArray();
        if (await Songs.CountAsync(s => personal.Contains(s.Id)) != personal.Length) return BadRequest();
        var valid = await published.Contains(performers: false,
            refs.Where(r => r.Source == "public").Select(r => r.Id).ToArray());
        if (valid == null) return StatusCode(503);
        if (!valid.Value) return BadRequest();

        if (id != null)
            await db.Tracks.Where(t => t.OwnerId == Owner && t.AlbumId == id).ExecuteDeleteAsync();
        item.Title = input.Title.Trim();
        item.Description = Clean(input.Description);
        item.Tracks = refs.Select((song, position) => new PersonalTrack
        {
            OwnerId = Owner, Position = position,
            PersonalSongId = song.Source == "personal" ? song.Id : null,
            PublicSongId = song.Source == "public" ? song.Id : null
        }).ToList();
        await db.SaveChangesAsync();
        return Saved(id, item.Id);
    });

    [HttpDelete("performers/{id:int:min(1)}")]
    public Task<IActionResult> DeletePerformer(int id) => Write(async () =>
    {
        if (await Songs.AnyAsync(s => s.PersonalPerformerId == id)) return Conflict();
        return await Performers.Where(p => p.Id == id).ExecuteDeleteAsync() == 1 ? NoContent() : NotFound();
    });

    [HttpDelete("songs/{id:int:min(1)}")]
    public Task<IActionResult> DeleteSong(int id) => Write(async () =>
    {
        if (await db.LockedRequests.AnyAsync(r => r.OwnerId == Owner && r.SongId == id)) return Conflict();
        if (await db.Tracks.AnyAsync(t => t.OwnerId == Owner && t.PersonalSongId == id)) return Conflict();
        return await Songs.Where(s => s.Id == id).ExecuteDeleteAsync() == 1 ? NoContent() : NotFound();
    });

    [HttpDelete("albums/{id:int:min(1)}")]
    public Task<IActionResult> DeleteAlbum(int id) => Write(async () =>
        await Albums.Where(a => a.Id == id).ExecuteDeleteAsync() == 1 ? NoContent() : NotFound());
}
