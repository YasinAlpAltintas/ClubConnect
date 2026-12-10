using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="UpdateClubTaskStatusUseCase"/> (INC-35, permissions INC-103).</summary>
public class UpdateClubTaskStatusUseCaseTests
{
    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _taskId = Guid.NewGuid();
    private readonly Guid _memberId = Guid.NewGuid();

    private UpdateClubTaskStatusUseCase CreateUseCase() => new(_clubRepoMock.Object);

    private UpdateClubTaskStatusCommand Command(string status) => new()
    {
        ClubId = _clubId,
        TaskId = _taskId,
        MemberId = _memberId,
        Status = status
    };

    private enum Who { Assignee, Admin, OtherMember }

    private void Setup(
        ClubTaskStatus current = ClubTaskStatus.ToDo,
        bool isMember = true,
        bool taskExists = true,
        Who who = Who.Assignee,
        bool assigned = true)
    {
        var role = who == Who.Admin ? "Club Admin" : "Club Member";
        Guid? assigneeId = !assigned ? null : who == Who.Assignee ? _memberId : Guid.NewGuid();
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Club { Id = _clubId, Name = "Robotics" });
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, _memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isMember ? new ClubMemberDetail(_memberId, "Tom", "tom@example.com", role, DateTimeOffset.UtcNow) : null);
        _clubRepoMock.Setup(r => r.GetTaskByIdAsync(_clubId, _taskId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(taskExists ? new ClubTask { Id = _taskId, ClubId = _clubId, Title = "Task", Status = current, Assignees = TaskTestExtensions.AssigneesOf(assigneeId) } : null);
        _clubRepoMock.Setup(r => r.UpdateTaskStatusAsync(_clubId, _taskId, It.IsAny<ClubTaskStatus>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, Guid _, ClubTaskStatus s, CancellationToken _) => new ClubTask { Id = _taskId, ClubId = _clubId, Title = "Task", Status = s });
    }

    private void VerifyNoUpdate() =>
        _clubRepoMock.Verify(r => r.UpdateTaskStatusAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<ClubTaskStatus>(), It.IsAny<CancellationToken>()), Times.Never);

    [Theory]
    [InlineData(ClubTaskStatus.ToDo, "in_progress", ClubTaskStatus.InProgress)]
    [InlineData(ClubTaskStatus.InProgress, "done", ClubTaskStatus.Done)]
    [InlineData(ClubTaskStatus.Done, "in_progress", ClubTaskStatus.InProgress)]
    [InlineData(ClubTaskStatus.Done, "todo", ClubTaskStatus.ToDo)]
    public async Task ExecuteAsync_AnyTransition_IsSaved(ClubTaskStatus from, string to, ClubTaskStatus expected)
    {
        Setup(from);

        var outcome = await CreateUseCase().ExecuteAsync(Command(to));

        Assert.Equal(UpdateClubTaskStatusStatus.Success, outcome.Status);
        Assert.Equal(expected, outcome.Task!.Status);
        _clubRepoMock.Verify(r => r.UpdateTaskStatusAsync(_clubId, _taskId, expected, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ExecuteAsync_SameStatus_ChangesNothing()
    {
        Setup(ClubTaskStatus.InProgress);

        var outcome = await CreateUseCase().ExecuteAsync(Command("in_progress"));

        Assert.Equal(UpdateClubTaskStatusStatus.Success, outcome.Status);
        VerifyNoUpdate();
    }

    [Theory]
    [InlineData("")]
    [InlineData("blocked")]
    [InlineData("to do")]
    public async Task ExecuteAsync_UnknownStatus_ReturnsInvalidInput(string status)
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(status));

        Assert.Equal(UpdateClubTaskStatusStatus.InvalidInput, outcome.Status);
        VerifyNoUpdate();
    }

    [Fact]
    public async Task ExecuteAsync_NotAClubMember_ReturnsForbidden_AndChangesNothing()
    {
        Setup(isMember: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command("done"));

        Assert.Equal(UpdateClubTaskStatusStatus.Forbidden, outcome.Status);
        VerifyNoUpdate();
    }

    [Fact]
    public async Task ExecuteAsync_TaskNotInClub_ReturnsNotFound()
    {
        Setup(taskExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command("done"));

        Assert.Equal(UpdateClubTaskStatusStatus.NotFound, outcome.Status);
        VerifyNoUpdate();
    }

    [Fact]
    public async Task ExecuteAsync_AdminOnSomeoneElsesTask_IsSaved()
    {
        Setup(who: Who.Admin);

        var outcome = await CreateUseCase().ExecuteAsync(Command("in_progress"));

        Assert.Equal(UpdateClubTaskStatusStatus.Success, outcome.Status);
        _clubRepoMock.Verify(r => r.UpdateTaskStatusAsync(_clubId, _taskId, ClubTaskStatus.InProgress, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ExecuteAsync_AdminOnUnassignedTask_IsSaved()
    {
        Setup(who: Who.Admin, assigned: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command("done"));

        Assert.Equal(UpdateClubTaskStatusStatus.Success, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_MemberOnSomeoneElsesTask_ReturnsForbidden_AndChangesNothing()
    {
        Setup(who: Who.OtherMember);

        var outcome = await CreateUseCase().ExecuteAsync(Command("in_progress"));

        Assert.Equal(UpdateClubTaskStatusStatus.Forbidden, outcome.Status);
        VerifyNoUpdate();
    }

    [Fact]
    public async Task ExecuteAsync_MemberOnUnassignedTask_ReturnsForbidden_AndChangesNothing()
    {
        Setup(who: Who.OtherMember, assigned: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command("in_progress"));

        Assert.Equal(UpdateClubTaskStatusStatus.Forbidden, outcome.Status);
        VerifyNoUpdate();
    }
}
