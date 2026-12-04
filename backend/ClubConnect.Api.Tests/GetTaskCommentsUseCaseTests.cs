using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>Unit tests for <see cref="GetTaskCommentsUseCase"/> (INC-39).</summary>
public class GetTaskCommentsUseCaseTests
{
    private readonly Mock<IClubRepository> _clubRepoMock = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _taskId = Guid.NewGuid();
    private readonly Guid _memberId = Guid.NewGuid();

    private GetTaskCommentsUseCase CreateUseCase() => new(_clubRepoMock.Object);

    private GetTaskCommentsQuery Query() => new() { ClubId = _clubId, TaskId = _taskId, RequestingMemberId = _memberId };

    private void Setup(bool clubExists = true, bool isMember = true, IReadOnlyList<TaskComment>? comments = null)
    {
        _clubRepoMock.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(clubExists ? new Club { Id = _clubId, Name = "Robotics" } : null);
        _clubRepoMock.Setup(r => r.GetClubMemberAsync(_clubId, _memberId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(isMember ? new ClubMemberDetail(_memberId, "Tom", "tom@example.com", "Club Member", DateTimeOffset.UtcNow) : null);
        _clubRepoMock.Setup(r => r.GetTaskCommentsAsync(_clubId, _taskId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(comments);
    }

    [Fact]
    public async Task ExecuteAsync_ClubMember_GetsTheCommentsFromTheRepository()
    {
        var comments = new List<TaskComment>
        {
            new() { TaskId = _taskId, AuthorMemberId = _memberId, Body = "First" },
            new() { TaskId = _taskId, AuthorMemberId = _memberId, Body = "Second" },
        };
        Setup(comments: comments);

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetTaskCommentsStatus.Success, outcome.Status);
        Assert.Equal(new[] { "First", "Second" }, outcome.Comments.Select(c => c.Body));
    }

    [Fact]
    public async Task ExecuteAsync_TaskWithoutComments_ReturnsAnEmptyList()
    {
        Setup(comments: Array.Empty<TaskComment>());

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetTaskCommentsStatus.Success, outcome.Status);
        Assert.Empty(outcome.Comments);
    }

    [Fact]
    public async Task ExecuteAsync_NotAClubMember_IsForbidden_WithoutLookingUpTheTask()
    {
        Setup(isMember: false, comments: new List<TaskComment> { new() { Body = "Secret" } });

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetTaskCommentsStatus.Forbidden, outcome.Status);
        Assert.Empty(outcome.Comments);
        _clubRepoMock.Verify(r => r.GetTaskCommentsAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ExecuteAsync_UnknownClub_IsNotFound()
    {
        Setup(clubExists: false);

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetTaskCommentsStatus.NotFound, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_TaskNotInClub_IsNotFound()
    {
        Setup(comments: null);

        var outcome = await CreateUseCase().ExecuteAsync(Query());

        Assert.Equal(GetTaskCommentsStatus.NotFound, outcome.Status);
        Assert.Equal("Task not found.", outcome.Violation);
    }

    [Fact]
    public async Task ExecuteAsync_EmptyIds_AreInvalid()
    {
        var outcome = await CreateUseCase().ExecuteAsync(new GetTaskCommentsQuery { ClubId = _clubId, TaskId = Guid.Empty, RequestingMemberId = _memberId });

        Assert.Equal(GetTaskCommentsStatus.InvalidInput, outcome.Status);
    }

    [Fact]
    public async Task ExecuteAsync_NullQuery_IsInvalid()
    {
        var outcome = await CreateUseCase().ExecuteAsync(null!);

        Assert.Equal(GetTaskCommentsStatus.InvalidInput, outcome.Status);
    }
}
