namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command payload for scheduling a new club event (INC-24).
/// </summary>
public sealed record CreateClubEventCommand
{
    public Guid ClubId { get; init; }
    public Guid AdminMemberId { get; init; }
    public string Title { get; init; } = string.Empty;
    public string? Description { get; init; }
    public string? Location { get; init; }
    /// <summary>INC-108: "on_site" (default), "online" or "hybrid".</summary>
    public string? Mode { get; init; }
    /// <summary>INC-108: the https meeting link of an online or hybrid event.</summary>
    public string? OnlineUrl { get; init; }
    public DateTimeOffset StartTimeUtc { get; init; }
    public DateTimeOffset EndTimeUtc { get; init; }
}
