using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for returning an inventory item.
/// </summary>
public enum ReturnInventoryItemStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    /// <summary>The item is not borrowed (also when it was just returned by someone else).</summary>
    Conflict,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="ReturnInventoryItemUseCase"/>.
/// </summary>
public sealed record ReturnInventoryItemOutcome
{
    public ReturnInventoryItemStatus Status { get; init; }

    /// <summary>The returned item, now available.</summary>
    public InventoryItem? Item { get; init; }

    public string? Violation { get; init; }

    public static ReturnInventoryItemOutcome Success(InventoryItem item) =>
        new() { Status = ReturnInventoryItemStatus.Success, Item = item };

    public static ReturnInventoryItemOutcome InvalidInput(string violation) =>
        new() { Status = ReturnInventoryItemStatus.InvalidInput, Violation = violation };

    public static ReturnInventoryItemOutcome NotFound(string violation) =>
        new() { Status = ReturnInventoryItemStatus.NotFound, Violation = violation };

    public static ReturnInventoryItemOutcome Forbidden(string violation) =>
        new() { Status = ReturnInventoryItemStatus.Forbidden, Violation = violation };

    public static ReturnInventoryItemOutcome Conflict(string violation = "This item is not borrowed.") =>
        new() { Status = ReturnInventoryItemStatus.Conflict, Violation = violation };

    public static ReturnInventoryItemOutcome Failure(string error) =>
        new() { Status = ReturnInventoryItemStatus.Failure, Violation = error };
}
