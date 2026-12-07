using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for adding a comment to a Kanban task (INC-40).
/// Any member of the task's club may comment. The text is trimmed, must not be blank and is at most
/// <see cref="TaskComment.MaxBodyLength"/> characters. Membership is checked before the task is looked up,
/// so someone outside the club cannot learn whether a task exists.
/// </summary>
public class AddTaskCommentUseCase(IClubRepository clubRepository)
{
    public async Task<AddTaskCommentOutcome> ExecuteAsync(
        AddTaskCommentCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
        {
            return AddTaskCommentOutcome.InvalidInput("Command cannot be null.");
        }

        if (command.ClubId == Guid.Empty || command.TaskId == Guid.Empty || command.AuthorMemberId == Guid.Empty)
        {
            return AddTaskCommentOutcome.InvalidInput("Club, task and member IDs must be valid non-empty GUIDs.");
        }

        var body = command.Body?.Trim() ?? string.Empty;
        if (body.Length == 0)
        {
            return AddTaskCommentOutcome.InvalidInput("Comment cannot be empty.");
        }

        if (body.Length > TaskComment.MaxBodyLength)
        {
            return AddTaskCommentOutcome.InvalidInput($"Comment cannot be longer than {TaskComment.MaxBodyLength} characters.");
        }

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return AddTaskCommentOutcome.NotFound("Club not found.");
        }

        var member = await clubRepository.GetClubMemberAsync(command.ClubId, command.AuthorMemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
        {
            return AddTaskCommentOutcome.Forbidden();
        }

        var task = await clubRepository.GetTaskByIdAsync(command.ClubId, command.TaskId, cancellationToken).ConfigureAwait(false);
        if (task is null)
        {
            return AddTaskCommentOutcome.NotFound("Task not found.");
        }

        var saved = await clubRepository.AddTaskCommentAsync(new TaskComment
        {
            TaskId = command.TaskId,
            AuthorMemberId = command.AuthorMemberId,
            Body = body,
        }, cancellationToken).ConfigureAwait(false);

        return AddTaskCommentOutcome.Success(saved);
    }
}
