using ClubConnect.Domain.Entities;

namespace ClubConnect.Domain.Abstractions;

/// <summary>
/// Status outcome for a join club operation at the repository/persistence layer.
/// </summary>
public enum JoinClubRepositoryStatus
{
    Success,
    NotFound,
    Expired,
    AlreadyMember,
    Failure
}

/// <summary>
/// Result of attempting to join a club using an invite code at the persistence level.
/// </summary>
public sealed record JoinClubResult(
    JoinClubRepositoryStatus Status,
    Guid? ClubId = null,
    string? Name = null,
    string? Description = null,
    string? Role = null,
    DateTimeOffset? JoinedAtUtc = null,
    string? ErrorMessage = null);

/// <summary>
/// Summary representation of a club and the user's role in it.
/// If the member is a "Club Admin", <see cref="InviteCode"/> contains the club's active invite code.
/// </summary>
public sealed record ClubMembershipSummary(
    Guid Id,
    string Name,
    string? Description,
    string Role,
    string? InviteCode = null,
    string? Type = null,
    string? Address = null,
    string? Colour = null,
    string? ContactEmail = null,
    string? Website = null,
    string? LogoVersion = null);

/// <summary>The details of a club that its admins can change (INC-71, "Club details").</summary>
public sealed record ClubDetails(
    string Name,
    string? Description,
    string? Type,
    string? Address,
    string? Colour,
    string? ContactEmail,
    string? Website);

/// <summary>
/// Detailed representation of a member in a club workspace for administration overviews.
/// </summary>
public sealed record ClubMemberDetail(
    Guid MemberId,
    string DisplayName,
    string Email,
    string Role,
    DateTimeOffset JoinedAtUtc);

/// <summary>
/// Persistence operations for <see cref="Club"/> and its associated memberships and invite codes.
/// </summary>
public interface IClubRepository
{
    /// <summary>
    /// Atomically creates a new club, assigns the specified member as the initial "Club Admin",
    /// and generates a unique active 6-digit invite code.
    /// Must execute inside a single transaction and roll back if any step fails.
    /// </summary>
    Task<Club> CreateClubWithAdminAsync(
        string name,
        string? description,
        Guid adminMemberId,
        CancellationToken cancellationToken);

    /// <summary>INC-73: the club's logo, or null when it has none.</summary>
    Task<ClubLogo?> GetLogoAsync(Guid clubId, CancellationToken cancellationToken);

    /// <summary>INC-73: sets or replaces the club's logo.</summary>
    Task<ClubLogo> SaveLogoAsync(Guid clubId, byte[] content, string contentType, CancellationToken cancellationToken);

    /// <summary>INC-73: removes the club's logo; false when there was none.</summary>
    Task<bool> RemoveLogoAsync(Guid clubId, CancellationToken cancellationToken);

