using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="AssignClubTaskUseCase"/> (INC-38).</summary>
public class AssignClubTaskUseCaseTests
{
    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _taskId = Guid.NewGuid();
    private readonly Guid _adminId = Guid.NewGuid();
    private readonly Guid _memberId = Guid.NewGuid();

    private AssignClubTaskUseCase CreateUseCase() => new(_clubRepoMock.Object);

    private AssignClubTaskCommand Command(Guid? assignee) => new()
    {
        ClubId = _clubId,
        TaskId = _taskId,
        AdminMemberId = _adminId,
        AssigneeMemberId = assignee
    };

    private void SetupHappyPath(bool isAdmin = true, bool taskExists = true, bool assigneeIsMember = true)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Club { Id = _clubId, Name = "Robotics" });
        _clubRepoMock.Setup(r => r.IsClubAdminAsync(_clubId, _adminId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isAdmin);
        _clubRepoMock.Setup(r => r.GetTaskByIdAsync(_clubId, _taskId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(taskExists ? new ClubTask { Id = _taskId, ClubId = _clubId, Title = "Task" } : null);
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, _memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(assigneeIsMember ? new ClubMemberDetail(_memberId, "Sara", "sara@example.com", "Club Member", DateTimeOffset.UtcNow) : null);
        _clubRepoMock.Setup(r => r.UpdateTaskAssigneesAsync(_clubId, _taskId, It.IsAny<IReadOnlyList<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, Guid _, IReadOnlyList<Guid> ids, CancellationToken _) => new ClubTask
            {
                Id = _taskId,
                ClubId = _clubId,
                Title = "Task",
                Assignees = ids.Select(id => new ClubTaskAssignee { MemberId = id }).ToList(),
            });
    }

    private void VerifyNoUpdate() =>
        _clubRepoMock.Verify(r => r.UpdateTaskAssigneesAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<IReadOnlyList<Guid>>(), It.IsAny<CancellationToken>()), Times.Never);

    [Fact]
    public async Task ExecuteAsync_NullCommand_ReturnsInvalidInput()
    {
        var outcome = await CreateUseCase().ExecuteAsync(null!);

        Assert.Equal(AssignClubTaskStatus.InvalidInput, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_AssignsMember()
    {
        SetupHappyPath();

        var outcome = await CreateUseCase().ExecuteAsync(Command(_memberId));

        Assert.Equal(AssignClubTaskStatus.Success, outcome.Status);
        Assert.Equal(_memberId, outcome.Task!.FirstAssigneeId());
    }

    [Fact]
    public async Task ExecuteAsync_NullAssignee_ClearsAssignment()
    {
        SetupHappyPath();

        var outcome = await CreateUseCase().ExecuteAsync(Command(null));

        Assert.Equal(AssignClubTaskStatus.Success, outcome.Status);
        Assert.Null(outcome.Task!.FirstAssigneeId());
        _clubRepoMock.Verify(r => r.UpdateTaskAssigneesAsync(_clubId, _taskId, It.Is<IReadOnlyList<Guid>>(l => l.Count == 0), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ExecuteAsync_NotAnAdmin_ReturnsForbidden_AndChangesNothing()
    {
        SetupHappyPath(isAdmin: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_memberId));

        Assert.Equal(AssignClubTaskStatus.Forbidden, outcome.Status);
        VerifyNoUpdate();
    }

    [Fact]
    public async Task ExecuteAsync_TaskNotInClub_ReturnsNotFound_AndChangesNothing()
    {
        SetupHappyPath(taskExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_memberId));

        Assert.Equal(AssignClubTaskStatus.NotFound, outcome.Status);
        Assert.Equal("Task not found.", outcome.Violation);
        VerifyNoUpdate();
    }

    [Fact]
    public async Task ExecuteAsync_AssigneeNotInClub_ReturnsInvalidInput_AndChangesNothing()
    {
        SetupHappyPath(assigneeIsMember: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_memberId));

        Assert.Equal(AssignClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("The selected assignee is not a member of this club.", outcome.Violation);
        VerifyNoUpdate();
    }

    [Fact]
    public async Task ExecuteAsync_ClubNotFound_ReturnsNotFound()
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Club?)null);

        var outcome = await CreateUseCase().ExecuteAsync(Command(_memberId));

        Assert.Equal(AssignClubTaskStatus.NotFound, outcome.Status);
        VerifyNoUpdate();
    }
}
