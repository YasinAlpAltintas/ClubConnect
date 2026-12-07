namespace ClubConnect.Application.Clubs;

/// <summary>
/// Command for adding a comment to a Kanban task (INC-40).
/// The author is always the authenticated member, never a value from the request body.
/// </summary>
public sealed record AddTaskCommentCommand
{
    public Guid ClubId { get; init; }
    public Guid TaskId { get; init; }
    public Guid AuthorMemberId { get; init; }
    public string Body { get; init; } = string.Empty;
}
