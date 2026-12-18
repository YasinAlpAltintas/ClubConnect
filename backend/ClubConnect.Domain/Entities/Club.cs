namespace ClubConnect.Domain.Entities;

/// <summary>
/// A club workspace in ClubConnect.
/// Represents a student club, sports association, or academic society.
/// </summary>
public class Club
{
    public Guid Id { get; init; } = Guid.NewGuid();

    /// <summary>Display name of the club (e.g. "Leuven Coding Society").</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Optional summary or mission statement of the club.</summary>
    public string? Description { get; set; }

    /// <summary>INC-71: "sport", "study", "culture" or "other".</summary>
    public string? Type { get; set; }

    /// <summary>INC-71: where the club meets.</summary>
    public string? Address { get; set; }

    /// <summary>INC-71: the colour of the club avatar until there is a logo ("indigo", "sky", ...).</summary>
    public string? Colour { get; set; }

    /// <summary>INC-71: the address members can write to.</summary>
    public string? ContactEmail { get; set; }

    /// <summary>INC-71: the club's own website.</summary>
    public string? Website { get; set; }

    /// <summary>Timestamp when the club was created in UTC.</summary>
    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    /// <summary>Memberships linked to this club.</summary>
    public ICollection<Membership> Memberships { get; set; } = new List<Membership>();

    /// <summary>Invite codes generated for this club.</summary>
    public ICollection<ClubInvite> Invites { get; set; } = new List<ClubInvite>();

    /// <summary>Scheduled events belonging to this club.</summary>
    public ICollection<ClubEvent> Events { get; set; } = new List<ClubEvent>();

    /// <summary>Kanban tasks belonging to this club (INC-27).</summary>
    public ICollection<ClubTask> Tasks { get; set; } = new List<ClubTask>();

    /// <summary>Equipment of the club (INC-41).</summary>
    public ICollection<InventoryItem> InventoryItems { get; set; } = new List<InventoryItem>();
}
