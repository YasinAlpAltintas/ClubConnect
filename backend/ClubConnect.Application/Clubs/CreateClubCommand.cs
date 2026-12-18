namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command to create a new club workspace.
/// </summary>
public sealed record CreateClubCommand
{
    /// <summary>Name of the club.</summary>
    public string Name { get; init; } = string.Empty;

    /// <summary>Optional club description.</summary>
    public string? Description { get; init; }

    /// <summary>INC-71: optional club details.</summary>
    public string? Type { get; init; }
    public string? Address { get; init; }
    public string? Colour { get; init; }
    public string? ContactEmail { get; init; }
    public string? Website { get; init; }

    /// <summary>Member ID of the creator extracted from JWT claims.</summary>
    public Guid AdminMemberId { get; init; }
}
