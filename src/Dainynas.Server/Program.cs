using System.Threading.RateLimiting;
using Dainynas.Server;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);
var services = builder.Services;
var connection = builder.Configuration.GetConnectionString("Accounts")
    ?? (builder.Environment.IsDevelopment() ? AccountsDb.Local :
        throw new InvalidOperationException("Set ConnectionStrings__Accounts."));
services.AddDbContext<AccountsDb>(o => o.UseNpgsql(connection));
services.AddIdentityCore<Account>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.User.AllowedUserNameCharacters = string.Empty;
    options.Password.RequiredLength = 15;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequireUppercase = false;
    options.Password.RequireLowercase = false;
    options.Password.RequireDigit = false;
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(5);
}).AddEntityFrameworkStores<AccountsDb>().AddSignInManager();

bool seed = args is ["init-admin"];
if (!seed)
{
    var jwt = new JwtSettings(builder.Configuration);
    services.AddSingleton(jwt);
    services.AddScoped<SessionService>();
    services.AddSingleton<PublicationWorker>();
    services.AddHostedService(sp => sp.GetRequiredService<PublicationWorker>());
    services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(jwt.Configure);
}
services.AddAuthorization();
services.AddSingleton<PublishedCatalog>();
services.AddControllers();
services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("credentials", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
});
services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((doc, _, _) =>
    {
        doc.Components ??= new();
        doc.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        doc.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT"
        };
        return Task.CompletedTask;
    });
    options.AddOperationTransformer((operation, context, _) =>
    {
        if (context.Description.HttpMethod != "GET")
        {
            operation.Parameters ??= [];
            operation.Parameters.Add(new OpenApiParameter
            {
                Name = "X-Dainynas-Request", In = ParameterLocation.Header, Required = true,
                Description = "Set to 1 for state-changing requests.",
                Schema = new OpenApiSchema { Type = JsonSchemaType.String, Default = "1" }
            });
        }
        if (context.Description.ActionDescriptor.EndpointMetadata.OfType<IAuthorizeData>().Any())
        {
            operation.Security = [new OpenApiSecurityRequirement
            {
                [new OpenApiSecuritySchemeReference("Bearer", context.Document)] = []
            }];
        }
        return Task.CompletedTask;
    });
});

var app = builder.Build();
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AccountsDb>();
    // On a fresh PostgreSQL database, avoid probing a missing migration history table.
    await db.GetService<IHistoryRepository>().CreateIfNotExistsAsync(default);
    await db.Database.MigrateAsync();
    if (seed)
    {
        var email = Environment.GetEnvironmentVariable("ADMIN_EMAIL")?.Trim();
        var password = Environment.GetEnvironmentVariable("ADMIN_PASSWORD");
        if (string.IsNullOrEmpty(email) || password is null || password.Length > 128)
            throw new InvalidOperationException("Set ADMIN_EMAIL and ADMIN_PASSWORD (15–128 characters).");
        var manager = scope.ServiceProvider.GetRequiredService<UserManager<Account>>();
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        if (await db.Users.AnyAsync(u => u.Role == Roles.Admin))
            throw new InvalidOperationException("An administrator already exists.");
        var result = await manager.CreateAsync(new Account { Email = email, UserName = email, Role = Roles.Admin }, password);
        if (!result.Succeeded)
            throw new InvalidOperationException(string.Join(", ", result.Errors.Select(e => e.Code)));
        await tx.CommitAsync();
        Console.WriteLine("Administrator created.");
        return;
    }
    await db.Sessions.Where(s => s.ExpiresAt <= DateTime.UtcNow).ExecuteDeleteAsync();
}

app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    // Require a non-simple request for browser mutations. Never enable cross-origin access.
    if (!HttpMethods.IsGet(context.Request.Method) && context.Request.Headers["X-Dainynas-Request"] != "1")
    {
        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        return;
    }
    await next();
});
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapOpenApi();
await app.RunAsync();
