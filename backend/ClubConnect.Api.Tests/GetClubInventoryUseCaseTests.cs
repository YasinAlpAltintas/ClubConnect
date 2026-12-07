using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="GetClubInventoryUseCase"/> (INC-41).</summary>
public class GetClubInventoryUseCaseTests
{
    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _memberId = Guid.NewGuid();

    private GetClubInventoryUseCase CreateUseCase() => new(_clubRepoMock.Object);

    private GetClubInventoryQuery Query() => new() { ClubId = _clubId, RequestingMemberId = _memberId };

    private void Setup(bool clubExists = true, bool isMember = true, IReadOnlyList<InventoryItem>? items = null)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(clubExists ? new Club { Id = _clubId, Name = "Robotics" } : null);
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, _memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isMember ? new ClubMemberDetail(_memberId, "Tom", "tom@example.com", "Club Member", DateTimeOffset.UtcNow) : null);
        _clubRepoMock.Setup(r => r.GetInventoryForClubAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(items ?? Array.Empty<InventoryItem>());
    }

    [Fact]
    public async Task ExecuteAsync_ClubMember_GetsTheClubInventory()
    {
        Setup(items: new List<InventoryItem> { new() { ClubId = _clubId, Name = "Beamer" }, new() { ClubId = _clubId, Name = "Keys" } });

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetClubInventoryStatus.Success, outcome.Status);
        Assert.Equal(new[] { "Beamer", "Keys" }, outcome.Items.Select(i => i.Name));
    }

    [Fact]
    public async Task ExecuteAsync_EmptyInventory_ReturnsEmptyList()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetClubInventoryStatus.Success, outcome.Status);
        Assert.Empty(outcome.Items);
    }

    [Fact]
    public async Task ExecuteAsync_NotAClubMember_IsForbidden_WithoutReadingTheInventory()
    {
        Setup(isMember: false);

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetClubInventoryStatus.Forbidden, outcome.Status);
        _clubRepoMock.Verify(r => r.GetInventoryForClubAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_UnknownClub_IsNotFound()
    {
        Setup(clubExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetClubInventoryStatus.NotFound, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_EmptyIds_AreInvalid()
    {
        var outcome = await CreateUseCase().ExecuteAsync(new GetClubInventoryQuery { ClubId = Guid.Empty, RequestingMemberId = _memberId });

        Assert.Equal(GetClubInventoryStatus.InvalidInput, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NullQuery_IsInvalid()
    {
        var outcome = await CreateUseCase().ExecuteAsync(null!);

        Assert.Equal(GetClubInventoryStatus.InvalidInput, outcome.Status);
    }
}
