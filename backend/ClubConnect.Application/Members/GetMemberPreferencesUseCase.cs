using ClubConnect.Domain.Abstractions;

namespace ClubConnect.Application.Members;

/// <summary>Returns the preferences of the logged-in member (INC-58).</summary>
public class GetMemberPreferencesUseCase(IMemberRepository members)
{
    public async Task<MemberPreferencesOutcome> ExecuteAsync(Guid memberId, CancellationToken cancellationToken = default)
    {
        if (memberId == Guid.Empty)
            return MemberPreferencesOutcome.InvalidInput("Member ID must be a valid non-empty GUID.");

        var member = await members.FindByIdAsync(memberId, cancellationToken).ConfigureAwait(false);
        return member is null
            ? MemberPreferencesOutcome.NotFound()
            : MemberPreferencesOutcome.Success(MemberPreferencesDetail.From(member.Preferences));
    }
}
