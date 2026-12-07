using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="AddInventoryItemUseCase"/> (INC-32).</summary>
public class AddInventoryItemUseCaseTests
{
    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _adminId = Guid.NewGuid();

    private AddInventoryItemUseCase CreateUseCase() => new(_clubRepoMock.Object);

    private AddInventoryItemCommand Command(string name = "Beamer", string? description = null) =>
        new() { ClubId = _clubId, AdminMemberId = _adminId, Name = name, Description = description };

    private void Setup(bool clubExists = true, bool isAdmin = true)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(clubExists ? new Club { Id = _clubId, Name = "Robotics" } : null);
        _clubRepoMock.Setup(r => r.IsClubAdminAsync(_clubId, _adminId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isAdmin);
        _clubRepoMock.Setup(r => r.AddInventoryItemAsync(It.IsAny<InventoryItem>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((InventoryItem item, CancellationToken _) => item);
    }

    [Fact]
    public async Task ExecuteAsync_Admin_AddsTrimmedItemToTheClub()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command("  Beamer  ", "  Epson  "));

        Assert.Equal(AddInventoryItemStatus.Success, outcome.Status);
        Assert.Equal("Beamer", outcome.Item!.Name);
        Assert.Equal("Epson", outcome.Item.Description);
        Assert.Equal(_clubId, outcome.Item.ClubId);
        Assert.Empty(outcome.Item.Loans);
    }

    [Fact]
    public async Task ExecuteAsync_BlankDescription_IsStoredAsNull()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(description: "   "));

        Assert.Null(outcome.Item!.Description);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task ExecuteAsync_BlankName_IsRejected_WithoutSaving(string name)
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(name));

        Assert.Equal(AddInventoryItemStatus.InvalidInput, outcome.Status);
        Assert.Equal("Item name is required.", outcome.Violation);
        _clubRepoMock.Verify(r => r.AddInventoryItemAsync(It.IsAny<InventoryItem>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_TooLongNameOrDescription_IsRejected()
    {
        Setup();

        var longName = await CreateUseCase().ExecuteAsync(Command(new string('a', InventoryItem.MaxNameLength + 1)));
        var longDescription = await CreateUseCase().ExecuteAsync(Command(description: new string('a', InventoryItem.MaxDescriptionLength + 1)));

        Assert.Equal(AddInventoryItemStatus.InvalidInput, longName.Status);
        Assert.Equal(AddInventoryItemStatus.InvalidInput, longDescription.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NotAnAdmin_IsForbidden_WithoutSaving()
    {
        Setup(isAdmin: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command());

        Assert.Equal(AddInventoryItemStatus.Forbidden, outcome.Status);
        _clubRepoMock.Verify(r => r.AddInventoryItemAsync(It.IsAny<InventoryItem>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_UnknownClub_IsNotFound()
    {
        Setup(clubExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command());

        Assert.Equal(AddInventoryItemStatus.NotFound, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NullCommandOrEmptyIds_AreInvalid()
    {
        Assert.Equal(AddInventoryItemStatus.InvalidInput, (await CreateUseCase().ExecuteAsync(null!)).Status);
        Assert.Equal(AddInventoryItemStatus.InvalidInput,
            (await CreateUseCase().ExecuteAsync(new AddInventoryItemCommand { ClubId = Guid.Empty, AdminMemberId = _adminId, Name = "x" })).Status);
    }
}
