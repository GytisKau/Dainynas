namespace Dainynas.Api.Models;

public class PerformerPhoto
{
    public Guid Id { get; set; }
    public int OwnerId { get; set; }
    public required string ContentType { get; set; }
    public DateTime CreatedAt { get; set; }
}