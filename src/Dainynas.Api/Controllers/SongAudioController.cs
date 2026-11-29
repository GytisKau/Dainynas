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
[Route("api/song-audio")]
public class SongAudioController(
    DainynasDbContext context,
    BlobContainerClient container) : ControllerBase
{
    private const long MaxFileSize = 25 * 1024 * 1024;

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

        if (file.Length < 10 || file.Length > MaxFileSize)
            return BadRequest(new { message = "Pasirink iki 25 MiB dydžio MP3 failą." });

        await using var input = file.OpenReadStream();

        if (!await HasMp3Header(input, cancellationToken))
            return BadRequest(new { message = "Faile neatpažintas MP3 garso įrašas." });

        input.Position = 0;

        var audio = new SongAudio
        {
            Id = Guid.NewGuid(),
            OwnerId = userId.Value,
            CreatedAt = DateTime.UtcNow
        };

        var blob = container.GetBlobClient($"song-audio/{audio.Id:N}.mp3");

        await blob.UploadAsync(input, new BlobUploadOptions
        {
            HttpHeaders = new BlobHttpHeaders { ContentType = "audio/mpeg" },
            Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All }
        }, cancellationToken);

        context.SongAudios.Add(audio);
        await context.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAudio), new { id = audio.Id }, new { id = audio.Id });
    }

    [AllowAnonymous]
    [HttpGet("{id:guid}")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> GetAudio(Guid id, CancellationToken cancellationToken)
    {
        var audio = await context.SongAudios
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == id, cancellationToken);

        if (audio is null) return NotFound();

        var userId = User.GetUserId();

        if (!User.IsModeratorOrAdmin() && audio.OwnerId != userId)
        {
            var canRead = await context.Songs.AnyAsync(song =>
                song.AudioMediaId == id &&
                ((song.PublicationStatus == PublicationStatus.Published &&
                  song.Performer.PublicationStatus == PublicationStatus.Published) ||
                 (userId != null && song.OwnerId == userId)),
                cancellationToken);

            if (!canRead) return NotFound();
        }

        var blob = container.GetBlobClient($"song-audio/{id:N}.mp3");

        try
        {
            var stream = await blob.OpenReadAsync(
                new BlobOpenReadOptions(allowModifications: false),
                cancellationToken);

            Response.Headers["X-Content-Type-Options"] = "nosniff";
            return File(stream, "audio/mpeg", enableRangeProcessing: true);
        }
        catch (RequestFailedException error) when (error.Status == 404)
        {
            return NotFound();
        }
    }

    private static async Task<bool> HasMp3Header(
        Stream input,
        CancellationToken cancellationToken)
    {
        var header = new byte[10];
        await input.ReadExactlyAsync(header, cancellationToken);

        if (header[0] == 'I' && header[1] == 'D' && header[2] == '3')
        {
            if (header[3] is < 2 or > 4)
                return false;

            var tagSize = 0;
            for (var i = 6; i <= 9; i++)
            {
                if (header[i] >= 128) return false;
                tagSize = (tagSize << 7) | header[i];
            }

            var hasFooter = header[3] == 4 && (header[5] & 0x10) != 0;
            var frameStart = 10L + tagSize + (hasFooter ? 10 : 0);

            if (frameStart + 4 > input.Length) return false;

            input.Position = frameStart;
            await input.ReadExactlyAsync(header.AsMemory(0, 4), cancellationToken);
        }

        var version = (header[1] >> 3) & 3;
        var layer = (header[1] >> 1) & 3;
        var bitrate = header[2] >> 4;
        var sampleRate = (header[2] >> 2) & 3;

        return header[0] == 0xFF &&
               (header[1] & 0xE0) == 0xE0 &&
               version != 1 &&
               layer == 1 &&
               bitrate != 15 &&
               sampleRate != 3;
    }
}