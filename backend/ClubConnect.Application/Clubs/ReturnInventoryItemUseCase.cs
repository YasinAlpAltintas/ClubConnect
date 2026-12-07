using ClubConnect.Domain.Abstractions;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for returning a borrowed inventory item (INC-34).
/// The borrower can return it, and so can a Club Admin of the club on the borrower's behalf
/// (confirmed by the product owner on 7 December 2026). The loan keeps who returned it.
/// </summary>
public class ReturnInventoryItemUseCase(IClubRepository clubRepository, TimeProvider? timeProvider = null)
{
    private readonly TimeProvider _time = timeProvider ?? TimeProvider.System;

    public async Task<ReturnInventoryItemOutcome> ExecuteAsync(
        ReturnInventoryItemCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
        {
            return ReturnInventoryItemOutcome.InvalidInput("Command cannot be null.");
        }

        if (command.ClubId == Guid.Empty || command.ItemId == Guid.Empty || command.MemberId == Guid.Empty)
        {
            return ReturnInventoryItemOutcome.InvalidInput("Club, item and member IDs must be valid non-empty GUIDs.");
        }

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return ReturnInventoryItemOutcome.NotFound("Club not found.");
        }

        var member = await clubRepository.GetClubMemberAsync(command.ClubId, command.MemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
        {
            return ReturnInventoryItemOutcome.Forbidden("You do not have access to this club workspace.");
        }

        var item = await clubRepository.GetInventoryItemAsync(command.ClubId, command.ItemId, cancellationToken).ConfigureAwait(false);
        if (item is null)
        {
            return ReturnInventoryItemOutcome.NotFound("Item not found.");
        }

        var openLoan = item.Loans.FirstOrDefault(l => l.ReturnedAtUtc is null);
        if (openLoan is null)
        {
            return ReturnInventoryItemOutcome.Conflict();
        }

        if (openLoan.BorrowerMemberId != command.MemberId)
        {
            var isAdmin = await clubRepository.IsClubAdminAsync(command.ClubId, command.MemberId, cancellationToken).ConfigureAwait(false);
            if (!isAdmin)
            {
                return ReturnInventoryItemOutcome.Forbidden("Only the borrower or a Club Admin can return this item.");
            }
        }

        // False means someone else returned the item between the check above and this save.
        var returned = await clubRepository.ReturnLoanAsync(openLoan.Id, command.MemberId, _time.GetUtcNow(), cancellationToken).ConfigureAwait(false);
        if (!returned)
        {
            return ReturnInventoryItemOutcome.Conflict();
        }

        var updated = await clubRepository.GetInventoryItemAsync(command.ClubId, command.ItemId, cancellationToken).ConfigureAwait(false);
        return updated is null
            ? ReturnInventoryItemOutcome.Failure("The item could not be read after returning.")
            : ReturnInventoryItemOutcome.Success(updated);
    }
}
