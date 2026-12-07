using ClubConnect.Domain.Abstractions;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for the inventory list of a club workspace (INC-41).
/// Only members of the club can see its inventory.
/// </summary>
public class GetClubInventoryUseCase(IClubRepository clubRepository)
{
    public async Task<GetClubInventoryOutcome> ExecuteAsync(
        GetClubInventoryQuery query,
        CancellationToken cancellationToken = default)
    {
        if (query is null)
        {
            return GetClubInventoryOutcome.InvalidInput("Query cannot be null.");
        }

        if (query.ClubId == Guid.Empty || query.RequestingMemberId == Guid.Empty)
        {
            return GetClubInventoryOutcome.InvalidInput("Club and member IDs must be valid non-empty GUIDs.");
        }

        var club = await clubRepository.GetByIdAsync(query.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return GetClubInventoryOutcome.NotFound();
        }

        var member = await clubRepository.GetClubMemberAsync(query.ClubId, query.RequestingMemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
        {
            return GetClubInventoryOutcome.Forbidden();
        }

        var items = await clubRepository.GetInventoryForClubAsync(query.ClubId, cancellationToken).ConfigureAwait(false);
        return GetClubInventoryOutcome.Success(items);
    }
}
