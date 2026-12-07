using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="BorrowInventoryItemUseCase"/> (INC-43 borrow, INC-44 return date).</summary>
public class BorrowInventoryItemUseCaseTests
{
    private sealed class FixedTime(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    // 7 Dec 2026, 10:00 UTC. The earliest allowed return date is then 6 Dec (today in UTC-12).
    private static readonly DateTimeOffset Now = new(2026, 12, 7, 10, 0, 0, TimeSpan.Zero);

    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _itemId = Guid.NewGuid();
    private readonly Guid _memberId = Guid.NewGuid();

    private BorrowInventoryItemUseCase CreateUseCase() => new(_clubRepoMock.Object, new FixedTime(Now));

    private BorrowInventoryItemCommand Command(DateOnly? returnDate) =>
        new() { ClubId = _clubId, ItemId = _itemId, BorrowerMemberId = _memberId, ExpectedReturnDate = returnDate };

    private void Setup(bool clubExists = true, bool isMember = true, bool itemExists = true, bool alreadyBorrowed = false, bool saveConflicts = false, bool canBeBorrowed = true, int maxLoanDays = 14)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(clubExists ? new Club { Id = _clubId, Name = "Robotics" } : null);
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, _memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isMember ? new ClubMemberDetail(_memberId, "Tom", "tom@example.com", "Club Member", DateTimeOffset.UtcNow) : null);

        var item = new InventoryItem { Id = _itemId, ClubId = _clubId, Name = "Beamer", CanBeBorrowed = canBeBorrowed, MaxLoanDays = maxLoanDays };
        if (alreadyBorrowed)
        {
            item.Loans.Add(new ItemLoan { ItemId = _itemId, BorrowerMemberId = Guid.NewGuid(), ExpectedReturnDate = new DateOnly(2026, 12, 10) });
        }
        _clubRepoMock.Setup(r => r.GetInventoryItemAsync(_clubId, _itemId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(itemExists ? item : null);
        _clubRepoMock.Setup(r => r.BorrowItemAsync(It.IsAny<ItemLoan>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((ItemLoan loan, CancellationToken _) =>
            {
                if (saveConflicts) return null;
                item.Loans.Add(loan);
                return loan;
            });
    }

    [Fact]
    public async Task ExecuteAsync_Member_BorrowsAvailableItem_UnderTheirName_WithTheReturnDate()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 14)));

        Assert.Equal(BorrowInventoryItemStatus.Success, outcome.Status);
        var loan = Assert.Single(outcome.Item!.Loans);
        Assert.Equal(_memberId, loan.BorrowerMemberId);
        Assert.Equal(new DateOnly(2026, 12, 14), loan.ExpectedReturnDate);
        Assert.Equal(Now, loan.BorrowedAtUtc);
        Assert.Null(loan.ReturnedAtUtc);
    }

    [Fact]
    public async Task ExecuteAsync_ReturnDateToday_IsAllowed()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 7)));

        Assert.Equal(BorrowInventoryItemStatus.Success, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_ReturnDateInThePast_IsRejected_WithoutSaving()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 5)));

        Assert.Equal(BorrowInventoryItemStatus.InvalidInput, outcome.Status);
        Assert.Equal("The return date cannot be in the past.", outcome.Violation);
        _clubRepoMock.Verify(r => r.BorrowItemAsync(It.IsAny<ItemLoan>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_MissingReturnDate_IsRejected()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(null));

        Assert.Equal(BorrowInventoryItemStatus.InvalidInput, outcome.Status);
        Assert.Equal("An expected return date is required.", outcome.Violation);
    }

    [Fact]
    public async Task ExecuteAsync_AlreadyBorrowedItem_IsAConflict_WithoutSaving()
    {
        Setup(alreadyBorrowed: true);

        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 14)));

        Assert.Equal(BorrowInventoryItemStatus.Conflict, outcome.Status);
        _clubRepoMock.Verify(r => r.BorrowItemAsync(It.IsAny<ItemLoan>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_SomeoneBorrowsAtTheSameMoment_IsAConflict()
    {
        Setup(saveConflicts: true);

        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 14)));

        Assert.Equal(BorrowInventoryItemStatus.Conflict, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NotAClubMember_IsForbidden_WithoutReadingTheItem()
    {
        Setup(isMember: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 14)));

        Assert.Equal(BorrowInventoryItemStatus.Forbidden, outcome.Status);
        _clubRepoMock.Verify(r => r.GetInventoryItemAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_UnknownClubOrItem_IsNotFound()
    {
        Setup(clubExists: false);
        Assert.Equal(BorrowInventoryItemStatus.NotFound, (await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 14)))).Status);

        Setup(itemExists: false);
        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 14)));
        Assert.Equal(BorrowInventoryItemStatus.NotFound, outcome.Status);
        Assert.Equal("Item not found.", outcome.Violation);
    }

    [Fact]
    public async Task ExecuteAsync_NullCommandOrEmptyIds_AreInvalid()
    {
        Assert.Equal(BorrowInventoryItemStatus.InvalidInput, (await CreateUseCase().ExecuteAsync(null!)).Status);
        Assert.Equal(BorrowInventoryItemStatus.InvalidInput,
            (await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 14)) with { ItemId = Guid.Empty })).Status);
    }

    [Fact]
    public void EarliestReturnDate_IsTodayInTheEarliestTimeZone()
    {
        Assert.Equal(new DateOnly(2026, 12, 6), CreateUseCase().EarliestReturnDate());
    }

    [Fact]
    public async Task ExecuteAsync_ItemThatStaysAtTheClub_IsRefused_INC92()
    {
        Setup(canBeBorrowed: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 10)));

        Assert.Equal(BorrowInventoryItemStatus.InvalidInput, outcome.Status);
        Assert.Equal("This item stays at the club and cannot be borrowed.", outcome.Violation);
        _clubRepoMock.Verify(r => r.BorrowItemAsync(It.IsAny<ItemLoan>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_ReturnDateUpToTheLongestLoan_IsAllowed_ButLaterIsRefused_INC92()
    {
        // Now is 7 Dec 10:00 UTC, so the latest "today" (UTC+14) is 8 Dec; a 7-day item may go until 15 Dec.
        Setup(maxLoanDays: 7);
        Assert.Equal(BorrowInventoryItemStatus.Success, (await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 15)))).Status);

        Setup(maxLoanDays: 7);
        var tooLate = await CreateUseCase().ExecuteAsync(Command(new DateOnly(2026, 12, 16)));
        Assert.Equal(BorrowInventoryItemStatus.InvalidInput, tooLate.Status);
        Assert.Equal("This item can be borrowed for at most 7 days.", tooLate.Violation);
    }
}
