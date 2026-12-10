namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command payload for assigning, reassigning or clearing the assignee of an existing task (INC-38).
/// </summary>
public sealed record AssignClubTaskCommand
{
    public Guid ClubId { get; init; }

    public Guid TaskId { get; init; }

    /// <summary>The authenticated member making the change; must be a Club Admin of the club.</summary>
    public Guid AdminMemberId { get; init; }

    /// <summary>The new assignee, or <c>null</c> to make the task unassigned.</summary>
    public Guid? AssigneeMemberId { get; init; }

    /// <summary>
    /// The members to assign, at most 5 (INC-89). When set, <see cref="AssigneeMemberId"/> is ignored;
    /// that single id stays supported for older clients.
    /// </summary>
    public IReadOnlyList<Guid>? AssigneeMemberIds { get; init; }
}
