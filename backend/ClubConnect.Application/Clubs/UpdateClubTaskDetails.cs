using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>Edits a task's title, description, due date and linked event (INC-75).</summary>
public sealed record UpdateClubTaskDetailsCommand
{
    public Guid ClubId { get; init; }
    public Guid TaskId { get; init; }
    /// <summary>The member making the change, taken from the token.</summary>
    public Guid AdminMemberId { get; init; }
    public string Title { get; init; } = string.Empty;
    public string? Description { get; init; }
    public DateOnly? DueDate { get; init; }
    /// <summary>An event of the same club, or null to remove the link.</summary>
    public Guid? EventId { get; init; }
}

public enum UpdateClubTaskDetailsStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden
}

public sealed record UpdateClubTaskDetailsOutcome
{
    public UpdateClubTaskDetailsStatus Status { get; init; }
    public ClubTask? Task { get; init; }
    public string? Violation { get; init; }

    public static UpdateClubTaskDetailsOutcome Success(ClubTask task) =>
        new() { Status = UpdateClubTaskDetailsStatus.Success, Task = task };

    public static UpdateClubTaskDetailsOutcome InvalidInput(string violation) =>
        new() { Status = UpdateClubTaskDetailsStatus.InvalidInput, Violation = violation };

    public static UpdateClubTaskDetailsOutcome NotFound(string violation) =>
        new() { Status = UpdateClubTaskDetailsStatus.NotFound, Violation = violation };

    public static UpdateClubTaskDetailsOutcome Forbidden(string violation) =>
        new() { Status = UpdateClubTaskDetailsStatus.Forbidden, Violation = violation };
}

/// <summary>
/// Club Admins edit a task (INC-75), with the same title and description rules as creating one.
/// The linked event must belong to the same club.
/// </summary>
public class UpdateClubTaskDetailsUseCase(IClubRepository clubRepository)
{
    public async Task<UpdateClubTaskDetailsOutcome> ExecuteAsync(
        UpdateClubTaskDetailsCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
            return UpdateClubTaskDetailsOutcome.InvalidInput("Command cannot be null.");
        if (command.ClubId == Guid.Empty || command.TaskId == Guid.Empty || command.AdminMemberId == Guid.Empty)
            return UpdateClubTaskDetailsOutcome.InvalidInput("Club, task and member IDs must be valid non-empty GUIDs.");
        if (string.IsNullOrWhiteSpace(command.Title))
            return UpdateClubTaskDetailsOutcome.InvalidInput("Task title is required.");

        var title = command.Title.Trim();
        if (title.Length > CreateClubTaskUseCase.MaxTitleLength)
            return UpdateClubTaskDetailsOutcome.InvalidInput($"Task title cannot exceed {CreateClubTaskUseCase.MaxTitleLength} characters.");

        var description = string.IsNullOrWhiteSpace(command.Description) ? null : command.Description.Trim();
        if (description is not null && description.Length > CreateClubTaskUseCase.MaxDescriptionLength)
            return UpdateClubTaskDetailsOutcome.InvalidInput($"Task description cannot exceed {CreateClubTaskUseCase.MaxDescriptionLength} characters.");

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
            return UpdateClubTaskDetailsOutcome.NotFound("Club not found.");

        var isAdmin = await clubRepository.IsClubAdminAsync(command.ClubId, command.AdminMemberId, cancellationToken).ConfigureAwait(false);
        if (!isAdmin)
            return UpdateClubTaskDetailsOutcome.Forbidden("Only Club Admins can edit tasks.");

        var task = await clubRepository.GetTaskByIdAsync(command.ClubId, command.TaskId, cancellationToken).ConfigureAwait(false);
        if (task is null)
            return UpdateClubTaskDetailsOutcome.NotFound("Task not found.");

        var eventProblem = await TaskEventRules.ValidateAsync(clubRepository, command.ClubId, command.EventId, cancellationToken).ConfigureAwait(false);
        if (eventProblem is not null)
            return UpdateClubTaskDetailsOutcome.InvalidInput(eventProblem);

        var updated = await clubRepository.UpdateTaskDetailsAsync(
            command.ClubId,
            command.TaskId,
            new ClubTaskDetails(title, description, command.DueDate, command.EventId),
            cancellationToken).ConfigureAwait(false);

        return updated is null
            ? UpdateClubTaskDetailsOutcome.NotFound("Task not found.")
            : UpdateClubTaskDetailsOutcome.Success(updated);
    }
}
