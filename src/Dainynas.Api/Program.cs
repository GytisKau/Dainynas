using Dainynas.Api.Models;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using System.Security.Claims;
using Azure.Identity;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Dainynas.Api.Data;
using Dainynas.Api.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var useKeyVault =
    builder.Configuration.GetValue<bool>("UseKeyVault");

if (useKeyVault)
{
    var keyVaultUri = builder.Configuration["KeyVault:Uri"]
        ?? throw new InvalidOperationException(
            "KeyVault URI is missing."
        );

    builder.Configuration.AddAzureKeyVault(
        new Uri(keyVaultUri),
        new DefaultAzureCredential()
    );
}

builder.Services.AddControllers();

builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddScoped<TokenService>();

var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException("JWT key is missing.");

var jwtIssuer = builder.Configuration["Jwt:Issuer"]
    ?? throw new InvalidOperationException("JWT issuer is missing.");

var jwtAudience = builder.Configuration["Jwt:Audience"]
    ?? throw new InvalidOperationException("JWT audience is missing.");

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(jwtKey)
            ),

            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,

            ValidateAudience = true,
            ValidAudience = jwtAudience,

            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero,

            NameClaimType = ClaimTypes.Email,
            RoleClaimType = ClaimTypes.Role
        };
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var sessionClaim =
                    context.Principal?.FindFirst("session_id")?.Value;

                var userIdClaim =
                    context.Principal?.FindFirst(
                        ClaimTypes.NameIdentifier)?.Value;

                if (!Guid.TryParse(sessionClaim, out var sessionId) ||
                    !int.TryParse(userIdClaim, out var userId))
                {
                    context.Fail("Invalid session claims.");
                    return;
                }

                var db = context.HttpContext.RequestServices
                    .GetRequiredService<DainynasDbContext>();

                var now = DateTime.UtcNow;

                var sessionIsActive =
                    await db.RefreshSessions.AnyAsync(s =>
                        s.Id == sessionId &&
                        s.UserId == userId &&
                        s.RevokedAt == null &&
                        s.ExpiresAt > now);

                if (!sessionIsActive)
                {
                    context.Fail("Session has expired or was revoked.");
                    return;
                }

                var user = await db.Users
                    .AsNoTracking()
                    .Where(u => u.Id == userId)
                    .Select(u => new
                    {
                        u.Role,
                        u.IsBlocked
                    })
                    .FirstOrDefaultAsync();

                if (user is null)
                {
                    context.Fail("User no longer exists.");
                    return;
                }

                if (user.IsBlocked)
                {
                    context.Fail("User account is blocked.");
                    return;
                }

                var tokenRole = context.Principal?
                    .FindFirst(ClaimTypes.Role)?.Value;

                if (string.IsNullOrWhiteSpace(tokenRole) ||
                    user.Role != tokenRole)
                {
                    context.Fail("User role has changed.");
                    return;
                }
            }

        };
    });

builder.Services.AddAuthorization();

builder.Services.AddDbContext<DainynasDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("DefaultConnection")
    ));

builder.Services.AddOpenApi();

var mediaStorage = builder.Configuration.GetConnectionString("MediaStorage");

if (!string.IsNullOrWhiteSpace(mediaStorage))
{
    var options = new BlobClientOptions(
        BlobClientOptions.ServiceVersion.V2026_10_06);

    builder.Services.AddSingleton(
        new BlobContainerClient(mediaStorage, "dainynas-media", options));
}

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var dbContext = scope.ServiceProvider
        .GetRequiredService<DainynasDbContext>();

    dbContext.Database.Migrate();

    await DatabaseSeeder.SeedAsync(dbContext);

    await AdminSeeder.SeedAsync(
        scope.ServiceProvider,
        builder.Configuration
    );

    await ModeratorSeeder.SeedAsync(
        scope.ServiceProvider,
        builder.Configuration
    );

    if (app.Environment.IsDevelopment() &&
        scope.ServiceProvider.GetService<BlobContainerClient>() is { } mediaContainer)
    {
        await mediaContainer.CreateIfNotExistsAsync(PublicAccessType.None);

        app.Logger.LogInformation(
            "Failų saugykla paruošta: {ContainerName}",
            mediaContainer.Name);
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

// app.UseHttpsRedirection();

app.UseStaticFiles();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapFallback("/api/{**path}", () => Results.NotFound());
app.MapFallbackToFile("index.html");

app.Run();