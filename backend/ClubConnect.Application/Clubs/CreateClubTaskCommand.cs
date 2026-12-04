namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command payload for creating a new task on a club's Kanban board (INC-37).
/// </summary>
public sealed record CreateClubTaskCommand
{
    public Guid ClubId { get; init; }

    /// <summary>The authenticated member creating the task; must be a Club Admin of the club.</summary>
    public Guid AdminMemberId { get; init; }

    public string Title { get; init; } = string.Empty;

    public string? Description { get; init; }

    /// <summary>Optional member to assign the task to; must be a member of the same club.</summary>
    public Guid? AssigneeMemberId { get; init; }
}
