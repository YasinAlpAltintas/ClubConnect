using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using ClubConnect.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-75: a task can have a due date and be linked to one event of the same club.</summary>
public class TaskEventLinkUseCaseTests
{
    private readonly Mock<IClubRepository> _clubs = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _adminId = Guid.NewGuid();
    private readonly Guid _taskId = Guid.NewGuid();
    private readonly Guid _eventId = Guid.NewGuid();

    public TaskEventLinkUseCaseTests()
    {
        _clubs.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>())).ReturnsAsync(new Club { Id = _clubId, Name = "Robotics" });
        _clubs.Setup(r => r.IsClubAdminAsync(_clubId, _adminId, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _clubs.Setup(r => r.GetTaskByIdAsync(_clubId, _taskId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClubTask { Id = _taskId, ClubId = _clubId, Title = "Task" });
        _clubs.Setup(r => r.GetEventByIdAsync(_clubId, _eventId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ClubEvent { Id = _eventId, ClubId = _clubId, Title = "Demo Day" });
        _clubs.Setup(r => r.UpdateTaskDetailsAsync(_clubId, _taskId, It.IsAny<ClubTaskDetails>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, Guid _, ClubTaskDetails d, CancellationToken _) => new ClubTask
            {
                Id = _taskId, ClubId = _clubId, Title = d.Title, Description = d.Description, DueDate = d.DueDate, EventId = d.EventId,
            });
        _clubs.Setup(r => r.CreateTaskAsync(It.IsAny<ClubTask>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((ClubTask t, CancellationToken _) => t);
    }

    private UpdateClubTaskDetailsCommand Edit(Guid? eventId = null, DateOnly? due = null) => new()
    {
        ClubId = _clubId, TaskId = _taskId, AdminMemberId = _adminId, Title = "  Print posters  ", Description = " ", DueDate = due, EventId = eventId,
    };

    [Fact]
    public async Task Edit_SavesTrimmedFields_DueDate_AndEvent()
    {
        var due = new DateOnly(2026, 12, 20);
        var outcome = await new UpdateClubTaskDetailsUseCase(_clubs.Object).ExecuteAsync(Edit(_eventId, due));

        Assert.Equal(UpdateClubTaskDetailsStatus.Success, outcome.Status);
        _clubs.Verify(r => r.UpdateTaskDetailsAsync(_clubId, _taskId,
            new ClubTaskDetails("Print posters", null, due, _eventId), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Edit_AnEventOfAnotherClub_IsRefused()
    {
        var outcome = await new UpdateClubTaskDetailsUseCase(_clubs.Object).ExecuteAsync(Edit(Guid.NewGuid()));

        Assert.Equal(UpdateClubTaskDetailsStatus.InvalidInput, outcome.Status);
        Assert.Equal("The selected event does not belong to this club.", outcome.Violation);
        _clubs.Verify(r => r.UpdateTaskDetailsAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<ClubTaskDetails>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Edit_ByANonAdmin_IsForbidden()
    {
        var outcome = await new UpdateClubTaskDetailsUseCase(_clubs.Object).ExecuteAsync(Edit() with { AdminMemberId = Guid.NewGuid() });

        Assert.Equal(UpdateClubTaskDetailsStatus.Forbidden, outcome.Status);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Edit_WithoutATitle_IsRefused(string title)
    {
        var outcome = await new UpdateClubTaskDetailsUseCase(_clubs.Object).ExecuteAsync(Edit() with { Title = title });

        Assert.Equal(UpdateClubTaskDetailsStatus.InvalidInput, outcome.Status);
    }

    [Fact]
    public async Task Edit_AnUnknownTask_IsNotFound()
    {
        var outcome = await new UpdateClubTaskDetailsUseCase(_clubs.Object).ExecuteAsync(Edit() with { TaskId = Guid.NewGuid() });

        Assert.Equal(UpdateClubTaskDetailsStatus.NotFound, outcome.Status);
    }

    [Fact]
    public async Task Create_WithAnEventOfAnotherClub_IsRefused()
    {
        var outcome = await new CreateClubTaskUseCase(_clubs.Object).ExecuteAsync(new CreateClubTaskCommand
        {
            ClubId = _clubId, AdminMemberId = _adminId, Title = "Print posters", EventId = Guid.NewGuid(),
        });

        Assert.Equal(CreateClubTaskStatus.InvalidInput, outcome.Status);
        Assert.Equal("The selected event does not belong to this club.", outcome.Violation);
    }

    [Fact]
    public async Task Create_WithAnEventAndDueDate_SavesBoth()
    {
        var due = new DateOnly(2026, 12, 20);
        var outcome = await new CreateClubTaskUseCase(_clubs.Object).ExecuteAsync(new CreateClubTaskCommand
        {
            ClubId = _clubId, AdminMemberId = _adminId, Title = "Print posters", EventId = _eventId, DueDate = due,
        });

        Assert.Equal(CreateClubTaskStatus.Success, outcome.Status);
        Assert.Equal(_eventId, outcome.Task!.EventId);
        Assert.Equal(due, outcome.Task.DueDate);
    }
}

/// <summary>INC-75: deleting an event keeps its tasks and only removes the link.</summary>
public class TaskEventLinkModelTests
{
    private static ClubConnectDbContext NewContext() =>
        new(new DbContextOptionsBuilder<ClubConnectDbContext>().UseInMemoryDatabase("task-event-" + Guid.NewGuid().ToString("N")).Options);

    [Fact]
    public void TheTaskToEventKey_SetsNullOnDelete()
    {
        using var context = NewContext();
        var key = context.Model.FindEntityType(typeof(ClubTask))!.GetForeignKeys().Single(k => k.PrincipalEntityType.ClrType == typeof(ClubEvent));

        Assert.Equal(DeleteBehavior.SetNull, key.DeleteBehavior);
        Assert.False(key.IsRequired);
    }

    [Fact]
    public async Task DeletingAnEvent_KeepsTheTask_AndClearsTheLink()
    {
        using var context = NewContext();
        var member = new Member { Email = "a@example.com", PasswordHash = "x", DisplayName = "A" };
        var club = new Club { Name = "Robotics" };
        var clubEvent = new ClubEvent { ClubId = club.Id, Title = "Demo Day", CreatedByMemberId = member.Id };
        var task = new ClubTask { ClubId = club.Id, Title = "Print posters", EventId = clubEvent.Id, CreatedByMemberId = member.Id };
        context.AddRange(member, club, clubEvent, task);
        await context.SaveChangesAsync();

        context.Remove(clubEvent);
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        var kept = await context.Tasks.SingleAsync();
        Assert.Equal("Print posters", kept.Title);
        Assert.Null(kept.EventId);
    }
}

/// <summary>INC-75 through the API.</summary>
public class TaskEventLinkEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public TaskEventLinkEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private async Task<(Guid Id, string Token)> RegisterAndLoginAsync()
    {
        var email = $"task-event-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        var body = await (await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password })).Content.ReadFromJsonAsync<JsonElement>();
        return (Guid.Parse(body.GetProperty("memberId").GetString()!), body.GetProperty("token").GetString()!);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string token, object? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        if (body is not null) req.Content = JsonContent.Create(body);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    private async Task<(Guid Id, string InviteCode)> CreateClubAsync(string token)
    {
        using var res = await SendAsync(HttpMethod.Post, "/api/clubs", token, new { name = $"Club {Guid.NewGuid():N}" });
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return (Guid.Parse(body.GetProperty("id").GetString()!), body.GetProperty("inviteCode").GetString()!);
    }

    private async Task<Guid> CreateEventAsync(Guid clubId, string token, string title)
    {
        var start = DateTimeOffset.UtcNow.AddDays(10);
        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/events", token,
            new { title, startTimeUtc = start, endTimeUtc = start.AddHours(2) });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return Guid.Parse(body.GetProperty("id").GetString()!);
    }

    [Fact]
    public async Task ATask_IsCreatedWithAnEventAndDueDate_EditedAndUnlinked()
    {
        var admin = await RegisterAndLoginAsync();
        var (clubId, _) = await CreateClubAsync(admin.Token);
        var eventId = await CreateEventAsync(clubId, admin.Token, "Demo Day");

        using var created = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", admin.Token,
            new { title = "Print posters", eventId, dueDate = "2026-12-20" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var task = await created.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Demo Day", task.GetProperty("eventTitle").GetString());
        Assert.Equal("2026-12-20", task.GetProperty("dueDate").GetString());

        var taskId = task.GetProperty("id").GetString();
        using var edited = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}", admin.Token,
            new { title = "Print 50 posters", description = "A3", dueDate = "2026-12-18", eventId = (Guid?)null });
        Assert.Equal(HttpStatusCode.OK, edited.StatusCode);
        var after = await edited.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Print 50 posters", after.GetProperty("title").GetString());
        Assert.Equal("2026-12-18", after.GetProperty("dueDate").GetString());
        Assert.Equal(JsonValueKind.Null, after.GetProperty("eventId").ValueKind);
    }

    [Fact]
    public async Task AnEventOfAnotherClub_IsRefused_AndPlainMembersCannotEdit()
    {
        var admin = await RegisterAndLoginAsync();
        var member = await RegisterAndLoginAsync();
        var (clubId, code) = await CreateClubAsync(admin.Token);
        var (otherClubId, _) = await CreateClubAsync(admin.Token);
        var foreignEvent = await CreateEventAsync(otherClubId, admin.Token, "Other club party");
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code })).EnsureSuccessStatusCode();

        using var create = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", admin.Token, new { title = "Sneaky", eventId = foreignEvent });
        Assert.Equal(HttpStatusCode.BadRequest, create.StatusCode);

        using var ok = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", admin.Token, new { title = "Fine" });
        var taskId = (await ok.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();

        using var link = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}", admin.Token, new { title = "Fine", eventId = foreignEvent });
        Assert.Equal(HttpStatusCode.BadRequest, link.StatusCode);

        using var byMember = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}", member.Token, new { title = "Mine now" });
        Assert.Equal(HttpStatusCode.Forbidden, byMember.StatusCode);
    }
}
