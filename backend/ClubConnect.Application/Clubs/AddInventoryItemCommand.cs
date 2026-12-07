namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command to add an item to a club's inventory (INC-32). The admin comes from the JWT, never from the request body.
/// </summary>
public sealed record AddInventoryItemCommand
{
    public Guid ClubId { get; init; }
    public Guid AdminMemberId { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Description { get; init; }
}
