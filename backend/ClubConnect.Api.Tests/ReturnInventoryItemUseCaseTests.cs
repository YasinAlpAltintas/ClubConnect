using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="ReturnInventoryItemUseCase"/> (INC-34).</summary>
public class ReturnInventoryItemUseCaseTests
{
    private sealed class FixedTime(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private static readonly DateTimeOffset Now = new(2026, 12, 7, 11, 0, 0, TimeSpan.Zero);

    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _itemId = Guid.NewGuid();
    private readonly Guid _borrowerId = Guid.NewGuid();
    private readonly Guid _otherMemberId = Guid.NewGuid();
    private readonly Guid _loanId = Guid.NewGuid();

    private ReturnInventoryItemUseCase CreateUseCase() => new(_clubRepoMock.Object, new FixedTime(Now));

    private ReturnInventoryItemCommand Command(Guid memberId) => new() { ClubId = _clubId, ItemId = _itemId, MemberId = memberId };

    private void Setup(bool borrowed = true, bool isAdmin = false, bool isMember = true, bool itemExists = true, bool returnSucceeds = true)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Club { Id = _clubId, Name = "Robotics" });
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, Guid id, CancellationToken _) =>
                isMember ? new ClubMemberDetail(id, "Tom", "tom@example.com", "Club Member", DateTimeOffset.UtcNow) : null);
        _clubRepoMock.Setup(r => r.IsClubAdminAsync(_clubId, _otherMemberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isAdmin);

        var item = new InventoryItem { Id = _itemId, ClubId = _clubId, Name = "Beamer" };
        if (borrowed)
        {
            item.Loans.Add(new ItemLoan { Id = _loanId, ItemId = _itemId, BorrowerMemberId = _borrowerId, ExpectedReturnDate = new DateOnly(2026, 12, 14) });
        }
        _clubRepoMock.Setup(r => r.GetInventoryItemAsync(_clubId, _itemId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(itemExists ? item : null);
        _clubRepoMock.Setup(r => r.ReturnLoanAsync(_loanId, It.IsAny<Guid>(), Now, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, Guid by, DateTimeOffset at, CancellationToken _) =>
            {
                if (!returnSucceeds) return false;
                var loan = item.Loans.Single();
                loan.ReturnedAtUtc = at;
                loan.ReturnedByMemberId = by;
                return true;
            });
    }

    [Fact]
    public async Task ExecuteAsync_Borrower_ReturnsTheItem()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(_borrowerId));

        Assert.Equal(ReturnInventoryItemStatus.Success, outcome.Status);
        var loan = Assert.Single(outcome.Item!.Loans);
        Assert.Equal(Now, loan.ReturnedAtUtc);
        Assert.Equal(_borrowerId, loan.ReturnedByMemberId);
        _clubRepoMock.Verify(r => r.IsClubAdminAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_ClubAdmin_ReturnsTheItemOnBehalfOfTheBorrower()
    {
        Setup(isAdmin: true);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_otherMemberId));

        Assert.Equal(ReturnInventoryItemStatus.Success, outcome.Status);
        Assert.Equal(_otherMemberId, outcome.Item!.Loans.Single().ReturnedByMemberId);
    }

    [Fact]
    public async Task ExecuteAsync_OtherPlainMember_IsForbidden_WithoutChanges()
    {
        Setup(isAdmin: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_otherMemberId));

        Assert.Equal(ReturnInventoryItemStatus.Forbidden, outcome.Status);
        Assert.Equal("Only the borrower or a Club Admin can return this item.", outcome.Violation);
        _clubRepoMock.Verify(r => r.ReturnLoanAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_ItemNotBorrowed_IsAConflict_WithoutChanges()
    {
        Setup(borrowed: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_borrowerId));

        Assert.Equal(ReturnInventoryItemStatus.Conflict, outcome.Status);
        _clubRepoMock.Verify(r => r.ReturnLoanAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_ReturnedBySomeoneElseAtTheSameMoment_IsAConflict()
    {
        Setup(returnSucceeds: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_borrowerId));

        Assert.Equal(ReturnInventoryItemStatus.Conflict, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NotAClubMember_IsForbidden_WithoutReadingTheItem()
    {
        Setup(isMember: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_borrowerId));

        Assert.Equal(ReturnInventoryItemStatus.Forbidden, outcome.Status);
        _clubRepoMock.Verify(r => r.GetInventoryItemAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_UnknownItem_IsNotFound()
    {
        Setup(itemExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_borrowerId));

        Assert.Equal(ReturnInventoryItemStatus.NotFound, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NullCommandOrEmptyIds_AreInvalid()
    {
        Assert.Equal(ReturnInventoryItemStatus.InvalidInput, (await CreateUseCase().ExecuteAsync(null!)).Status);
        Assert.Equal(ReturnInventoryItemStatus.InvalidInput, (await CreateUseCase().ExecuteAsync(Command(Guid.Empty))).Status);
    }
}
