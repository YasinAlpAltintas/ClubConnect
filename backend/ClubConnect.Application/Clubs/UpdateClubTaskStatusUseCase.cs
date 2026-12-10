using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for moving a task to To Do, In Progress or Done (INC-35). Drag and drop (INC-36) uses the same use case.
/// Only the member the task is assigned to and Club Admins may change the status; an unassigned task only
/// Club Admins (INC-103). Any transition is allowed, including reopening a done task.
/// Choosing the current status changes nothing. A rejected request never changes the saved status.
/// </summary>
public class UpdateClubTaskStatusUseCase(IClubRepository clubRepository)
{
    private const string ClubAdminRole = "Club Admin";

    /// <summary>Parses the API value (<c>todo</c>, <c>in_progress</c>, <c>done</c>) into a status.</summary>
    public static bool TryParseStatus(string? value, out ClubTaskStatus status)
    {
        switch (value?.Trim().ToLowerInvariant())
        {
            case "todo":
                status = ClubTaskStatus.ToDo;
                return true;
            case "in_progress":
                status = ClubTaskStatus.InProgress;
                return true;
            case "done":
                status = ClubTaskStatus.Done;
                return true;
            default:
                status = default;
                return false;
        }
    }

    public async Task<UpdateClubTaskStatusOutcome> ExecuteAsync(
        UpdateClubTaskStatusCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
        {
            return UpdateClubTaskStatusOutcome.InvalidInput("Command cannot be null.");
        }

        if (command.ClubId == Guid.Empty || command.TaskId == Guid.Empty || command.MemberId == Guid.Empty)
        {
            return UpdateClubTaskStatusOutcome.InvalidInput("Club, task and member IDs must be valid non-empty GUIDs.");
        }

        if (!TryParseStatus(command.Status, out var newStatus))
        {
            return UpdateClubTaskStatusOutcome.InvalidInput("Status must be one of: todo, in_progress, done.");
        }

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return UpdateClubTaskStatusOutcome.NotFound("Club not found.");
        }

        var member = await clubRepository.GetClubMemberAsync(command.ClubId, command.MemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
        {
            return UpdateClubTaskStatusOutcome.Forbidden("You do not have access to this club workspace.");
        }

        var task = await clubRepository.GetTaskByIdAsync(command.ClubId, command.TaskId, cancellationToken).ConfigureAwait(false);
        if (task is null)
        {
            return UpdateClubTaskStatusOutcome.NotFound("Task not found.");
        }

        var isAssignee = task.Assignees.Any(a => a.MemberId == command.MemberId);
        var isAdmin = string.Equals(member.Role, ClubAdminRole, StringComparison.Ordinal);
        if (!isAssignee && !isAdmin)
        {
            return UpdateClubTaskStatusOutcome.Forbidden(
                "Only the member this task is assigned to and Club Admins can change its status.");
        }

        if (task.Status == newStatus)
        {
            return UpdateClubTaskStatusOutcome.Success(task);
        }

        var updated = await clubRepository.UpdateTaskStatusAsync(command.ClubId, command.TaskId, newStatus, cancellationToken).ConfigureAwait(false);
        return updated is null
            ? UpdateClubTaskStatusOutcome.NotFound("Task not found.")
            : UpdateClubTaskStatusOutcome.Success(updated);
    }
}
