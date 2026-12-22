using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Dainynas.Server;

public record Credentials(
    [Required, EmailAddress, MaxLength(256)] string Email,
    [Required, StringLength(128, MinimumLength = 15)] string Password);

public record PasswordChange(
    [Required, MaxLength(128)] string CurrentPassword,
    [Required, StringLength(128, MinimumLength = 15)] string NewPassword);

[ApiController, Route("api/auth")]
public sealed class AuthController(AccountsDb db, UserManager<Account> users,
    SignInManager<Account> signIn, SessionService sessions) : ControllerBase
{
    int UserId => int.Parse(User.FindFirstValue("sub")!);

    [HttpPost("register"), EnableRateLimiting("credentials")]
    [ProducesResponseType<AuthResponse>(201)]
    public async Task<ActionResult<AuthResponse>> Register(Credentials input)
    {
        var email = input.Email.Trim();
        var user = new Account { Email = email, UserName = email };
        await using var tx = await db.Database.BeginTransactionAsync();
        try
        {
            var result = await users.CreateAsync(user, input.Password);
            if (!result.Succeeded)
                return result.Errors.Any(e => e.Code.StartsWith("Duplicate")) ? Conflict() : BadRequest();
            return StatusCode(201, await sessions.Issue(Response, user));
        }
        catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return Conflict();
        }
    }

    [HttpPost("login"), EnableRateLimiting("credentials")]
    public async Task<ActionResult<AuthResponse>> Login(Credentials input)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        var email = users.NormalizeEmail(input.Email.Trim());
        var id = await db.Users.Where(u => u.NormalizedEmail == email).Select(u => (int?)u.Id).SingleOrDefaultAsync();
        var user = id.HasValue ? await db.LockAccount(id.Value) : null;
        if (user is null || user.IsBlocked)
        {
            // Keep the response and password work comparable for unknown and blocked accounts.
            users.PasswordHasher.HashPassword(new Account(), input.Password);
            return Unauthorized();
        }
        var result = await signIn.CheckPasswordSignInAsync(user, input.Password, lockoutOnFailure: true);
        if (!result.Succeeded)
        {
            await tx.CommitAsync();
            return Unauthorized();
        }
        return await sessions.Issue(Response, user);
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh()
    {
        var result = await sessions.Exchange(HttpContext, logout: false);
        if (result != null) return result;
        SessionService.Clear(Response);
        return Unauthorized();
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            var id = Guid.Parse(User.FindFirstValue("sid")!);
            await db.Sessions.Where(s => s.Id == id && s.UserId == UserId && s.RevokedAt == null)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.RevokedAt, DateTime.UtcNow));
        }
        else await sessions.Exchange(HttpContext, logout: true);
        SessionService.Clear(Response);
        return NoContent();
    }

    [Authorize, HttpGet("me")]
    public async Task<ActionResult<Profile>> Me() =>
        Profile.From(await db.Users.SingleAsync(u => u.Id == UserId));

    [Authorize, HttpPost("change-password"), EnableRateLimiting("credentials")]
    public async Task<IActionResult> ChangePassword(PasswordChange input)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        var user = await db.LockAccount(UserId);
        var session = Guid.Parse(User.FindFirstValue("sid")!);
        if (user is null || user.IsBlocked ||
            !await db.Sessions.AnyAsync(s => s.Id == session && s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow))
            return Unauthorized();
        var result = await users.ChangePasswordAsync(user, input.CurrentPassword, input.NewPassword);
        if (!result.Succeeded) return BadRequest();
        await db.RevokeAll(UserId);
        await tx.CommitAsync();
        SessionService.Clear(Response);
        return NoContent();
    }

    [Authorize(Roles = Roles.Moderator), HttpGet("/api/moderation")]
    public IActionResult Moderation() => NoContent();
}
