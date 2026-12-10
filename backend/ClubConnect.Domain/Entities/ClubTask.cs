namespace ClubConnect.Domain.Entities;

/// <summary>
/// A unit of work tracked on a club's Kanban board (INC-27).
/// </summary>
public class ClubTask
{
    public Guid Id { get; init; } = Guid.NewGuid();

    /// <summary>ID of the owning club workspace.</summary>
    public Guid ClubId { get; set; }

    /// <summary>Owning club entity.</summary>
    public Club? Club { get; set; }

    /// <summary>Short title of the task (e.g. "Book the sports hall").</summary>
    public string Title { get; set; } = string.Empty;

    /// <summary>Optional details about the task.</summary>
    public string? Description { get; set; }

    /// <summary>Current workflow status, which decides the board column.</summary>
    public ClubTaskStatus Status { get; set; } = ClubTaskStatus.ToDo;

    /// <summary>Optional day the task should be done by (INC-75).</summary>
    public DateOnly? DueDate { get; set; }

    /// <summary>Optional event of the same club this task prepares (INC-75). Deleting the event only clears the link.</summary>
    public Guid? EventId { get; set; }
    public ClubEvent? Event { get; set; }

    /// <summary>The most members a task can be assigned to (INC-89).</summary>
    public const int MaxAssignees = 5;

    /// <summary>Members this task is assigned to (0 to <see cref="MaxAssignees"/>), INC-89.</summary>
    public ICollection<ClubTaskAssignee> Assignees { get; set; } = new List<ClubTaskAssignee>();

    /// <summary>ID of the club member who created the task.</summary>
    public Guid CreatedByMemberId { get; set; }

    /// <summary>Member who created the task.</summary>
    public Member? CreatedByMember { get; set; }

    /// <summary>Creation timestamp in UTC.</summary>
    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;

    /// <summary>Discussion of the task (INC-39).</summary>
    public ICollection<TaskComment> Comments { get; set; } = new List<TaskComment>();
}
