namespace ClubConnect.Domain.Entities;

/// <summary>One member assigned to a task (INC-89). A task has at most <see cref="ClubTask.MaxAssignees"/>.</summary>
public class ClubTaskAssignee
{
    public Guid TaskId { get; set; }
    public ClubTask? Task { get; set; }

    public Guid MemberId { get; set; }
    public Member? Member { get; set; }

    /// <summary>When the member was assigned; assignees are shown in this order.</summary>
    public DateTimeOffset AssignedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
