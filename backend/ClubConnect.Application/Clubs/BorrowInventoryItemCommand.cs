namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command to borrow an inventory item until an expected return date (INC-43, INC-44).
/// The borrower comes from the JWT, never from the request body.
/// </summary>
public sealed record BorrowInventoryItemCommand
{
    public Guid ClubId { get; init; }
    public Guid ItemId { get; init; }
    public Guid BorrowerMemberId { get; init; }
    public DateOnly? ExpectedReturnDate { get; init; }
}
