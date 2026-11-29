using System.ComponentModel.DataAnnotations;

namespace Dainynas.Api.DTOs.Songs;

public class UpdateSongDto
{
    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    public string? Lyrics { get; set; }

    [Range(1800, 2100)]
    public int? RecordingYear { get; set; }

    [MaxLength(200)]
    public string? RecordingPlace { get; set; }

    [Url]
    public string? ExternalArchiveUrl { get; set; }

    [Url]
    public string? AudioUrl { get; set; }

    private Guid? _audioMediaId;

    public Guid? AudioMediaId
    {
        get => _audioMediaId;
        set
        {
            _audioMediaId = value;
            HasAudioMediaId = true;
        }
    }

    [System.Text.Json.Serialization.JsonIgnore]
    public bool HasAudioMediaId { get; private set; }

    [Range(1, int.MaxValue)]
    public int PerformerId { get; set; }
}