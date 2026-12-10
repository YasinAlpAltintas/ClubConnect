using ClubConnect.Domain.Entities;

namespace ClubConnect.Api.Tests;

/// <summary>Helpers for tests written before tasks had a list of assignees (INC-89).</summary>
internal static class TaskTestExtensions
{
    /// <summary>An assignee list with the given member, or an empty list for null.</summary>
    public static List<ClubTaskAssignee> AssigneesOf(Guid? memberId) =>
        memberId is Guid id ? [new ClubTaskAssignee { MemberId = id }] : [];

    /// <summary>The first assignee's member id, or null when nobody is assigned.</summary>
    public static Guid? FirstAssigneeId(this ClubTask task) =>
        task.Assignees.OrderBy(a => a.AssignedAtUtc).Select(a => (Guid?)a.MemberId).FirstOrDefault();
}
