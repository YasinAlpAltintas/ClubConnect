namespace ClubConnect.Domain.Entities;

/// <summary>
/// A piece of equipment a club owns, such as a beamer or a set of keys (INC-41).
/// Whether it is available follows from its loans: an item with an open loan is borrowed.
/// </summary>
public class InventoryItem
{
    /// <summary>Maximum length of an item name, in characters.</summary>
    public const int MaxNameLength = 100;

    /// <summary>Maximum length of an item description, in characters.</summary>
    public const int MaxDescriptionLength = 500;

    public Guid Id { get; init; } = Guid.NewGuid();

    /// <summary>ID of the owning club workspace.</summary>
    public Guid ClubId { get; set; }

    /// <summary>Owning club entity.</summary>
    public Club? Club { get; set; }

    /// <summary>Name of the item (e.g. "Beamer").</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Optional details about the item.</summary>
    public string? Description { get; set; }

    /// <summary>Creation timestamp in UTC.</summary>
    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    /// <summary>Borrowing history of the item; at most one loan is open at a time.</summary>
    public ICollection<ItemLoan> Loans { get; set; } = new List<ItemLoan>();
}
