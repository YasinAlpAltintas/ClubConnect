using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for a get club inventory query.
/// </summary>
public enum GetClubInventoryStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="GetClubInventoryUseCase"/>.
/// </summary>
public sealed record GetClubInventoryOutcome
{
    public GetClubInventoryStatus Status { get; init; }

    public IReadOnlyList<InventoryItem> Items { get; init; } = Array.Empty<InventoryItem>();

    public string? Violation { get; init; }

    public static GetClubInventoryOutcome Success(IReadOnlyList<InventoryItem> items) =>
        new() { Status = GetClubInventoryStatus.Success, Items = items };

    public static GetClubInventoryOutcome InvalidInput(string violation) =>
        new() { Status = GetClubInventoryStatus.InvalidInput, Violation = violation };

    public static GetClubInventoryOutcome NotFound(string violation = "Club not found.") =>
        new() { Status = GetClubInventoryStatus.NotFound, Violation = violation };

    public static GetClubInventoryOutcome Forbidden(string violation = "You do not have access to this club workspace.") =>
        new() { Status = GetClubInventoryStatus.Forbidden, Violation = violation };

    public static GetClubInventoryOutcome Failure(string error) =>
        new() { Status = GetClubInventoryStatus.Failure, Violation = error };
}
