using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-89: a task has 0 to 5 assignees.</summary>
public class MultipleAssigneesUseCaseTests
{
    private readonly Mock<IClubRepository> _clubs = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _adminId = Guid.NewGuid();
    private readonly Guid _taskId = Guid.NewGuid();
    private readonly List<Guid> _members = Enumerable.Range(0, 6).Select(_ => Guid.NewGuid()).ToList();
    private readonly ClubTask _task;

    public MultipleAssigneesUseCaseTests()
    {
        _task = new ClubTask { Id = _taskId, ClubId = _clubId, Title = "Task", Assignees = TaskTestExtensions.AssigneesOf(_members[0]) };
        _clubs.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>())).ReturnsAsync(new Club { Id = _clubId, Name = "Robotics" });
        _clubs.Setup(r => r.IsClubAdminAsync(_clubId, _adminId, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _clubs.Setup(r => r.GetTaskByIdAsync(_clubId, _taskId, It.IsAny<CancellationToken>())).ReturnsAsync(_task);
        foreach (var id in _members)
        {
            _clubs.Setup(r => r.GetClubMemberAsync(_clubId, id, It.IsAny<CancellationToken>()))
                .ReturnsAsync(new ClubMemberDetail(id, "Member", "m@example.com", "Club Member", DateTimeOffset.UtcNow));
        }
        _clubs.Setup(r => r.UpdateTaskAssigneesAsync(_clubId, _taskId, It.IsAny<IReadOnlyList<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, Guid _, IReadOnlyList<Guid> ids, CancellationToken _) => new ClubTask
            {
                Id = _taskId,
                ClubId = _clubId,
                Title = "Task",
                Assignees = ids.Select(id => new ClubTaskAssignee { MemberId = id }).ToList(),
            });
    }

    private Task<AssignClubTaskOutcome> AssignAsync(IReadOnlyList<Guid> ids) =>
        new AssignClubTaskUseCase(_clubs.Object).ExecuteAsync(new AssignClubTaskCommand
        {
            ClubId = _clubId,
            TaskId = _taskId,
            AdminMemberId = _adminId,
            AssigneeMemberIds = ids,
        });

    [Fact]
    public async Task UpToFiveMembers_AreSaved_AndOnlyTheNewOnesAreReportedForNotifications()
    {
        var outcome = await AssignAsync(_members.Take(5).ToList());

        Assert.Equal(AssignClubTaskStatus.Success, outcome.Status);
        Assert.Equal(5, outcome.Task!.Assignees.Count);
        Assert.Equal(_members.Skip(1).Take(4), outcome.NewlyAssignedMemberIds);
    }

    [Fact]
    public async Task ASixthAssignee_IsRefusedWithAClearMessage()
    {
        var outcome = await AssignAsync(_members);

        Assert.Equal(AssignClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("A task can have at most 5 assignees.", outcome.Violation);
        _clubs.Verify(r => r.UpdateTaskAssigneesAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<IReadOnlyList<Guid>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task DuplicatesCountOnce()
    {
        var outcome = await AssignAsync([_members[1], _members[1], _members[2]]);

        Assert.Equal(AssignClubTaskStatus.Success, outcome.Status);
        _clubs.Verify(r => r.UpdateTaskAssigneesAsync(_clubId, _taskId, It.Is<IReadOnlyList<Guid>>(l => l.SequenceEqual(new[] { _members[1], _members[2] })), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task AMemberOfAnotherClub_IsRefused()
    {
        var outcome = await AssignAsync([_members[0], Guid.NewGuid()]);

        Assert.Equal(AssignClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("The selected assignee is not a member of this club.", outcome.Violation);
    }

    [Fact]
    public async Task CreatingATask_WithSixAssignees_IsRefused()
    {
        var outcome = await new CreateClubTaskUseCase(_clubs.Object).ExecuteAsync(new CreateClubTaskCommand
        {
            ClubId = _clubId,
            AdminMemberId = _adminId,
            Title = "Book the hall",
            AssigneeMemberIds = _members,
        });

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("A task can have at most 5 assignees.", outcome.Violation);
    }
}

/// <summary>INC-89 through the API: assignee lists, the 5-member limit and leaving the club.</summary>
public class MultipleAssigneesEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public MultipleAssigneesEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private sealed record TestMember(Guid Id, string Token);

    private async Task<TestMember> RegisterAndLoginAsync(string name)
    {
        var email = $"multi-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password, displayName = name })).EnsureSuccessStatusCode();
        var login = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password });
        var body = await login.Content.ReadFromJsonAsync<JsonElement>();
        return new TestMember(Guid.Parse(body.GetProperty("memberId").GetString()!), body.GetProperty("token").GetString()!);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string token, object? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        if (body is not null) req.Content = JsonContent.Create(body);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    /// <summary>A club with an admin and six members.</summary>
    private async Task<(Guid ClubId, TestMember Admin, List<TestMember> Members)> ClubWithMembersAsync()
    {
        var admin = await RegisterAndLoginAsync("Admin");
        using var created = await SendAsync(HttpMethod.Post, "/api/clubs", admin.Token, new { name = $"Club {Guid.NewGuid():N}" });
        var club = await created.Content.ReadFromJsonAsync<JsonElement>();
        var members = new List<TestMember>();
        for (var i = 1; i <= 6; i++)
        {
            var member = await RegisterAndLoginAsync($"Member {i}");
            (await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code = club.GetProperty("inviteCode").GetString() })).EnsureSuccessStatusCode();
            members.Add(member);
        }
        return (Guid.Parse(club.GetProperty("id").GetString()!), admin, members);
    }

    private async Task<JsonElement> CreateTaskAsync(Guid clubId, string token, IEnumerable<Guid> assignees)
    {
        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", token, new { title = "Shared task", assigneeMemberIds = assignees });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return await res.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static List<string> AssigneeNames(JsonElement task) =>
        task.GetProperty("assignees").EnumerateArray().Select(a => a.GetProperty("displayName").GetString()!).ToList();

    [Fact]
    public async Task ATaskCanHaveFiveAssignees_InTheOrderGiven_ButNotSix()
    {
        var (clubId, admin, members) = await ClubWithMembersAsync();
        var task = await CreateTaskAsync(clubId, admin.Token, members.Take(5).Select(m => m.Id).Reverse());

        Assert.Equal(new[] { "Member 5", "Member 4", "Member 3", "Member 2", "Member 1" }, AssigneeNames(task));
        // The first assignee is still reported in the old single fields.
        Assert.Equal("Member 5", task.GetProperty("assigneeDisplayName").GetString());

        using var six = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{task.GetProperty("id").GetString()}/assignee",
            admin.Token, new { assigneeMemberIds = members.Select(m => m.Id) });
        var error = await six.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(HttpStatusCode.BadRequest, six.StatusCode);
        Assert.Equal("A task can have at most 5 assignees.", error.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task EveryAssignee_CanMoveTheTask_AndTheOldSingleFieldStillWorks()
    {
        var (clubId, admin, members) = await ClubWithMembersAsync();
        var task = await CreateTaskAsync(clubId, admin.Token, [members[0].Id, members[1].Id]);
        var taskId = task.GetProperty("id").GetString();

        using var moved = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}/status", members[1].Token, new { status = "in_progress" });
        Assert.Equal(HttpStatusCode.OK, moved.StatusCode);

        using var single = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}/assignee", admin.Token, new { assigneeMemberId = members[2].Id });
        var body = await single.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(new[] { "Member 3" }, AssigneeNames(body));
    }

    [Fact]
    public async Task AMemberWhoIsRemovedFromTheClub_IsRemovedFromItsTasks()
    {
        var (clubId, admin, members) = await ClubWithMembersAsync();
        var task = await CreateTaskAsync(clubId, admin.Token, [members[0].Id, members[1].Id]);

        (await SendAsync(HttpMethod.Delete, $"/api/clubs/{clubId}/members/{members[0].Id}", admin.Token)).EnsureSuccessStatusCode();

        using var list = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/tasks", admin.Token);
        var tasks = await list.Content.ReadFromJsonAsync<JsonElement>();
        var after = tasks.EnumerateArray().Single(t => t.GetProperty("id").GetString() == task.GetProperty("id").GetString());
        Assert.Equal(new[] { "Member 2" }, AssigneeNames(after));
    }
}