    /// <summary>Saves the club's details (INC-71); null when the club does not exist.</summary>
    Task<Club?> UpdateClubDetailsAsync(
        Guid clubId,
        ClubDetails details,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves all clubs that the specified member belongs to, along with their role in each club.
    /// Includes the active invite code if the member is a "Club Admin".
    /// </summary>
    Task<IReadOnlyList<ClubMembershipSummary>> GetClubsForMemberAsync(
        Guid memberId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves a specific club for a member, verifying that the member belongs to the club.
    /// Returns <c>null</c> if the club does not exist or the member has no active membership in it.
    /// </summary>
    Task<ClubMembershipSummary?> GetClubForMemberAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Finds a club by its unique identifier.
    /// </summary>
    Task<Club?> GetByIdAsync(
        Guid clubId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Finds an active invite code by its 6-digit string code.
    /// </summary>
    Task<ClubInvite?> GetActiveInviteCodeAsync(
        string code,
        CancellationToken cancellationToken);

    /// <summary>
    /// Finds the currently active invite code for the given club ID.
    /// </summary>
    Task<ClubInvite?> GetInviteCodeForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Atomically joins a club using an invite code, assigning the user the "Club Member" role.
    /// Returns <see cref="JoinClubRepositoryStatus.AlreadyMember"/> if the member is already part of the club.
    /// </summary>
    Task<JoinClubResult> JoinClubByInviteCodeAsync(
        string code,
        Guid memberId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves all members belonging to the specified club, ordered deterministically by display name or email.
    /// </summary>
    Task<IReadOnlyList<ClubMemberDetail>> GetMembersForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Checks if the specified member has the "Club Admin" role in the specified club workspace.
    /// </summary>
    Task<bool> IsClubAdminAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Updates the role of a member in a club workspace (e.g. promoting "Club Member" to "Club Admin").
    /// Returns <c>true</c> if the membership was found and updated, otherwise <c>false</c>.
    /// </summary>
    Task<bool> UpdateMemberRoleAsync(
        Guid clubId,
        Guid memberId,
        string newRole,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves a specific member's detail in a club workspace.
    /// Returns <c>null</c> if the member does not belong to the club.
    /// </summary>
    Task<ClubMemberDetail?> GetClubMemberAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Removes a member from a club workspace, revoking all membership privileges.
    /// Returns <c>true</c> if the membership was found and removed, otherwise <c>false</c>.
    /// </summary>
    Task<bool> RemoveMemberAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Returns the number of active Club Admins in the specified club workspace.
    /// </summary>
    Task<int> GetAdminCountForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves scheduled events for a specific club within an optional date-time range.
    /// Ordered chronologically by start time.
    /// </summary>
    Task<IReadOnlyList<ClubEvent>> GetEventsForClubAsync(
        Guid clubId,
        DateTimeOffset? fromUtc,
        DateTimeOffset? toUtc,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves all Kanban tasks of a specific club, including their assignee (INC-27).
    /// Ordered by creation time, oldest first.
    /// </summary>
    Task<IReadOnlyList<ClubTask>> GetTasksForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Adds a new task to a club's Kanban board (INC-37).
    /// Returns the saved task with its assignee loaded, so the caller can show the assignee's name.
    /// </summary>
    Task<ClubTask> CreateTaskAsync(
        ClubTask task,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves a task by its ID within a club (INC-38).
    /// Returns <c>null</c> if the task does not exist or belongs to another club.
    /// </summary>
    Task<ClubTask?> GetTaskByIdAsync(
        Guid clubId,
        Guid taskId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Replaces the assignees of a task in a club (INC-38, INC-89): members not in the list are removed,
    /// new ones are added, the rest keep their place. Returns the updated task with its assignees loaded,
    /// or <c>null</c> if the task was not found in the club.
    /// </summary>
    Task<ClubTask?> UpdateTaskAssigneesAsync(
        Guid clubId,
        Guid taskId,
        IReadOnlyList<Guid> assigneeMemberIds,
        CancellationToken cancellationToken);

    /// <summary>
    /// Saves a task's title, description, due date and linked event (INC-75).
    /// Returns the updated task with its event and assignees loaded, or <c>null</c> if the task was not found in the club.
    /// </summary>
    Task<ClubTask?> UpdateTaskDetailsAsync(
        Guid clubId,
        Guid taskId,
        ClubTaskDetails details,
        CancellationToken cancellationToken);

    /// <summary>
    /// Moves a task in a club to another status column (INC-35/INC-36).
    /// Returns the updated task with its assignee loaded, or <c>null</c> if the task was not found in the club.
    /// </summary>
    Task<ClubTask?> UpdateTaskStatusAsync(
        Guid clubId,
        Guid taskId,
        ClubTaskStatus status,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves the comments of a task in a club, with their author, oldest first (INC-39).
    /// Returns <c>null</c> if the task does not exist or belongs to another club.
    /// </summary>
    Task<IReadOnlyList<TaskComment>?> GetTaskCommentsAsync(
        Guid clubId,
        Guid taskId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Saves a new comment on a task (INC-40) and returns it with its author loaded.
    /// The caller checks club membership and that the task belongs to the club.
    /// </summary>
    Task<TaskComment> AddTaskCommentAsync(
        TaskComment comment,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves the inventory of a club, ordered by name (INC-41), with each item's latest loan:
    /// the open loan of a borrowed item, or the last returned loan of an available one (INC-34).
    /// </summary>
    Task<IReadOnlyList<InventoryItem>> GetInventoryForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Adds new items to a club's inventory in one save (INC-32; several numbered items in INC-92) and returns them.
    /// </summary>
    Task<IReadOnlyList<InventoryItem>> AddInventoryItemsAsync(
        IReadOnlyList<InventoryItem> items,
        CancellationToken cancellationToken);

    /// <summary>
    /// Closes an open loan (INC-34). Returns <c>false</c> when the loan does not exist or is already returned; nothing changes then.
    /// </summary>
    Task<bool> ReturnLoanAsync(
        Guid loanId,
        Guid returnedByMemberId,
        DateTimeOffset returnedAtUtc,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves one inventory item of a club with its latest loan (open, or else the last returned one), borrower and returner (INC-43, INC-34).
    /// Returns <c>null</c> when the item does not exist in that club.
    /// </summary>
    Task<InventoryItem?> GetInventoryItemAsync(
        Guid clubId,
        Guid itemId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Saves a new open loan (INC-43). Returns <c>null</c> when the item already has an open loan,
    /// including when another loan was saved at the same moment; nothing is changed then.
    /// </summary>
    Task<ItemLoan?> BorrowItemAsync(
        ItemLoan loan,
        CancellationToken cancellationToken);

    /// <summary>
    /// Adds a new scheduled event to a club workspace.
    /// </summary>
    Task<ClubEvent> CreateEventAsync(
        ClubEvent clubEvent,
        CancellationToken cancellationToken);

    /// <summary>
    /// Retrieves a specific event by its ID within a club workspace.
    /// Returns <c>null</c> if the event does not exist or does not belong to the club.
    /// </summary>
    Task<ClubEvent?> GetEventByIdAsync(
        Guid clubId,
        Guid eventId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Updates an existing scheduled event in a club workspace.
    /// Returns the updated event, or <c>null</c> if the event was not found.
    /// </summary>
    Task<ClubEvent?> UpdateEventAsync(
        ClubEvent clubEvent,
        CancellationToken cancellationToken);

    /// <summary>
    /// Updates or toggles a member's RSVP status for a club event (INC-26).
    /// If <paramref name="isAttending"/> is true, registers the member as attending.
    /// If false, cancels their attendance.
    /// Returns the updated event with attendees, or null if the event/club was not found.
    /// </summary>
    Task<ClubEvent?> SetEventRsvpAsync(
        Guid clubId,
        Guid eventId,
        Guid memberId,
        bool isAttending,
        CancellationToken cancellationToken);
}
