using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using ClubConnect.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ClubConnect.Infrastructure.Repositories;

/// <summary>
/// Npgsql/EF Core implementation of <see cref="IMemberRepository"/>.
/// </summary>
public sealed class MemberRepository(ClubConnectDbContext context) : IMemberRepository
{
    public async Task<Member> AddAsync(Member member, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(member);
        await context.Members.AddAsync(member, cancellationToken).ConfigureAwait(false);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return member;
    }

    public Task<Member?> FindByEmailAsync(string email, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrEmpty(email);
        return context.Members
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Email == email, cancellationToken);
    }

    public Task<Member?> FindByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return context.Members
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
    }

    public async Task<Member?> UpdateDisplayNameAsync(Guid id, string displayName, CancellationToken cancellationToken = default)
    {
        var member = await context.Members.FirstOrDefaultAsync(m => m.Id == id, cancellationToken).ConfigureAwait(false);
        if (member is null) return null;
        member.DisplayName = displayName;
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return member;
    }

    public async Task<MemberPreferences?> UpdatePreferencesAsync(Guid id, Action<MemberPreferences> update, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(update);
        var member = await context.Members.FirstOrDefaultAsync(m => m.Id == id, cancellationToken).ConfigureAwait(false);
        if (member is null) return null;
        update(member.Preferences);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return member.Preferences;
    }
}
