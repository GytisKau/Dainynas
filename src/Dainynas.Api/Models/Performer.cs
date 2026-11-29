namespace Dainynas.Api.Models;

public class Performer
{
    public int Id { get; set; }
    
    public required string Name { get; set; }
    public int? BirthYear { get; set; }
    public string? Residence { get; set; }
    public string? PhotoUrl { get; set; }
    public Guid? PhotoMediaId { get; set; }

    public ICollection<Song> Songs { get; set; } = [];

    public int? OwnerId { get; set; }
    public User? Owner { get; set; }

    public string PublicationStatus { get; set; } = Models.PublicationStatus.Draft;
}