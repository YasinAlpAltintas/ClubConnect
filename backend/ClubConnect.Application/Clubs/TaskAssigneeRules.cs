using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>Checks a requested list of task assignees (INC-89).</summary>
public static class TaskAssigneeRules
{
    /// <summary>
    /// The list to save: the new list when given, otherwise the single legacy id (null = nobody).
    /// Duplicates are removed, the order is kept.
    /// </summary>
    public static IReadOnlyList<Guid> Resolve(IReadOnlyList<Guid>? assigneeMemberIds, Guid? legacyAssigneeMemberId) =>
        (assigneeMemberIds ?? (legacyAssigneeMemberId is Guid single ? [single] : [])).Distinct().ToList();

    /// <summary>Returns the problem with the list, or null when every id is a member of the club and there are at most 5.</summary>
    public static async Task<string?> ValidateAsync(
        IClubRepository clubs,
        Guid clubId,
        IReadOnlyList<Guid> memberIds,
        CancellationToken cancellationToken)
    {
        if (memberIds.Any(id => id == Guid.Empty))
            return "Assignee member ID must be a valid non-empty GUID.";
        if (memberIds.Count > ClubTask.MaxAssignees)
            return $"A task can have at most {ClubTask.MaxAssignees} assignees.";

        foreach (var memberId in memberIds)
        {
            var member = await clubs.GetClubMemberAsync(clubId, memberId, cancellationToken).ConfigureAwait(false);
            if (member is null)
                return "The selected assignee is not a member of this club.";
        }

        return null;
    }
}
