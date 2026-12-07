using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for borrowing an inventory item.
/// </summary>
public enum BorrowInventoryItemStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    /// <summary>The item is already borrowed by someone (also when two members borrow it at the same moment).</summary>
    Conflict,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="BorrowInventoryItemUseCase"/>.
/// </summary>
public sealed record BorrowInventoryItemOutcome
{
    public BorrowInventoryItemStatus Status { get; init; }

    /// <summary>The borrowed item with its new open loan.</summary>
    public InventoryItem? Item { get; init; }

    public string? Violation { get; init; }

    public static BorrowInventoryItemOutcome Success(InventoryItem item) =>
        new() { Status = BorrowInventoryItemStatus.Success, Item = item };

    public static BorrowInventoryItemOutcome InvalidInput(string violation) =>
        new() { Status = BorrowInventoryItemStatus.InvalidInput, Violation = violation };

    public static BorrowInventoryItemOutcome NotFound(string violation) =>
        new() { Status = BorrowInventoryItemStatus.NotFound, Violation = violation };

    public static BorrowInventoryItemOutcome Forbidden(string violation = "You do not have access to this club workspace.") =>
        new() { Status = BorrowInventoryItemStatus.Forbidden, Violation = violation };

    public static BorrowInventoryItemOutcome Conflict(string violation = "This item is already borrowed.") =>
        new() { Status = BorrowInventoryItemStatus.Conflict, Violation = violation };

    public static BorrowInventoryItemOutcome Failure(string error) =>
        new() { Status = BorrowInventoryItemStatus.Failure, Violation = error };
}
