namespace Dainynas.Api.Models;

public class SongAudio
{
    public Guid Id { get; set; }
    public int OwnerId { get; set; }
    public DateTime CreatedAt { get; set; }
}