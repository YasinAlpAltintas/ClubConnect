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

    /// <summary>Maximum length of where an item is kept, in characters.</summary>
    public const int MaxLocationLength = 100;

    /// <summary>Category used when none is given.</summary>
    public const string DefaultCategory = "other";

    /// <summary>The categories an item can have (INC-92).</summary>
    public static readonly IReadOnlyList<string> Categories =
        ["audio_video", "books", "keys", "tools", "kits", "kitchen", "furniture", "supplies", "other"];

    /// <summary>Longest loan used when none is given: 2 weeks.</summary>
    public const int DefaultMaxLoanDays = 14;

    /// <summary>The longest-loan choices, in days: 1 week, 2 weeks, 1 month, 2 months (INC-92).</summary>
    public static readonly IReadOnlyList<int> MaxLoanDayOptions = [7, 14, 30, 60];

    public Guid Id { get; init; } = Guid.NewGuid();

    /// <summary>ID of the owning club workspace.</summary>
    public Guid ClubId { get; set; }

    /// <summary>Owning club entity.</summary>
    public Club? Club { get; set; }

    /// <summary>Name of the item (e.g. "Beamer").</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Optional details about the item.</summary>
    public string? Description { get; set; }

    /// <summary>Category of the item, one of <see cref="Categories"/> (INC-92).</summary>
    public string Category { get; set; } = DefaultCategory;

    /// <summary>Where the item is kept, e.g. "cupboard in lab 2" (INC-92).</summary>
    public string? Location { get; set; }

    /// <summary>Whether members can take the item home; <c>false</c> means it stays at the club (INC-92).</summary>
    public bool CanBeBorrowed { get; set; } = true;

    /// <summary>The longest a member may borrow the item, in days; one of <see cref="MaxLoanDayOptions"/> (INC-92).</summary>
    public int MaxLoanDays { get; set; } = DefaultMaxLoanDays;

    /// <summary>Creation timestamp in UTC.</summary>
    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    /// <summary>Borrowing history of the item; at most one loan is open at a time.</summary>
    public ICollection<ItemLoan> Loans { get; set; } = new List<ItemLoan>();
}
