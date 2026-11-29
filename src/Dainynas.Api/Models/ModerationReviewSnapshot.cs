namespace Dainynas.Api.Models;

public class ModerationReviewSnapshot
{
    public int RequestId { get; set; }
    public required string ReviewJson { get; set; }
}
