using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="CreateClubTaskUseCase"/> (INC-37).</summary>
public class CreateClubTaskUseCaseTests
{
    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _adminId = Guid.NewGuid();

    private CreateClubTaskUseCase CreateUseCase() => new(_clubRepoMock.Object);

    private CreateClubTaskCommand ValidCommand(string title = "Book the sports hall") => new()
    {
        ClubId = _clubId,
        AdminMemberId = _adminId,
        Title = title,
        Description = "Reserve the main hall for Friday"
    };

    private void SetupClubAndAdmin(bool isAdmin = true)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Club { Id = _clubId, Name = "Robotics" });
        _clubRepoMock.Setup(r => r.IsClubAdminAsync(_clubId, _adminId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isAdmin);
        _clubRepoMock.Setup(r => r.CreateTaskAsync(It.IsAny<ClubTask>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((ClubTask t, CancellationToken _) => t);
    }

    [Fact]
    public async Task ExecuteAsync_NullCommand_ReturnsInvalidInput()
    {
        var outcome = await CreateUseCase().ExecuteAsync(null!);

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("Command cannot be null.", outcome.Violation);
    }

    [Fact]
    public async Task ExecuteAsync_EmptyClubId_ReturnsInvalidInput()
    {
        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand() with { ClubId = Guid.Empty });

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task ExecuteAsync_BlankTitle_ReturnsInvalidInput_AndDoesNotSave(string title)
    {
        SetupClubAndAdmin();

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand(title));

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("Task title is required.", outcome.Violation);
        _clubRepoMock.Verify(r => r.CreateTaskAsync(It.IsAny<ClubTask>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_TitleTooLong_ReturnsInvalidInput()
    {
        SetupClubAndAdmin();

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand(new string('a', 101)));

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("Task title cannot exceed 100 characters.", outcome.Violation);
    }

    [Fact]
    public async Task ExecuteAsync_DescriptionTooLong_ReturnsInvalidInput()
    {
        SetupClubAndAdmin();

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand() with { Description = new string('d', 1001) });

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("Task description cannot exceed 1000 characters.", outcome.Violation);
    }

    [Fact]
    public async Task ExecuteAsync_ClubNotFound_ReturnsNotFound()
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Club?)null);

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand());

        Assert.Equal(CreateClubTaskStatus.NotFound, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NotAnAdmin_ReturnsForbidden_AndDoesNotSave()
    {
        SetupClubAndAdmin(isAdmin: false);

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand());

        Assert.Equal(CreateClubTaskStatus.Forbidden, outcome.Status);
        _clubRepoMock.Verify(r => r.CreateTaskAsync(It.IsAny<ClubTask>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_AssigneeNotInClub_ReturnsInvalidInput_AndDoesNotSave()
    {
        SetupClubAndAdmin();
        var outsider = Guid.NewGuid();
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, outsider, It.IsAny<CancellationToken>()))
            .ReturnsAsync((ClubMemberDetail?)null);

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand() with { AssigneeMemberId = outsider });

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("The selected assignee is not a member of this club.", outcome.Violation);
        _clubRepoMock.Verify(r => r.CreateTaskAsync(It.IsAny<ClubTask>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_ValidCommand_SavesTrimmedTaskInToDo_WithoutAssignee()
    {
        SetupClubAndAdmin();

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand("  Book the sports hall  ") with { Description = "   " });

        Assert.Equal(CreateClubTaskStatus.Success, outcome.Status);
        Assert.NotNull(outcome.Task);
        Assert.Equal("Book the sports hall", outcome.Task!.Title);
        Assert.Null(outcome.Task.Description);
        Assert.Equal(ClubTaskStatus.ToDo, outcome.Task.Status);
        Assert.Empty(outcome.Task.Assignees);
        Assert.Equal(_clubId, outcome.Task.ClubId);
        Assert.Equal(_adminId, outcome.Task.CreatedByMemberId);
    }

    [Fact]
    public async Task ExecuteAsync_ValidAssignee_SavesTaskWithAssignee()
    {
        SetupClubAndAdmin();
        var memberId = Guid.NewGuid();
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClubMemberDetail(memberId, "Sara", "sara@example.com", "Club Member", DateTimeOffset.UtcNow));

        var outcome = await CreateUseCase().ExecuteAsync(ValidCommand() with { AssigneeMemberId = memberId });

        Assert.Equal(CreateClubTaskStatus.Success, outcome.Status);
        Assert.Equal(memberId, outcome.Task!.FirstAssigneeId());
        _clubRepoMock.Verify(r => r.CreateTaskAsync(It.Is<ClubTask>(t => t.Assignees.Single().MemberId == memberId), It.IsAny<CancellationToken>()), Times.Once);
    }
}
