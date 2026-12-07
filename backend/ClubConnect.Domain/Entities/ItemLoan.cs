namespace ClubConnect.Domain.Entities;

/// <summary>
/// A borrowing record of an inventory item (INC-41; borrowing in INC-43, returning in INC-34).
/// The loan is open until <see cref="ReturnedAtUtc"/> is set.
/// </summary>
public class ItemLoan
{
    public Guid Id { get; init; } = Guid.NewGuid();

    /// <summary>ID of the borrowed item.</summary>
    public Guid ItemId { get; set; }

    /// <summary>The borrowed item.</summary>
    public InventoryItem? Item { get; set; }

    /// <summary>ID of the club member who borrowed the item.</summary>
    public Guid BorrowerMemberId { get; set; }

    /// <summary>Member who borrowed the item.</summary>
    public Member? Borrower { get; set; }

    /// <summary>When the item was borrowed, in UTC.</summary>
    public DateTimeOffset BorrowedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    /// <summary>The day the borrower expects to bring the item back (INC-44).</summary>
    public DateOnly ExpectedReturnDate { get; set; }

    /// <summary>When the item was returned, in UTC; <c>null</c> while the loan is open.</summary>
    public DateTimeOffset? ReturnedAtUtc { get; set; }

    /// <summary>ID of the member who pressed Return: the borrower, or a Club Admin on their behalf (INC-34).</summary>
    public Guid? ReturnedByMemberId { get; set; }

    /// <summary>Member who returned the item.</summary>
    public Member? ReturnedBy { get; set; }
}
