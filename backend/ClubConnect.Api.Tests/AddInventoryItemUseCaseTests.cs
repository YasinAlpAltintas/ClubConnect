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

    private IReadOnlyList<InventoryItem>? _saved;

    private void Setup(bool clubExists = true, bool isAdmin = true)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(clubExists ? new Club { Id = _clubId, Name = "Robotics" } : null);
        _clubRepoMock.Setup(r => r.IsClubAdminAsync(_clubId, _adminId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isAdmin);
        _clubRepoMock.Setup(r => r.AddInventoryItemsAsync(It.IsAny<IReadOnlyList<InventoryItem>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyList<InventoryItem> items, CancellationToken _) => _saved = items);
    }

    [Fact]
    public async Task ExecuteAsync_Admin_AddsTrimmedItemToTheClub()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command("  Beamer  ", "  Epson  "));

        Assert.Equal(AddInventoryItemStatus.Success, outcome.Status);
        Assert.Equal("Beamer", outcome.Items.Single().Name);
        Assert.Equal("Epson", outcome.Items.Single().Description);
        Assert.Equal(_clubId, outcome.Items.Single().ClubId);
        Assert.Empty(outcome.Items.Single().Loans);
    }

    [Fact]
    public async Task ExecuteAsync_BlankDescription_IsStoredAsNull()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(description: "   "));

        Assert.Null(outcome.Items.Single().Description);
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
        _clubRepoMock.Verify(r => r.AddInventoryItemsAsync(It.IsAny<IReadOnlyList<InventoryItem>>(), It.IsAny<CancellationToken>()), Times.Never);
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
        _clubRepoMock.Verify(r => r.AddInventoryItemsAsync(It.IsAny<IReadOnlyList<InventoryItem>>(), It.IsAny<CancellationToken>()), Times.Never);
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

    [Fact]
    public async Task ExecuteAsync_WithoutDetails_UsesTheDefaults_INC92()
    {
        Setup();

        var item = (await CreateUseCase().ExecuteAsync(Command())).Items.Single();

        Assert.Equal("other", item.Category);
        Assert.Null(item.Location);
        Assert.True(item.CanBeBorrowed);
        Assert.Equal(14, item.MaxLoanDays);
    }

    [Fact]
    public async Task ExecuteAsync_StoresCategoryPlaceAndLoanRules_INC92()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command() with
        {
            Category = "audio_video",
            Location = "  cupboard in lab 2 ",
            CanBeBorrowed = false,
            MaxLoanDays = 60
        });

        var item = outcome.Items.Single();
        Assert.Equal("audio_video", item.Category);
        Assert.Equal("cupboard in lab 2", item.Location);
        Assert.False(item.CanBeBorrowed);
        Assert.Equal(60, item.MaxLoanDays);
    }

    [Fact]
    public async Task ExecuteAsync_QuantityThree_AddsNumberedItemsInOneSave_INC92()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command("Walkie-talkie") with { Quantity = 3 });

        Assert.Equal(AddInventoryItemStatus.Success, outcome.Status);
        Assert.Equal(new[] { "Walkie-talkie 1", "Walkie-talkie 2", "Walkie-talkie 3" }, outcome.Items.Select(i => i.Name));
        Assert.Equal(3, outcome.Items.Select(i => i.Id).Distinct().Count());
        _clubRepoMock.Verify(r => r.AddInventoryItemsAsync(It.IsAny<IReadOnlyList<InventoryItem>>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData("weapons", null, 1)]
    [InlineData(null, 10, 1)]
    [InlineData(null, null, 0)]
    [InlineData(null, null, 21)]
    public async Task ExecuteAsync_InvalidCategoryLoanOrQuantity_IsRejected_WithoutSaving_INC92(string? category, int? maxLoanDays, int quantity)
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command() with { Category = category, MaxLoanDays = maxLoanDays, Quantity = quantity });

        Assert.Equal(AddInventoryItemStatus.InvalidInput, outcome.Status);
        _clubRepoMock.Verify(r => r.AddInventoryItemsAsync(It.IsAny<IReadOnlyList<InventoryItem>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_NumberedNameTooLong_IsRejected_INC92()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(new string('a', InventoryItem.MaxNameLength - 1)) with { Quantity = 2 });

        Assert.Equal(AddInventoryItemStatus.InvalidInput, outcome.Status);
    }
}
