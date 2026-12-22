using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace Dainynas.Server;

public sealed class JwtSettings
{
    const string Issuer = "dainynas-server";
    const string Audience = "dainynas-pwa";
    readonly SymmetricSecurityKey key;

    public JwtSettings(IConfiguration configuration)
    {
        var bytes = Convert.FromBase64String(configuration["Jwt:Key"] ?? "");
        if (bytes.Length < 32)
            throw new InvalidOperationException("Set Jwt__Key to at least 32 random bytes encoded as Base64.");
        key = new SymmetricSecurityKey(bytes);
    }

    public void Configure(JwtBearerOptions options)
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ValidateIssuerSigningKey = true, IssuerSigningKey = key,
            ValidateIssuer = true, ValidIssuer = Issuer,
            ValidateAudience = true, ValidAudience = Audience,
            ValidateLifetime = true, ClockSkew = TimeSpan.Zero,
            RoleClaimType = "role", NameClaimType = "sub"
        };
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var principal = context.Principal!;
                var role = principal.FindFirstValue("role");
                var db = context.HttpContext.RequestServices.GetRequiredService<AccountsDb>();
                if (!int.TryParse(principal.FindFirstValue("sub"), out var id)
                    || !Guid.TryParse(principal.FindFirstValue("sid"), out var sessionId)
                    || !Roles.Valid(role)
                    || !await db.Sessions.AnyAsync(s => s.Id == sessionId && s.UserId == id &&
                        s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow &&
                        !s.User.IsBlocked && s.User.Role == role))
                    context.Fail("Session expired or revoked.");
            }
        };
    }

    public string Issue(Account user, Guid sessionId, DateTime now, DateTime expires)
    {
        var token = new JwtSecurityTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity([
                new Claim("sub", user.Id.ToString()), new Claim("role", user.Role),
                new Claim("sid", sessionId.ToString()), new Claim("jti", Guid.NewGuid().ToString())
            ]),
            Issuer = Issuer, Audience = Audience, IssuedAt = now, NotBefore = now, Expires = expires,
            SigningCredentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256)
        });
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
