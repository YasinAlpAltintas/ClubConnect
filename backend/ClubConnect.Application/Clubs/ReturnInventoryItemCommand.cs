namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command to return a borrowed inventory item (INC-34). The member comes from the JWT, never from the request body.
/// </summary>
public sealed record ReturnInventoryItemCommand
{
    public Guid ClubId { get; init; }
    public Guid ItemId { get; init; }
    public Guid MemberId { get; init; }
}
