using System.Text.Json;
using Dainynas.Api.Data;
using Dainynas.Api.DTOs.Albums;
using Dainynas.Api.DTOs.Moderation;
using Dainynas.Api.DTOs.Performers;
using Dainynas.Api.DTOs.Songs;
using Dainynas.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Dainynas.Api.Services;

public sealed class ModerationReviewReader(DainynasDbContext db)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<ModerationReviewDto> ReadAsync(ModerationRequest request)
    {
        if (request.Status == ModerationStatuses.Pending)
            return await BuildAsync(request, historicalFallback: false);

        var snapshot = await db.ModerationReviewSnapshots.FindAsync(request.Id);
        return snapshot is null
            ? await BuildAsync(request, historicalFallback: true)
            : JsonSerializer.Deserialize<ModerationReviewDto>(snapshot.ReviewJson, JsonOptions)!;
    }

    // Called while the pending request is locked, before approval can overwrite the record.
    public async Task CaptureAsync(ModerationRequest request)
    {
        var review = await BuildAsync(request, historicalFallback: false);
        db.ModerationReviewSnapshots.Add(new ModerationReviewSnapshot
        {
            RequestId = request.Id,
            ReviewJson = JsonSerializer.Serialize(review, JsonOptions)
        });
    }

    private async Task<ModerationReviewDto> BuildAsync(ModerationRequest request, bool historicalFallback)
    {
        var update = request.RequestType == ModerationRequestTypes.Update;
        var loadOriginal = !historicalFallback || !update;
        var json = update ? request.ProposedDataJson : null;
        var id = request.EntityId;

        switch (request.EntityType)
        {
            case ModerationEntityTypes.Performer:
            {
                var original = loadOriginal ? await db.Performers.Where(p => p.Id == id)
                    .Select(p => new UpdatePerformerDto
                    {
                        Name = p.Name, BirthYear = p.BirthYear, Residence = p.Residence,
                        PhotoUrl = p.PhotoUrl, PhotoMediaId = p.PhotoMediaId
                    }).SingleOrDefaultAsync() : null;
                return new(PerformerFields(original), PerformerFields(Proposal<UpdatePerformerDto>(json)), historicalFallback);
            }
            case ModerationEntityTypes.Song:
            {
                var original = loadOriginal ? await db.Songs.Where(s => s.Id == id)
                    .Select(s => new UpdateSongDto
                    {
                        Title = s.Title, PerformerId = s.PerformerId, Lyrics = s.Lyrics,
                        RecordingPlace = s.RecordingPlace, RecordingYear = s.RecordingYear,
                        ExternalArchiveUrl = s.ExternalArchiveUrl, AudioUrl = s.AudioUrl,
                        AudioMediaId = s.AudioMediaId
                    }).SingleOrDefaultAsync() : null;
                var proposed = Proposal<UpdateSongDto>(json);
                // Match ApplySongUpdate for older proposals which omit the upload field.
                if (proposed is { HasAudioMediaId: false } && string.IsNullOrWhiteSpace(proposed.AudioUrl))
                    proposed.AudioMediaId = original?.AudioMediaId;

                var ids = new[] { original?.PerformerId, proposed?.PerformerId }.OfType<int>().ToArray();
                var names = await db.Performers.Where(p => ids.Contains(p.Id))
                    .ToDictionaryAsync(p => p.Id, p => p.Name);
                return new(SongFields(original, names), SongFields(proposed, names), historicalFallback);
            }
            case ModerationEntityTypes.Album:
            {
                var original = loadOriginal ? await db.Albums.Where(a => a.Id == id)
                    .Select(a => new UpdateAlbumDto
                    {
                        Title = a.Title, Description = a.Description,
                        SongIds = a.AlbumSongs.OrderBy(s => s.Position).ThenBy(s => s.SongId)
                            .Select(s => s.SongId).ToList()
                    }).SingleOrDefaultAsync() : null;
                var proposed = Proposal<UpdateAlbumDto>(json);
                var ids = (original?.SongIds ?? []).Union(proposed?.SongIds ?? []).ToArray();
                var titles = await db.Songs.Where(s => ids.Contains(s.Id))
                    .ToDictionaryAsync(s => s.Id, s => s.Title);
                return new(AlbumFields(original, titles), AlbumFields(proposed, titles), historicalFallback);
            }
            default:
                return new(null, null, historicalFallback);
        }
    }

    private static T? Proposal<T>(string? json) where T : class
    {
        if (json is null) return null;
        try
        {
            return JsonSerializer.Deserialize<T>(json, JsonOptions);
        }
        catch (JsonException)
        {
            // A malformed legacy proposal can still be inspected and rejected.
            return null;
        }
    }

    private static ModerationFieldDto Field(string key, string? value) =>
        new(key, string.IsNullOrEmpty(value) ? [] : [value]);

    private static string Reference(int id, Dictionary<int, string> names) =>
        names.TryGetValue(id, out var name) ? $"{name} (#{id})" : $"#{id}";

    private static ModerationFieldDto[]? PerformerFields(UpdatePerformerDto? p) => p is null ? null :
    [
        Field("name", p.Name),
        Field("birthYear", p.BirthYear?.ToString()),
        Field("residence", p.Residence),
        Field("photoUrl", p.PhotoUrl),
        Field("photoMediaId", p.PhotoMediaId?.ToString())
    ];

    private static ModerationFieldDto[]? SongFields(UpdateSongDto? s, Dictionary<int, string> names) => s is null ? null :
    [
        Field("title", s.Title),
        Field("performerId", Reference(s.PerformerId, names)),
        Field("recordingPlace", s.RecordingPlace),
        Field("recordingYear", s.RecordingYear?.ToString()),
        Field("lyrics", s.Lyrics),
        Field("externalArchiveUrl", s.ExternalArchiveUrl),
        Field("audioUrl", s.AudioUrl),
        Field("audioMediaId", s.AudioMediaId?.ToString())
    ];

    private static ModerationFieldDto[]? AlbumFields(UpdateAlbumDto? a, Dictionary<int, string> titles) => a is null ? null :
    [
        Field("title", a.Title),
        Field("description", a.Description),
        new("songIds", (a.SongIds ?? []).Select(id => Reference(id, titles)).ToArray())
    ];
}
