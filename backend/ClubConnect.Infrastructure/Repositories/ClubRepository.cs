using Npgsql;
using System.Security.Cryptography;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using ClubConnect.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ClubConnect.Infrastructure.Repositories;

/// <summary>
/// EF Core implementation of <see cref="IClubRepository"/>.
/// Manages clubs, member role associations, and 6-digit invite codes within transactional boundaries.
/// </summary>
public sealed class ClubRepository(ClubConnectDbContext context) : IClubRepository
{
    private static string GenerateSixDigitCode()
    {
        var num = RandomNumberGenerator.GetInt32(0, 1_000_000);
        return num.ToString("D6");
    }

    private async Task<string> GenerateUniqueInviteCodeAsync(CancellationToken cancellationToken)
    {
        const int maxAttempts = 15;
        for (var i = 0; i < maxAttempts; i++)
        {
            var code = GenerateSixDigitCode();
            var exists = await context.ClubInvites
                .AnyAsync(ci => ci.Code == code && ci.IsActive, cancellationToken)
                .ConfigureAwait(false);

            if (!exists)
            {
                return code;
            }
        }

        throw new InvalidOperationException("Failed to generate a unique 6-digit invite code after multiple attempts.");
    }

    public async Task<Club> CreateClubWithAdminAsync(
        string name,
        string? description,
        Guid adminMemberId,
        CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (adminMemberId == Guid.Empty)
        {
            throw new ArgumentException("Admin member ID must be a valid non-empty GUID.", nameof(adminMemberId));
        }

        var club = new Club
        {
            Id = Guid.NewGuid(),
            Name = name.Trim(),
            Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
            CreatedAtUtc = DateTimeOffset.UtcNow
        };

        var membership = new Membership
        {
            Id = Guid.NewGuid(),
            ClubId = club.Id,
            MemberId = adminMemberId,
            Role = "Club Admin",
            JoinedAtUtc = DateTimeOffset.UtcNow
        };

        var inviteCode = await GenerateUniqueInviteCodeAsync(cancellationToken).ConfigureAwait(false);
        var invite = new ClubInvite
        {
            Id = Guid.NewGuid(),
            ClubId = club.Id,
            Code = inviteCode,
            CreatedAtUtc = DateTimeOffset.UtcNow,
            IsActive = true
        };

        club.Memberships.Add(membership);
        club.Invites.Add(invite);

        var supportsTransactions = context.Database.ProviderName != "Microsoft.EntityFrameworkCore.InMemory";

        if (supportsTransactions)
        {
            await using var transaction = await context.Database
                .BeginTransactionAsync(cancellationToken)
                .ConfigureAwait(false);

            try
            {
                await context.Clubs.AddAsync(club, cancellationToken).ConfigureAwait(false);
                await context.Memberships.AddAsync(membership, cancellationToken).ConfigureAwait(false);
                await context.ClubInvites.AddAsync(invite, cancellationToken).ConfigureAwait(false);
                await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

                await transaction.CommitAsync(cancellationToken).ConfigureAwait(false);
                return club;
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken).ConfigureAwait(false);
                throw;
            }
        }
        else
        {
            await context.Clubs.AddAsync(club, cancellationToken).ConfigureAwait(false);
            await context.Memberships.AddAsync(membership, cancellationToken).ConfigureAwait(false);
            await context.ClubInvites.AddAsync(invite, cancellationToken).ConfigureAwait(false);
            await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            return club;
        }
    }

    private static string? LogoVersionOf(DateTimeOffset? updatedAtUtc) =>
        updatedAtUtc?.ToUnixTimeMilliseconds().ToString(System.Globalization.CultureInfo.InvariantCulture);

    public Task<ClubLogo?> GetLogoAsync(Guid clubId, CancellationToken cancellationToken) =>
        context.ClubLogos.AsNoTracking().FirstOrDefaultAsync(l => l.ClubId == clubId, cancellationToken);

    public async Task<ClubLogo> SaveLogoAsync(Guid clubId, byte[] content, string contentType, CancellationToken cancellationToken)
    {
        var logo = await context.ClubLogos.FirstOrDefaultAsync(l => l.ClubId == clubId, cancellationToken).ConfigureAwait(false);
        if (logo is null)
        {
            logo = new ClubLogo { ClubId = clubId };
            context.ClubLogos.Add(logo);
        }

        logo.Content = content;
        logo.ContentType = contentType;
        logo.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return logo;
    }

    public async Task<bool> RemoveLogoAsync(Guid clubId, CancellationToken cancellationToken)
    {
        var logo = await context.ClubLogos.FirstOrDefaultAsync(l => l.ClubId == clubId, cancellationToken).ConfigureAwait(false);
        if (logo is null) return false;
        context.ClubLogos.Remove(logo);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return true;
    }

    public async Task<Club?> UpdateClubDetailsAsync(Guid clubId, ClubDetails details, CancellationToken cancellationToken)
    {
        var club = await context.Clubs.FirstOrDefaultAsync(c => c.Id == clubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return null;
        }

        club.Name = details.Name;
        club.Description = details.Description;
        club.Type = details.Type;
        club.Address = details.Address;
        club.Colour = details.Colour;
        club.ContactEmail = details.ContactEmail;
        club.Website = details.Website;
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return club;
    }

    public async Task<IReadOnlyList<ClubMembershipSummary>> GetClubsForMemberAsync(
        Guid memberId,
        CancellationToken cancellationToken)
    {
        var rawMemberships = await context.Memberships
            .AsNoTracking()
            .Where(m => m.MemberId == memberId)
            .OrderBy(m => m.JoinedAtUtc)
            .Select(m => new
            {
                m.ClubId,
                Name = m.Club!.Name,
                Description = m.Club.Description,
                m.Club.Type,
                m.Club.Address,
                m.Club.Colour,
                m.Club.ContactEmail,
                m.Club.Website,
                // INC-73: when the logo last changed, so the app knows there is one and reloads a new one.
                LogoUpdatedAtUtc = context.ClubLogos.Where(l => l.ClubId == m.ClubId).Select(l => (DateTimeOffset?)l.UpdatedAtUtc).FirstOrDefault(),
                Role = m.Role,
                InviteCode = m.Role == "Club Admin"
                    ? m.Club.Invites.Where(i => i.IsActive).Select(i => i.Code).FirstOrDefault()
                    : null
            })
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);

        return rawMemberships
            .Select(m => new ClubMembershipSummary(
                m.ClubId,
                m.Name,
                m.Description,
                m.Role,
                m.InviteCode,
                m.Type,
                m.Address,
                m.Colour,
                m.ContactEmail,
                m.Website,
                LogoVersionOf(m.LogoUpdatedAtUtc)))
            .ToList();
    }

    public async Task<ClubMembershipSummary?> GetClubForMemberAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken)
    {
        var membership = await context.Memberships
            .AsNoTracking()
            .Where(m => m.ClubId == clubId && m.MemberId == memberId)
            .Select(m => new
            {
                m.ClubId,
                Name = m.Club!.Name,
                Description = m.Club.Description,
                m.Club.Type,
                m.Club.Address,
                m.Club.Colour,
                m.Club.ContactEmail,
                m.Club.Website,
                // INC-73: when the logo last changed, so the app knows there is one and reloads a new one.
                LogoUpdatedAtUtc = context.ClubLogos.Where(l => l.ClubId == m.ClubId).Select(l => (DateTimeOffset?)l.UpdatedAtUtc).FirstOrDefault(),
                Role = m.Role,
                InviteCode = m.Role == "Club Admin"
                    ? m.Club.Invites.Where(i => i.IsActive).Select(i => i.Code).FirstOrDefault()
                    : null
            })
            .FirstOrDefaultAsync(cancellationToken)
            .ConfigureAwait(false);

        if (membership is null)
        {
            return null;
        }

        return new ClubMembershipSummary(
            membership.ClubId,
            membership.Name,
            membership.Description,
            membership.Role,
            membership.InviteCode,
            membership.Type,
            membership.Address,
            membership.Colour,
            membership.ContactEmail,
            membership.Website,
            LogoVersionOf(membership.LogoUpdatedAtUtc));
    }

    public Task<Club?> GetByIdAsync(Guid clubId, CancellationToken cancellationToken)
    {
        return context.Clubs
            .AsNoTracking()
            .Include(c => c.Memberships)
            .Include(c => c.Invites)
            .FirstOrDefaultAsync(c => c.Id == clubId, cancellationToken);
    }

    public Task<ClubInvite?> GetActiveInviteCodeAsync(string code, CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        var cleanCode = code.Trim();
        return context.ClubInvites
            .AsNoTracking()
            .Include(ci => ci.Club)
            .FirstOrDefaultAsync(ci => ci.Code == cleanCode && ci.IsActive, cancellationToken);
    }

    public Task<ClubInvite?> GetInviteCodeForClubAsync(Guid clubId, CancellationToken cancellationToken)
    {
        return context.ClubInvites
            .AsNoTracking()
            .FirstOrDefaultAsync(ci => ci.ClubId == clubId && ci.IsActive, cancellationToken);
    }

    public async Task<JoinClubResult> JoinClubByInviteCodeAsync(
        string code,
        Guid memberId,
        CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        if (memberId == Guid.Empty)
        {
            throw new ArgumentException("Member ID must be a valid non-empty GUID.", nameof(memberId));
        }

        var cleanCode = code.Trim();

        var invite = await context.ClubInvites
            .Include(i => i.Club)
            .FirstOrDefaultAsync(i => i.Code == cleanCode && i.IsActive, cancellationToken)
            .ConfigureAwait(false);

        if (invite is null)
        {
            return new JoinClubResult(JoinClubRepositoryStatus.NotFound, ErrorMessage: "Invalid or unknown invite code.");
        }

        if (invite.ExpiresAtUtc.HasValue && invite.ExpiresAtUtc.Value <= DateTimeOffset.UtcNow)
        {
            return new JoinClubResult(JoinClubRepositoryStatus.Expired, ErrorMessage: "The invite code has expired.");
        }

        // Check if member already belongs to the club
        var existingMembership = await context.Memberships
            .AsNoTracking()
            .AnyAsync(m => m.ClubId == invite.ClubId && m.MemberId == memberId, cancellationToken)
            .ConfigureAwait(false);

        if (existingMembership)
        {
            return new JoinClubResult(
                JoinClubRepositoryStatus.AlreadyMember,
                ClubId: invite.ClubId,
                Name: invite.Club?.Name,
                ErrorMessage: "You are already a member of this club.");
        }

        var membership = new Membership
        {
            Id = Guid.NewGuid(),
            ClubId = invite.ClubId,
            MemberId = memberId,
            Role = "Club Member",
            JoinedAtUtc = DateTimeOffset.UtcNow
        };

        var supportsTransactions = context.Database.ProviderName != "Microsoft.EntityFrameworkCore.InMemory";

        if (supportsTransactions)
        {
            await using var transaction = await context.Database
                .BeginTransactionAsync(cancellationToken)
                .ConfigureAwait(false);

            try
            {
                var alreadyJoined = await context.Memberships
                    .AnyAsync(m => m.ClubId == invite.ClubId && m.MemberId == memberId, cancellationToken)
                    .ConfigureAwait(false);

                if (alreadyJoined)
                {
                    await transaction.RollbackAsync(cancellationToken).ConfigureAwait(false);
                    return new JoinClubResult(
                        JoinClubRepositoryStatus.AlreadyMember,
                        ClubId: invite.ClubId,
                        Name: invite.Club?.Name,
                        ErrorMessage: "You are already a member of this club.");
                }

                await context.Memberships.AddAsync(membership, cancellationToken).ConfigureAwait(false);
                await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
                await transaction.CommitAsync(cancellationToken).ConfigureAwait(false);
            }
            catch (DbUpdateException)
            {
                await transaction.RollbackAsync(cancellationToken).ConfigureAwait(false);
                return new JoinClubResult(
                    JoinClubRepositoryStatus.AlreadyMember,
                    ClubId: invite.ClubId,
                    Name: invite.Club?.Name,
                    ErrorMessage: "You are already a member of this club.");
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken).ConfigureAwait(false);
                throw;
            }
        }
        else
        {
            try
            {
                await context.Memberships.AddAsync(membership, cancellationToken).ConfigureAwait(false);
                await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            }
            catch (DbUpdateException)
            {
                return new JoinClubResult(
                    JoinClubRepositoryStatus.AlreadyMember,
                    ClubId: invite.ClubId,
                    Name: invite.Club?.Name,
                    ErrorMessage: "You are already a member of this club.");
            }
        }

        return new JoinClubResult(
            JoinClubRepositoryStatus.Success,
            ClubId: invite.ClubId,
            Name: invite.Club?.Name,
            Description: invite.Club?.Description,
            Role: "Club Member",
            JoinedAtUtc: membership.JoinedAtUtc);
    }

    public async Task<IReadOnlyList<ClubMemberDetail>> GetMembersForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken)
    {
        var members = await context.Memberships
            .AsNoTracking()
            .Where(m => m.ClubId == clubId)
            .OrderBy(m => m.Member!.DisplayName != null && m.Member.DisplayName != "" ? m.Member.DisplayName : m.Member!.Email)
            .ThenBy(m => m.MemberId)
            .Select(m => new ClubMemberDetail(
                m.MemberId,
                m.Member!.DisplayName ?? string.Empty,
                m.Member.Email,
                m.Role,
                m.JoinedAtUtc))
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);

        return members;
    }

    public Task<bool> IsClubAdminAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken)
    {
        return context.Memberships
            .AsNoTracking()
            .AnyAsync(m => m.ClubId == clubId && m.MemberId == memberId && m.Role == "Club Admin", cancellationToken);
    }

    public async Task<bool> UpdateMemberRoleAsync(
        Guid clubId,
        Guid memberId,
        string newRole,
        CancellationToken cancellationToken)
    {
        var membership = await context.Memberships
            .FirstOrDefaultAsync(m => m.ClubId == clubId && m.MemberId == memberId, cancellationToken)
            .ConfigureAwait(false);

        if (membership is null)
        {
            return false;
        }

        membership.Role = newRole;
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return true;
    }

    public async Task<ClubMemberDetail?> GetClubMemberAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken)
    {
        var membership = await context.Memberships
            .AsNoTracking()
            .Where(m => m.ClubId == clubId && m.MemberId == memberId)
            .Select(m => new ClubMemberDetail(
                m.MemberId,
                m.Member!.DisplayName ?? string.Empty,
                m.Member.Email,
                m.Role,
                m.JoinedAtUtc))
            .FirstOrDefaultAsync(cancellationToken)
            .ConfigureAwait(false);

        return membership;
    }

    public async Task<bool> RemoveMemberAsync(
        Guid clubId,
        Guid memberId,
        CancellationToken cancellationToken)
    {
        var membership = await context.Memberships
            .FirstOrDefaultAsync(m => m.ClubId == clubId && m.MemberId == memberId, cancellationToken)
            .ConfigureAwait(false);

        if (membership is null)
        {
            return false;
        }

        context.Memberships.Remove(membership);

        // INC-89: someone who leaves the club is no longer assigned to its tasks.
        var assignments = await context.TaskAssignees
            .Where(a => a.MemberId == memberId && a.Task!.ClubId == clubId)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
        context.TaskAssignees.RemoveRange(assignments);

        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return true;
    }

    public Task<int> GetAdminCountForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken)
    {
        return context.Memberships
            .AsNoTracking()
            .CountAsync(m => m.ClubId == clubId && m.Role == "Club Admin", cancellationToken);
    }

    public async Task<IReadOnlyList<ClubEvent>> GetEventsForClubAsync(
        Guid clubId,
        DateTimeOffset? fromUtc,
        DateTimeOffset? toUtc,
        CancellationToken cancellationToken)
    {
        var query = context.Events
            .AsNoTracking()
            .Include(e => e.Attendees)
                .ThenInclude(a => a.Member)
            .Where(e => e.ClubId == clubId);

        if (fromUtc.HasValue)
        {
            query = query.Where(e => e.EndTimeUtc >= fromUtc.Value);
        }

        if (toUtc.HasValue)
        {
            query = query.Where(e => e.StartTimeUtc <= toUtc.Value);
        }

        return await query
            .OrderBy(e => e.StartTimeUtc)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<IReadOnlyList<ClubTask>> GetTasksForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken)
    {
        return await context.Tasks
            .AsNoTracking()
            .Include(t => t.Event)
            .Include(t => t.Assignees).ThenInclude(a => a.Member)
            .Where(t => t.ClubId == clubId)
            .OrderBy(t => t.CreatedAtUtc)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<ClubTask> CreateTaskAsync(
        ClubTask task,
        CancellationToken cancellationToken)
    {
        await context.Tasks.AddAsync(task, cancellationToken).ConfigureAwait(false);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        if (task.EventId is not null)
        {
            await context.Entry(task).Reference(t => t.Event).LoadAsync(cancellationToken).ConfigureAwait(false);
        }

        foreach (var assignee in task.Assignees)
        {
            await context.Entry(assignee).Reference(a => a.Member).LoadAsync(cancellationToken).ConfigureAwait(false);
        }

        return task;
    }

    public async Task<IReadOnlyList<TaskComment>?> GetTaskCommentsAsync(
        Guid clubId,
        Guid taskId,
        CancellationToken cancellationToken)
    {
        var taskExists = await context.Tasks
            .AsNoTracking()
            .AnyAsync(t => t.Id == taskId && t.ClubId == clubId, cancellationToken)
            .ConfigureAwait(false);
        if (!taskExists)
        {
            return null;
        }

        return await context.TaskComments
            .AsNoTracking()
            .Include(c => c.Author)
            .Where(c => c.TaskId == taskId)
            .OrderBy(c => c.CreatedAtUtc)
            .ThenBy(c => c.Id)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<TaskComment> AddTaskCommentAsync(
        TaskComment comment,
        CancellationToken cancellationToken)
    {
        await context.TaskComments.AddAsync(comment, cancellationToken).ConfigureAwait(false);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await context.Entry(comment).Reference(c => c.Author).LoadAsync(cancellationToken).ConfigureAwait(false);
        return comment;
    }

    public async Task<IReadOnlyList<InventoryItem>> GetInventoryForClubAsync(
        Guid clubId,
        CancellationToken cancellationToken)
    {
        // Only the latest loan is loaded. An item has at most one open loan and it is always the latest,
        // so the latest loan decides the status; for an available item it tells who returned it last (INC-34).
        return await context.InventoryItems
            .AsNoTracking()
            .Where(i => i.ClubId == clubId)
            .Include(i => i.Loans.OrderByDescending(l => l.BorrowedAtUtc).Take(1))
                .ThenInclude(l => l.Borrower)
            .Include(i => i.Loans.OrderByDescending(l => l.BorrowedAtUtc).Take(1))
                .ThenInclude(l => l.ReturnedBy)
            .OrderBy(i => i.Name)
            .ThenBy(i => i.CreatedAtUtc)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<IReadOnlyList<InventoryItem>> AddInventoryItemsAsync(
        IReadOnlyList<InventoryItem> items,
        CancellationToken cancellationToken)
    {
        // One save: either all numbered items are added, or none.
        await context.InventoryItems.AddRangeAsync(items, cancellationToken).ConfigureAwait(false);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return items;
    }

    public async Task<InventoryItem?> GetInventoryItemAsync(
        Guid clubId,
        Guid itemId,
        CancellationToken cancellationToken)
    {
        return await context.InventoryItems
            .AsNoTracking()
            .Where(i => i.ClubId == clubId && i.Id == itemId)
            .Include(i => i.Loans.OrderByDescending(l => l.BorrowedAtUtc).Take(1))
                .ThenInclude(l => l.Borrower)
            .Include(i => i.Loans.OrderByDescending(l => l.BorrowedAtUtc).Take(1))
                .ThenInclude(l => l.ReturnedBy)
            .FirstOrDefaultAsync(cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<ItemLoan?> BorrowItemAsync(
        ItemLoan loan,
        CancellationToken cancellationToken)
    {
        var alreadyBorrowed = await context.ItemLoans
            .AnyAsync(l => l.ItemId == loan.ItemId && l.ReturnedAtUtc == null, cancellationToken)
            .ConfigureAwait(false);
        if (alreadyBorrowed)
        {
            return null;
        }

        await context.ItemLoans.AddAsync(loan, cancellationToken).ConfigureAwait(false);
        try
        {
            await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another member borrowed the item at the same moment: the unique index on open loans refused this one.
            context.Entry(loan).State = EntityState.Detached;
            return null;
        }

        return loan;
    }

    public async Task<bool> ReturnLoanAsync(
        Guid loanId,
        Guid returnedByMemberId,
        DateTimeOffset returnedAtUtc,
        CancellationToken cancellationToken)
    {
        var loan = await context.ItemLoans
            .FirstOrDefaultAsync(l => l.Id == loanId && l.ReturnedAtUtc == null, cancellationToken)
            .ConfigureAwait(false);
        if (loan is null)
        {
            return false;
        }

        loan.ReturnedAtUtc = returnedAtUtc;
        loan.ReturnedByMemberId = returnedByMemberId;
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return true;
    }

    public async Task<ClubTask?> GetTaskByIdAsync(
        Guid clubId,
        Guid taskId,
        CancellationToken cancellationToken)
    {
        return await context.Tasks
            .AsNoTracking()
            .Include(t => t.Event)
            .Include(t => t.Assignees).ThenInclude(a => a.Member)
            .FirstOrDefaultAsync(t => t.Id == taskId && t.ClubId == clubId, cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<ClubTask?> UpdateTaskAssigneesAsync(
        Guid clubId,
        Guid taskId,
        IReadOnlyList<Guid> assigneeMemberIds,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(assigneeMemberIds);
        var task = await context.Tasks
            .Include(t => t.Assignees)
            .FirstOrDefaultAsync(t => t.Id == taskId && t.ClubId == clubId, cancellationToken)
            .ConfigureAwait(false);
        if (task is null)
        {
            return null;
        }

        var wanted = assigneeMemberIds.Distinct().ToList();
        foreach (var removed in task.Assignees.Where(a => !wanted.Contains(a.MemberId)).ToList())
        {
            task.Assignees.Remove(removed);
        }

        // Stagger the timestamps so newly added members keep the order they were given in.
        var now = DateTimeOffset.UtcNow;
        var position = 0;
        foreach (var memberId in wanted.Where(id => task.Assignees.All(a => a.MemberId != id)))
        {
            task.Assignees.Add(new ClubTaskAssignee { TaskId = task.Id, MemberId = memberId, AssignedAtUtc = now.AddTicks(position++) });
        }

        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        foreach (var assignee in task.Assignees)
        {
            await context.Entry(assignee).Reference(a => a.Member).LoadAsync(cancellationToken).ConfigureAwait(false);
        }

        if (task.EventId is not null)
        {
            await context.Entry(task).Reference(t => t.Event).LoadAsync(cancellationToken).ConfigureAwait(false);
        }

        return task;
    }

    public async Task<ClubTask?> UpdateTaskDetailsAsync(
        Guid clubId,
        Guid taskId,
        ClubTaskDetails details,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(details);
        var task = await context.Tasks
            .Include(t => t.Assignees).ThenInclude(a => a.Member)
            .FirstOrDefaultAsync(t => t.Id == taskId && t.ClubId == clubId, cancellationToken)
            .ConfigureAwait(false);
        if (task is null)
        {
            return null;
        }

        task.Title = details.Title;
        task.Description = details.Description;
        task.DueDate = details.DueDate;
        task.EventId = details.EventId;
        task.Event = null;
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        if (task.EventId is not null)
        {
            await context.Entry(task).Reference(t => t.Event).LoadAsync(cancellationToken).ConfigureAwait(false);
        }

        return task;
    }

    public async Task<ClubTask?> UpdateTaskStatusAsync(
        Guid clubId,
        Guid taskId,
        ClubTaskStatus status,
        CancellationToken cancellationToken)
    {
        var task = await context.Tasks
            .Include(t => t.Event)
            .Include(t => t.Assignees).ThenInclude(a => a.Member)
            .FirstOrDefaultAsync(t => t.Id == taskId && t.ClubId == clubId, cancellationToken)
            .ConfigureAwait(false);
        if (task is null)
        {
            return null;
        }

        task.Status = status;
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return task;
    }

    public async Task<ClubEvent> CreateEventAsync(
        ClubEvent clubEvent,
        CancellationToken cancellationToken)
    {
        await context.Events.AddAsync(clubEvent, cancellationToken).ConfigureAwait(false);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return clubEvent;
    }

    public async Task<ClubEvent?> GetEventByIdAsync(
        Guid clubId,
        Guid eventId,
        CancellationToken cancellationToken)
    {
        return await context.Events
            .Include(e => e.Attendees)
                .ThenInclude(a => a.Member)
            .FirstOrDefaultAsync(e => e.ClubId == clubId && e.Id == eventId, cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<ClubEvent?> UpdateEventAsync(
        ClubEvent clubEvent,
        CancellationToken cancellationToken)
    {
        var existing = await context.Events
            .FirstOrDefaultAsync(e => e.ClubId == clubEvent.ClubId && e.Id == clubEvent.Id, cancellationToken)
            .ConfigureAwait(false);

        if (existing is null)
        {
            return null;
        }

        existing.Title = clubEvent.Title;
        existing.Description = clubEvent.Description;
        existing.Location = clubEvent.Location;
        existing.Mode = clubEvent.Mode;
        existing.OnlineUrl = clubEvent.OnlineUrl;
        existing.StartTimeUtc = clubEvent.StartTimeUtc;
        existing.EndTimeUtc = clubEvent.EndTimeUtc;

        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return existing;
    }

    public async Task<ClubEvent?> SetEventRsvpAsync(
        Guid clubId,
        Guid eventId,
        Guid memberId,
        bool isAttending,
        CancellationToken cancellationToken)
    {
        var existingEvent = await context.Events
            .Include(e => e.Attendees)
                .ThenInclude(a => a.Member)
            .FirstOrDefaultAsync(e => e.ClubId == clubId && e.Id == eventId, cancellationToken)
            .ConfigureAwait(false);

        if (existingEvent is null)
        {
            return null;
        }

        var existingAttendee = existingEvent.Attendees.FirstOrDefault(a => a.MemberId == memberId);

        if (isAttending && existingAttendee is null)
        {
            var member = await context.Members
                .FirstOrDefaultAsync(m => m.Id == memberId, cancellationToken)
                .ConfigureAwait(false);

            var newAttendee = new ClubEventAttendee
            {
                EventId = eventId,
                MemberId = memberId,
                Member = member,
                RsvpAtUtc = DateTimeOffset.UtcNow
            };
            await context.EventAttendees.AddAsync(newAttendee, cancellationToken).ConfigureAwait(false);
            await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

            if (!existingEvent.Attendees.Any(a => a.MemberId == memberId))
            {
                existingEvent.Attendees.Add(newAttendee);
            }
        }
        else if (!isAttending && existingAttendee is not null)
        {
            context.EventAttendees.Remove(existingAttendee);
            await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            existingEvent.Attendees.Remove(existingAttendee);
        }

        return existingEvent;
    }
}
