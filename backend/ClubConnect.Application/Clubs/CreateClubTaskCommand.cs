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

    /// <summary>
    /// The members to assign, at most 5 (INC-89). When set, <see cref="AssigneeMemberId"/> is ignored;
    /// that single id stays supported for older clients.
    /// </summary>
    public IReadOnlyList<Guid>? AssigneeMemberIds { get; init; }

    /// <summary>Optional day the task should be done by (INC-75).</summary>
    public DateOnly? DueDate { get; init; }

    /// <summary>Optional event of the same club this task prepares (INC-75).</summary>
    public Guid? EventId { get; init; }
}
