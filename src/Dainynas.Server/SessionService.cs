using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Server;

public record Profile(int Id, string Email, string Role)
{
    public static Profile From(Account account) => new(account.Id, account.Email!, account.Role);
}

public record AuthResponse(string AccessToken, DateTime ExpiresAt, DateTime SessionExpiresAt, Profile User);

public sealed class SessionService(AccountsDb db, JwtSettings jwt)
{
    const string Cookie = "dainynas.pwa.refresh";
    static CookieOptions Options() => new()
    {
        Path = "/api/auth", HttpOnly = true, Secure = true, SameSite = SameSiteMode.Strict
    };

    static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    public static void Clear(HttpResponse response) => response.Cookies.Delete(Cookie, Options());

    // Called inside the caller's transaction with the account locked.
    public async Task<AuthResponse> Issue(HttpResponse response, Account user, RefreshSession? session = null)
    {
        // JWT and cookie expiration are both expressed in whole seconds.
        var now = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds()).UtcDateTime;
        if (session is null)
        {
            session = new RefreshSession { UserId = user.Id, CreatedAt = now, ExpiresAt = now.AddDays(7) };
            db.Sessions.Add(session);
        }
        var secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(64));
        db.Tokens.Add(new RefreshToken { Hash = Hash(secret), SessionId = session.Id });
        await db.SaveChangesAsync();

        var expires = new DateTime(Math.Min(now.AddMinutes(10).Ticks, session.ExpiresAt.Ticks), DateTimeKind.Utc);
        var access = jwt.Issue(user, session.Id, now, expires);
        await db.Database.CommitTransactionAsync();
        var options = Options();
        options.Expires = session.ExpiresAt;
        response.Cookies.Append(Cookie, secret, options);
        return new AuthResponse(access, expires, session.ExpiresAt, Profile.From(user));
    }

    // Refresh and logout both work after the access token has expired.
    public async Task<AuthResponse?> Exchange(HttpContext context, bool logout)
    {
        if (!context.Request.Cookies.TryGetValue(Cookie, out var secret)) return null;
        var hash = Hash(secret);
        await using var tx = await db.Database.BeginTransactionAsync();
        var userId = await db.Tokens.Where(t => t.Hash == hash)
            .Select(t => (int?)t.Session.UserId).SingleOrDefaultAsync();
        if (userId is null) return null;
        var user = await db.LockAccount(userId.Value);
        if (user is null || user.IsBlocked) return null;
        var token = await db.Tokens.Include(t => t.Session).SingleOrDefaultAsync(t => t.Hash == hash);
        var now = DateTime.UtcNow;
        if (token is null || token.Session.RevokedAt != null || token.Session.ExpiresAt <= now) return null;

        if (logout || token.ConsumedAt != null)
        {
            // A consumed token was presented again. Invalidate its entire login session.
            token.Session.RevokedAt = now;
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return null;
        }

        token.ConsumedAt = now;
        return await Issue(context.Response, user, token.Session);
    }
}
