namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command payload for moving a task to another board column (INC-35, also used by drag and drop in INC-36).
/// </summary>
public sealed record UpdateClubTaskStatusCommand
{
    public Guid ClubId { get; init; }

    public Guid TaskId { get; init; }

    /// <summary>The authenticated member making the change; must be a member of the club.</summary>
    public Guid MemberId { get; init; }

    /// <summary>The new status as used by the API: <c>todo</c>, <c>in_progress</c> or <c>done</c>.</summary>
    public string Status { get; init; } = string.Empty;
}
