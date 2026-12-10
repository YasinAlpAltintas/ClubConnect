using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for an assign club task command (INC-38).
/// </summary>
public enum AssignClubTaskStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="AssignClubTaskUseCase"/>.
/// </summary>
public sealed record AssignClubTaskOutcome
{
    public AssignClubTaskStatus Status { get; init; }

    public ClubTask? Task { get; init; }

    public string? Violation { get; init; }

    /// <summary>
    /// Members who were not assigned before this change (INC-89). The notification bell (INC-79)
    /// will use this to tell each new assignee.
    /// </summary>
    public IReadOnlyList<Guid> NewlyAssignedMemberIds { get; init; } = [];

    public static AssignClubTaskOutcome Success(ClubTask task, IReadOnlyList<Guid>? newlyAssigned = null) =>
        new() { Status = AssignClubTaskStatus.Success, Task = task, NewlyAssignedMemberIds = newlyAssigned ?? [] };

    public static AssignClubTaskOutcome InvalidInput(string violation) =>
        new() { Status = AssignClubTaskStatus.InvalidInput, Violation = violation };

    public static AssignClubTaskOutcome NotFound(string violation) =>
        new() { Status = AssignClubTaskStatus.NotFound, Violation = violation };

    public static AssignClubTaskOutcome Forbidden(string violation = "Only Club Admins can assign tasks.") =>
        new() { Status = AssignClubTaskStatus.Forbidden, Violation = violation };

    public static AssignClubTaskOutcome Failure(string error) =>
        new() { Status = AssignClubTaskStatus.Failure, Violation = error };
}
