namespace Dainynas.Api.DTOs.Moderation;

public sealed record ModerationFieldDto(string Key, string[] Values);

public sealed record ModerationReviewDto(
    ModerationFieldDto[]? Original,
    ModerationFieldDto[]? Proposed,
    bool HistoricalFallback = false);
