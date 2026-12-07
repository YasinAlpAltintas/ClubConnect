using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for adding an inventory item.
/// </summary>
public enum AddInventoryItemStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="AddInventoryItemUseCase"/>.
/// </summary>
public sealed record AddInventoryItemOutcome
{
    public AddInventoryItemStatus Status { get; init; }

    /// <summary>The added items: one, or several numbered ones.</summary>
    public IReadOnlyList<InventoryItem> Items { get; init; } = Array.Empty<InventoryItem>();

    public string? Violation { get; init; }

    public static AddInventoryItemOutcome Success(IReadOnlyList<InventoryItem> items) =>
        new() { Status = AddInventoryItemStatus.Success, Items = items };

    public static AddInventoryItemOutcome InvalidInput(string violation) =>
        new() { Status = AddInventoryItemStatus.InvalidInput, Violation = violation };

    public static AddInventoryItemOutcome NotFound(string violation = "Club not found.") =>
        new() { Status = AddInventoryItemStatus.NotFound, Violation = violation };

    public static AddInventoryItemOutcome Forbidden(string violation = "Only Club Admins can add inventory items.") =>
        new() { Status = AddInventoryItemStatus.Forbidden, Violation = violation };

    public static AddInventoryItemOutcome Failure(string error) =>
        new() { Status = AddInventoryItemStatus.Failure, Violation = error };
}
