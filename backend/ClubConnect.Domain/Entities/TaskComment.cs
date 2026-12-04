namespace ClubConnect.Domain.Entities;

/// <summary>
/// A comment in the discussion of a Kanban task (INC-39/INC-40).
/// </summary>
public class TaskComment
{
    /// <summary>Maximum length of a comment body, in characters.</summary>
    public const int MaxBodyLength = 1000;

    public Guid Id { get; init; } = Guid.NewGuid();

    /// <summary>ID of the task the comment belongs to.</summary>
    public Guid TaskId { get; set; }

    /// <summary>Task the comment belongs to.</summary>
    public ClubTask? Task { get; set; }

    /// <summary>ID of the club member who wrote the comment.</summary>
    public Guid AuthorMemberId { get; set; }

    /// <summary>Member who wrote the comment.</summary>
    public Member? Author { get; set; }

    /// <summary>The comment text.</summary>
    public string Body { get; set; } = string.Empty;

    /// <summary>Creation timestamp in UTC.</summary>
    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;
}
