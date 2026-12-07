using ClubConnect.Domain.Abstractions;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for reading the discussion of a Kanban task (INC-39).
/// Only members of the task's club can read it. Membership is checked before the task is looked up,
/// so someone outside the club cannot learn whether a task exists or what was said about it.
/// </summary>
public class GetTaskCommentsUseCase(IClubRepository clubRepository)
{
    public async Task<GetTaskCommentsOutcome> ExecuteAsync(
        GetTaskCommentsQuery query,
        CancellationToken cancellationToken = default)
    {
        if (query is null)
        {
            return GetTaskCommentsOutcome.InvalidInput("Query cannot be null.");
        }

        if (query.ClubId == Guid.Empty || query.TaskId == Guid.Empty || query.RequestingMemberId == Guid.Empty)
        {
            return GetTaskCommentsOutcome.InvalidInput("Club, task and member IDs must be valid non-empty GUIDs.");
        }

        var club = await clubRepository.GetByIdAsync(query.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return GetTaskCommentsOutcome.NotFound("Club not found.");
        }

        var member = await clubRepository.GetClubMemberAsync(query.ClubId, query.RequestingMemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
        {
            return GetTaskCommentsOutcome.Forbidden();
        }

        var comments = await clubRepository.GetTaskCommentsAsync(query.ClubId, query.TaskId, cancellationToken).ConfigureAwait(false);
        return comments is null
            ? GetTaskCommentsOutcome.NotFound("Task not found.")
            : GetTaskCommentsOutcome.Success(comments);
    }
}
