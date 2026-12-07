namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command to add an item to a club's inventory (INC-32), with its category, place and loan rules (INC-92).
/// The admin comes from the JWT, never from the request body.
/// </summary>
public sealed record AddInventoryItemCommand
{
    public Guid ClubId { get; init; }
    public Guid AdminMemberId { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Description { get; init; }

    /// <summary>One of the item categories; <c>null</c> means "other".</summary>
    public string? Category { get; init; }

    /// <summary>Where the item is kept.</summary>
    public string? Location { get; init; }

    /// <summary>Whether members can borrow it; <c>false</c> means it stays at the club.</summary>
    public bool CanBeBorrowed { get; init; } = true;

    /// <summary>Longest loan in days (7, 14, 30 or 60); <c>null</c> means 2 weeks.</summary>
    public int? MaxLoanDays { get; init; }

    /// <summary>How many to add (1 to 20). More than one adds numbered items, e.g. "Walkie-talkie 1, 2, 3".</summary>
    public int Quantity { get; init; } = 1;
}
