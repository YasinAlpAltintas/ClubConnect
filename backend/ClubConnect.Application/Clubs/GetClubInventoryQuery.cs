namespace ClubConnect.Application.Clubs;

/// <summary>
/// Query for the inventory list of a club workspace (INC-41).
/// </summary>
public sealed record GetClubInventoryQuery
{
    public Guid ClubId { get; init; }
    public Guid RequestingMemberId { get; init; }
}
