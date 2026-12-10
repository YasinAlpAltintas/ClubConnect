using ClubConnect.Domain.Entities;

namespace ClubConnect.Domain.Abstractions;

/// <summary>
/// Persistence contract for <see cref="Member"/> records.
/// Kept in the Domain so the Application layer never depends on EF Core.
/// </summary>
public interface IMemberRepository
{
    /// <summary>Creates a new member.</summary>
    Task<Member> AddAsync(Member member, CancellationToken cancellationToken = default);

    /// <summary>Returns the member with the given canonical <paramref name="email"/>, or null.</summary>
    Task<Member?> FindByEmailAsync(string email, CancellationToken cancellationToken = default);

    /// <summary>Returns the member with the given <paramref name="id"/>, or null.</summary>
    Task<Member?> FindByIdAsync(Guid id, CancellationToken cancellationToken = default);

    /// <summary>Updates the display name of the member with the given <paramref name="id"/>.</summary>
    Task<Member?> UpdateDisplayNameAsync(Guid id, string displayName, CancellationToken cancellationToken = default);

    /// <summary>
    /// Applies <paramref name="update"/> to the preferences of the member with the given <paramref name="id"/>
    /// and saves them. Returns the saved preferences, or null when the member does not exist.
    /// </summary>
    /// <summary>Replaces the password hash of a member (INC-59). Returns the member, or null when not found.</summary>
    Task<Member?> UpdatePasswordHashAsync(Guid id, string passwordHash, CancellationToken cancellationToken = default);

    /// <summary>
    /// Replaces the (canonical) email of a member (INC-59). Returns the member, or null when not found.
    /// Throws <see cref="EmailAlreadyInUseException"/> when another member took the email in the meantime.
    /// </summary>
    Task<Member?> UpdateEmailAsync(Guid id, string email, CancellationToken cancellationToken = default);

    Task<MemberPreferences?> UpdatePreferencesAsync(Guid id, Action<MemberPreferences> update, CancellationToken cancellationToken = default);
}
