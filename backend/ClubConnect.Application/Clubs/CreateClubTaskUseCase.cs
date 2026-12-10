using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for creating a task on a club's Kanban board (INC-37).
/// Only Club Admins of the club can create tasks. A new task always starts in To Do.
/// The optional assignee must be a member of the same club, so tasks never point outside the tenant.
/// </summary>
public class CreateClubTaskUseCase(IClubRepository clubRepository)
{
    public const int MaxTitleLength = 100;
    public const int MaxDescriptionLength = 1000;

    public async Task<CreateClubTaskOutcome> ExecuteAsync(
        CreateClubTaskCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
        {
            return CreateClubTaskOutcome.InvalidInput("Command cannot be null.");
        }

        if (command.ClubId == Guid.Empty)
        {
            return CreateClubTaskOutcome.InvalidInput("Club ID must be a valid non-empty GUID.");
        }

        if (command.AdminMemberId == Guid.Empty)
        {
            return CreateClubTaskOutcome.InvalidInput("Admin member ID must be a valid non-empty GUID.");
        }

        if (string.IsNullOrWhiteSpace(command.Title))
        {
            return CreateClubTaskOutcome.InvalidInput("Task title is required.");
        }

        var trimmedTitle = command.Title.Trim();
        if (trimmedTitle.Length > MaxTitleLength)
        {
            return CreateClubTaskOutcome.InvalidInput($"Task title cannot exceed {MaxTitleLength} characters.");
        }

        var trimmedDescription = string.IsNullOrWhiteSpace(command.Description) ? null : command.Description.Trim();
        if (trimmedDescription is not null && trimmedDescription.Length > MaxDescriptionLength)
        {
            return CreateClubTaskOutcome.InvalidInput($"Task description cannot exceed {MaxDescriptionLength} characters.");
        }

        var assigneeIds = TaskAssigneeRules.Resolve(command.AssigneeMemberIds, command.AssigneeMemberId);
        if (assigneeIds.Any(id => id == Guid.Empty))
        {
            return CreateClubTaskOutcome.InvalidInput("Assignee member ID must be a valid non-empty GUID.");
        }

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return CreateClubTaskOutcome.NotFound("Club not found.");
        }

        var isAdmin = await clubRepository.IsClubAdminAsync(command.ClubId, command.AdminMemberId, cancellationToken).ConfigureAwait(false);
        if (!isAdmin)
        {
            return CreateClubTaskOutcome.Forbidden("Only Club Admins can create tasks.");
        }

        var problem = await TaskAssigneeRules.ValidateAsync(clubRepository, command.ClubId, assigneeIds, cancellationToken).ConfigureAwait(false)
            ?? await TaskEventRules.ValidateAsync(clubRepository, command.ClubId, command.EventId, cancellationToken).ConfigureAwait(false);
        if (problem is not null)
        {
            return CreateClubTaskOutcome.InvalidInput(problem);
        }

        var task = new ClubTask
        {
            Id = Guid.NewGuid(),
            ClubId = command.ClubId,
            Title = trimmedTitle,
            Description = trimmedDescription,
            Status = ClubTaskStatus.ToDo,
            DueDate = command.DueDate,
            EventId = command.EventId,
            CreatedByMemberId = command.AdminMemberId,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        var assignedAt = task.CreatedAtUtc;
        for (var i = 0; i < assigneeIds.Count; i++)
        {
            task.Assignees.Add(new ClubTaskAssignee { TaskId = task.Id, MemberId = assigneeIds[i], AssignedAtUtc = assignedAt.AddTicks(i) });
        }

        var created = await clubRepository.CreateTaskAsync(task, cancellationToken).ConfigureAwait(false);
        return CreateClubTaskOutcome.Success(created);
    }
}
