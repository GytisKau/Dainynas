using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Dainynas.Api.Data;
using Dainynas.Api.Extensions;
using Dainynas.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Api.Controllers;

[ApiController]
[Route("api/performer-photos")]
public class PerformerPhotosController(
    DainynasDbContext context,
    BlobContainerClient container) : ControllerBase
{
    private const long MaxFileSize = 3 * 1024 * 1024;

    [Authorize]
    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxFileSize + 64 * 1024)]
    public async Task<IActionResult> Upload(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        var userId = User.GetUserId();
        if (userId is null) return Unauthorized();

        if (file.Length < 8 || file.Length > MaxFileSize)
            return BadRequest(new { message = "Pasirink iki 5 MiB dydžio JPEG arba PNG nuotrauką." });

        await using var input = file.OpenReadStream();

        var header = new byte[8];
        await input.ReadExactlyAsync(header, cancellationToken);
        input.Position = 0;

        string contentType;

        if (header.AsSpan().SequenceEqual(
            new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }))
        {
            contentType = "image/png";
        }
        else if (header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF)
        {
            contentType = "image/jpeg";
        }
        else
        {
            return BadRequest(new { message = "Galima įkelti tik JPEG arba PNG nuotrauką." });
        }

        var photo = new PerformerPhoto
        {
            Id = Guid.NewGuid(),
            OwnerId = userId.Value,
            ContentType = contentType,
            CreatedAt = DateTime.UtcNow
        };

        var blob = container.GetBlobClient($"performer-photos/{photo.Id:N}");

        await blob.UploadAsync(input, new BlobUploadOptions
        {
            HttpHeaders = new BlobHttpHeaders { ContentType = contentType },
            Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All }
        }, cancellationToken);

        context.PerformerPhotos.Add(photo);
        await context.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetPhoto), new { id = photo.Id }, new { id = photo.Id });
    }

    [AllowAnonymous]
    [HttpGet("{id:guid}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> GetPhoto(Guid id, CancellationToken cancellationToken)
    {
        var photo = await context.PerformerPhotos
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == id, cancellationToken);

        if (photo is null) return NotFound();

        var userId = User.GetUserId();

        if (!User.IsModeratorOrAdmin() && photo.OwnerId != userId)
        {
            var canRead = await context.Performers.AnyAsync(p =>
                p.PhotoMediaId == id &&
                (p.PublicationStatus == PublicationStatus.Published ||
                 (userId != null && p.OwnerId == userId)), cancellationToken);

            if (!canRead) return NotFound();
        }

        var blob = container.GetBlobClient($"performer-photos/{id:N}");

        try
        {
            var download = await blob.DownloadStreamingAsync(
                cancellationToken: cancellationToken);

            Response.Headers["X-Content-Type-Options"] = "nosniff";
            return File(download.Value.Content, photo.ContentType);
        }
        catch (RequestFailedException error) when (error.Status == 404)
        {
            return NotFound();
        }
    }
}