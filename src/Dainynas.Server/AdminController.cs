using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

public record ManagedUser(int Id, string Email, string Role, bool IsBlocked, int ActiveSessions);
public record UsersPage(List<ManagedUser> Items, int Total, int Page, int PageSize);
public record RoleChange(string Role);

[ApiController, Authorize(Roles = Roles.Admin), Route("api/admin/users")]
public sealed class AdminController(AccountsDb db) : ControllerBase
{
    IQueryable<ManagedUser> Project(IQueryable<Account> users) => users.Select(user => new ManagedUser(
        user.Id, user.Email!, user.Role, user.IsBlocked,
        db.Sessions.Count(s => s.UserId == user.Id && s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow)));

    [HttpGet]
    public async Task<ActionResult<UsersPage>> List(string? email, string? role, bool? isBlocked,
        int page = 1, int pageSize = 10)
    {
        if (page is < 1 or > 1000000 || pageSize is < 1 or > 100 ||
            (role != null && !Roles.Valid(role))) return BadRequest();

        var query = db.Users.AsQueryable();
        if (!string.IsNullOrWhiteSpace(email))
        {
            var term = email.Trim().ToUpperInvariant();
            query = query.Where(u => u.NormalizedEmail!.Contains(term));
        }
        if (role != null) query = query.Where(u => u.Role == role);
        if (isBlocked != null) query = query.Where(u => u.IsBlocked == isBlocked);
        var total = await query.CountAsync();
        var items = await Project(query.OrderBy(u => u.Id).Skip((page - 1) * pageSize).Take(pageSize)).ToListAsync();
        return new UsersPage(items, total, page, pageSize);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ManagedUser>> Get(int id)
    {
        var user = await Project(db.Users.Where(u => u.Id == id)).SingleOrDefaultAsync();
        return user == null ? NotFound() : user;
    }

    [HttpPut("{id:int}/role")]
    public Task<IActionResult> Role(int id, RoleChange change) => Roles.Valid(change.Role)
        ? Update(id, change.Role) : Task.FromResult<IActionResult>(BadRequest());

    [HttpPost("{id:int}/block")]
    public Task<IActionResult> Block(int id) => Update(id, blocked: true);

    [HttpPost("{id:int}/unblock")]
    public Task<IActionResult> Unblock(int id) => Update(id, blocked: false);

    [HttpPost("{id:int}/revoke-sessions")]
    public Task<IActionResult> Revoke(int id) => Update(id);

    async Task<IActionResult> Update(int id, string? role = null, bool? blocked = null)
    {
        var actorId = int.Parse(User.FindFirstValue("sub")!);
        if (actorId == id && (role != null || blocked != null)) return Forbid();

        await using var tx = await db.Database.BeginTransactionAsync();
        // Lock admins and the target in a consistent order, then recheck the caller.
        var accounts = await db.Users.FromSqlInterpolated(
            $"SELECT * FROM \"Accounts\" WHERE \"Role\" = 'Admin' OR \"Id\" = {id} ORDER BY \"Id\" FOR UPDATE")
            .ToListAsync();
        var session = Guid.Parse(User.FindFirstValue("sid")!);
        if (!accounts.Any(a => a.Id == actorId && a.Role == Roles.Admin && !a.IsBlocked) ||
            !await db.Sessions.AnyAsync(s => s.Id == session && s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow))
            return Unauthorized();
        var target = accounts.SingleOrDefault(a => a.Id == id);
        if (target == null) return NotFound();
        if (role == target.Role || blocked == target.IsBlocked) return NoContent();
        if (role != null) target.Role = role;
        if (blocked != null) target.IsBlocked = blocked.Value;
        if (!accounts.Any(a => a.Role == Roles.Admin && !a.IsBlocked)) return Conflict();

        await db.SaveChangesAsync();
        await db.RevokeAll(id);
        await tx.CommitAsync();
        return NoContent();
    }
}
