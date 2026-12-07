namespace ClubConnect.Application.Clubs;

/// <summary>
/// Query for reading the discussion of a Kanban task (INC-39).
/// </summary>
public sealed record GetTaskCommentsQuery
{
    public Guid ClubId { get; init; }
    public Guid TaskId { get; init; }
    public Guid RequestingMemberId { get; init; }
}
