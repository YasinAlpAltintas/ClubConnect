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

        if (command.AssigneeMemberId == Guid.Empty)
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

        if (command.AssigneeMemberId is Guid assigneeId)
        {
            var assignee = await clubRepository.GetClubMemberAsync(command.ClubId, assigneeId, cancellationToken).ConfigureAwait(false);
            if (assignee is null)
            {
                return CreateClubTaskOutcome.InvalidInput("The selected assignee is not a member of this club.");
            }
        }

        var task = new ClubTask
        {
            Id = Guid.NewGuid(),
            ClubId = command.ClubId,
            Title = trimmedTitle,
            Description = trimmedDescription,
            Status = ClubTaskStatus.ToDo,
            AssigneeMemberId = command.AssigneeMemberId,
            CreatedByMemberId = command.AdminMemberId,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };

        var created = await clubRepository.CreateTaskAsync(task, cancellationToken).ConfigureAwait(false);
        return CreateClubTaskOutcome.Success(created);
    }
}
