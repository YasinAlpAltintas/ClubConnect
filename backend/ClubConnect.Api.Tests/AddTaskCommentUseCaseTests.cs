using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="AddTaskCommentUseCase"/> (INC-40).</summary>
public class AddTaskCommentUseCaseTests
{
    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _taskId = Guid.NewGuid();
    private readonly Guid _memberId = Guid.NewGuid();

    private AddTaskCommentUseCase CreateUseCase() => new(_clubRepoMock.Object);

    private AddTaskCommentCommand Command(string body) => new()
    {
        ClubId = _clubId,
        TaskId = _taskId,
        AuthorMemberId = _memberId,
        Body = body
    };

    private void Setup(bool clubExists = true, bool isMember = true, bool taskExists = true)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(clubExists ? new Club { Id = _clubId, Name = "Robotics" } : null);
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, _memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isMember ? new ClubMemberDetail(_memberId, "Tom", "tom@example.com", "Club Member", DateTimeOffset.UtcNow) : null);
        _clubRepoMock.Setup(r => r.GetTaskByIdAsync(_clubId, _taskId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(taskExists ? new ClubTask { Id = _taskId, ClubId = _clubId, Title = "Task" } : null);
        _clubRepoMock.Setup(r => r.AddTaskCommentAsync(It.IsAny<TaskComment>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((TaskComment c, CancellationToken _) => c);
    }

    private void VerifyNothingSaved() =>
        _clubRepoMock.Verify(r => r.AddTaskCommentAsync(It.IsAny<TaskComment>(), It.IsAny<CancellationToken>()), Times.Never);

    [Fact]
    public async Task ExecuteAsync_ClubMember_SavesTrimmedComment_WithTheAuthenticatedAuthorAndTask()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command("  Booked the hall for Friday.  "));

        Assert.Equal(AddTaskCommentStatus.Success, outcome.Status);
        Assert.Equal("Booked the hall for Friday.", outcome.Comment!.Body);
        _clubRepoMock.Verify(r => r.AddTaskCommentAsync(
            It.Is<TaskComment>(c => c.TaskId == _taskId && c.AuthorMemberId == _memberId && c.Body == "Booked the hall for Friday."),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("\n\t ")]
    public async Task ExecuteAsync_BlankComment_IsInvalid_AndNothingIsSaved(string body)
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(body));

        Assert.Equal(AddTaskCommentStatus.InvalidInput, outcome.Status);
        VerifyNothingSaved();
    }

    [Fact]
    public async Task ExecuteAsync_CommentOfMaxLength_IsSaved()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(new string('a', TaskComment.MaxBodyLength)));

        Assert.Equal(AddTaskCommentStatus.Success, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_TooLongComment_IsInvalid_AndNothingIsSaved()
    {
        Setup();

        var outcome = await CreateUseCase().ExecuteAsync(Command(new string('a', TaskComment.MaxBodyLength + 1)));

        Assert.Equal(AddTaskCommentStatus.InvalidInput, outcome.Status);
        VerifyNothingSaved();
    }

    [Fact]
    public async Task ExecuteAsync_NotAClubMember_IsForbidden_WithoutLookingUpTheTask()
    {
        Setup(isMember: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command("Hello"));

        Assert.Equal(AddTaskCommentStatus.Forbidden, outcome.Status);
        _clubRepoMock.Verify(r => r.GetTaskByIdAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
        VerifyNothingSaved();
    }

    [Fact]
    public async Task ExecuteAsync_TaskNotInClub_IsNotFound_AndNothingIsSaved()
    {
        Setup(taskExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command("Hello"));

        Assert.Equal(AddTaskCommentStatus.NotFound, outcome.Status);
        VerifyNothingSaved();
    }

    [Fact]
    public async Task ExecuteAsync_UnknownClub_IsNotFound()
    {
        Setup(clubExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Command("Hello"));

        Assert.Equal(AddTaskCommentStatus.NotFound, outcome.Status);
        VerifyNothingSaved();
    }

    [Fact]
    public async Task ExecuteAsync_EmptyIds_AreInvalid()
    {
        var outcome = await CreateUseCase().ExecuteAsync(new AddTaskCommentCommand { ClubId = _clubId, TaskId = _taskId, Body = "Hi" });

        Assert.Equal(AddTaskCommentStatus.InvalidInput, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NullCommand_IsInvalid()
    {
        var outcome = await CreateUseCase().ExecuteAsync(null!);

        Assert.Equal(AddTaskCommentStatus.InvalidInput, outcome.Status);
    }
}
