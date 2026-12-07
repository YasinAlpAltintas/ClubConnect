using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for borrowing an available inventory item (INC-43) until an expected return date (INC-44).
/// Any member of the club can borrow. An item has at most one open loan: a second borrower, also one at
/// the same moment, gets a conflict (the database enforces this with a unique index on open loans).
/// </summary>
public class BorrowInventoryItemUseCase(IClubRepository clubRepository, TimeProvider? timeProvider = null)
{
    private readonly TimeProvider _time = timeProvider ?? TimeProvider.System;

    /// <summary>
    /// The earliest allowed return date. "Today" differs per time zone, so the check uses the earliest
    /// "today" on earth (UTC-12): a member anywhere can pick their own today, never a day in the past.
    /// </summary>
    public DateOnly EarliestReturnDate() =>
        DateOnly.FromDateTime(_time.GetUtcNow().AddHours(-12).UtcDateTime);

    /// <summary>
    /// The latest allowed return date for an item's longest loan (INC-92), counted from the latest "today"
    /// on earth (UTC+14), so a member anywhere can pick the full loan length.
    /// </summary>
    public DateOnly LatestReturnDate(int maxLoanDays) =>
        DateOnly.FromDateTime(_time.GetUtcNow().AddHours(14).UtcDateTime).AddDays(maxLoanDays);

    public async Task<BorrowInventoryItemOutcome> ExecuteAsync(
        BorrowInventoryItemCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
        {
            return BorrowInventoryItemOutcome.InvalidInput("Command cannot be null.");
        }

        if (command.ClubId == Guid.Empty || command.ItemId == Guid.Empty || command.BorrowerMemberId == Guid.Empty)
        {
            return BorrowInventoryItemOutcome.InvalidInput("Club, item and member IDs must be valid non-empty GUIDs.");
        }

        if (command.ExpectedReturnDate is not DateOnly returnDate)
        {
            return BorrowInventoryItemOutcome.InvalidInput("An expected return date is required.");
        }

        if (returnDate < EarliestReturnDate())
        {
            return BorrowInventoryItemOutcome.InvalidInput("The return date cannot be in the past.");
        }

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return BorrowInventoryItemOutcome.NotFound("Club not found.");
        }

        var member = await clubRepository.GetClubMemberAsync(command.ClubId, command.BorrowerMemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
        {
            return BorrowInventoryItemOutcome.Forbidden();
        }

        var item = await clubRepository.GetInventoryItemAsync(command.ClubId, command.ItemId, cancellationToken).ConfigureAwait(false);
        if (item is null)
        {
            return BorrowInventoryItemOutcome.NotFound("Item not found.");
        }

        if (!item.CanBeBorrowed)
        {
            return BorrowInventoryItemOutcome.InvalidInput("This item stays at the club and cannot be borrowed.");
        }

        if (item.Loans.Any(l => l.ReturnedAtUtc is null))
        {
            return BorrowInventoryItemOutcome.Conflict();
        }

        if (returnDate > LatestReturnDate(item.MaxLoanDays))
        {
            return BorrowInventoryItemOutcome.InvalidInput($"This item can be borrowed for at most {item.MaxLoanDays} days.");
        }

        var loan = new ItemLoan
        {
            ItemId = item.Id,
            BorrowerMemberId = command.BorrowerMemberId,
            BorrowedAtUtc = _time.GetUtcNow(),
            ExpectedReturnDate = returnDate
        };

        // Null means another member borrowed the item between the check above and this save.
        var saved = await clubRepository.BorrowItemAsync(loan, cancellationToken).ConfigureAwait(false);
        if (saved is null)
        {
            return BorrowInventoryItemOutcome.Conflict();
        }

        var borrowed = await clubRepository.GetInventoryItemAsync(command.ClubId, command.ItemId, cancellationToken).ConfigureAwait(false);
        return borrowed is null
            ? BorrowInventoryItemOutcome.Failure("The item could not be read after borrowing.")
            : BorrowInventoryItemOutcome.Success(borrowed);
    }
}
