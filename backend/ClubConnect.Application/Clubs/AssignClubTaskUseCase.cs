using ClubConnect.Domain.Abstractions;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for assigning, reassigning or clearing the assignee of an existing task (INC-38).
/// Only Club Admins of the club can change assignments; the task must belong to the club and the new
/// assignee must be a member of the same club. A rejected request never changes the current assignee.
/// </summary>
public class AssignClubTaskUseCase(IClubRepository clubRepository)
{
    public async Task<AssignClubTaskOutcome> ExecuteAsync(
        AssignClubTaskCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
        {
            return AssignClubTaskOutcome.InvalidInput("Command cannot be null.");
        }

        if (command.ClubId == Guid.Empty || command.TaskId == Guid.Empty || command.AdminMemberId == Guid.Empty)
        {
            return AssignClubTaskOutcome.InvalidInput("Club, task and member IDs must be valid non-empty GUIDs.");
        }


        if (TaskAssigneeRules.Resolve(command.AssigneeMemberIds, command.AssigneeMemberId).Any(id => id == Guid.Empty))
        {
            return AssignClubTaskOutcome.InvalidInput("Assignee member ID must be a valid non-empty GUID.");
        }

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return AssignClubTaskOutcome.NotFound("Club not found.");
        }

        var isAdmin = await clubRepository.IsClubAdminAsync(command.ClubId, command.AdminMemberId, cancellationToken).ConfigureAwait(false);
        if (!isAdmin)
        {
            return AssignClubTaskOutcome.Forbidden("Only Club Admins can assign tasks.");
        }

        var task = await clubRepository.GetTaskByIdAsync(command.ClubId, command.TaskId, cancellationToken).ConfigureAwait(false);
        if (task is null)
        {
            return AssignClubTaskOutcome.NotFound("Task not found.");
        }

        var assigneeIds = TaskAssigneeRules.Resolve(command.AssigneeMemberIds, command.AssigneeMemberId);
        var problem = await TaskAssigneeRules.ValidateAsync(clubRepository, command.ClubId, assigneeIds, cancellationToken).ConfigureAwait(false);
        if (problem is not null)
        {
            return AssignClubTaskOutcome.InvalidInput(problem);
        }

        var before = task.Assignees.Select(a => a.MemberId).ToHashSet();
        var updated = await clubRepository.UpdateTaskAssigneesAsync(command.ClubId, command.TaskId, assigneeIds, cancellationToken).ConfigureAwait(false);
        return updated is null
            ? AssignClubTaskOutcome.NotFound("Task not found.")
            : AssignClubTaskOutcome.Success(updated, assigneeIds.Where(id => !before.Contains(id)).ToList());
    }
}
