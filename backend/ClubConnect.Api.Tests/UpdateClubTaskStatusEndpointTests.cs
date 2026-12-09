using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>PUT /api/clubs/{id}/tasks/{taskId}/status</c> (INC-35 change status with a dropdown).
/// </summary>
public class UpdateClubTaskStatusEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public UpdateClubTaskStatusEndpointTests(ApiTestFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record TestMember(Guid Id, string Token);

    private async Task<TestMember> RegisterAndLoginAsync(string prefix)
    {
        var email = $"{prefix}-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        var loginRes = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password });
        loginRes.EnsureSuccessStatusCode();
        var body = await loginRes.Content.ReadFromJsonAsync<JsonElement>();
        return new TestMember(Guid.Parse(body.GetProperty("memberId").GetString()!), body.GetProperty("token").GetString()!);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token, object? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        if (body is not null) req.Content = JsonContent.Create(body);
        if (token is not null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    private async Task<(Guid ClubId, string Code, Guid TaskId)> ClubWithTaskAsync(TestMember admin)
    {
        using var clubRes = await SendAsync(HttpMethod.Post, "/api/clubs", admin.Token, new { name = "Status Club" });
        var club = await clubRes.Content.ReadFromJsonAsync<JsonElement>();
        var clubId = Guid.Parse(club.GetProperty("id").GetString()!);
        using var taskRes = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", admin.Token, new { title = "Book the hall" });
        Assert.Equal(HttpStatusCode.Created, taskRes.StatusCode);
        var task = await taskRes.Content.ReadFromJsonAsync<JsonElement>();
        return (clubId, club.GetProperty("inviteCode").GetString()!, Guid.Parse(task.GetProperty("id").GetString()!));
    }

    private Task<HttpResponseMessage> SetStatusAsync(Guid clubId, Guid taskId, string? token, string status) =>
        SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}/status", token, new { status });

    private async Task<string> SavedStatusAsync(Guid clubId, Guid taskId, string token)
    {
        using var res = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/tasks", token);
        var tasks = await res.Content.ReadFromJsonAsync<JsonElement>();
        return tasks.EnumerateArray().Single(t => t.GetProperty("id").GetString() == taskId.ToString()).GetProperty("status").GetString()!;
    }

    [Fact]
    public async Task SetStatus_WithoutToken_Returns401()
    {
        using var res = await SetStatusAsync(Guid.NewGuid(), Guid.NewGuid(), null, "done");

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    private async Task JoinAsync(TestMember member, string code)
    {
        using var join = await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code });
        Assert.Equal(HttpStatusCode.OK, join.StatusCode);
    }

    private async Task AssignAsync(Guid clubId, Guid taskId, TestMember admin, TestMember assignee)
    {
        using var res = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}/assignee", admin.Token, new { assigneeMemberId = assignee.Id });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    [Fact]
    public async Task SetStatus_AsAssignee_MovesTaskThroughAllColumns_AndReopens()
    {
        var admin = await RegisterAndLoginAsync("status-admin");
        var member = await RegisterAndLoginAsync("status-member");
        var (clubId, code, taskId) = await ClubWithTaskAsync(admin);
        await JoinAsync(member, code);
        await AssignAsync(clubId, taskId, admin, member);

        foreach (var status in new[] { "in_progress", "done", "todo" })
        {
            using var res = await SetStatusAsync(clubId, taskId, member.Token, status);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var body = await res.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(status, body.GetProperty("status").GetString());
            Assert.Equal(status, await SavedStatusAsync(clubId, taskId, admin.Token));
        }
    }

    [Fact]
    public async Task SetStatus_UnknownValue_Returns400_AndKeepsStatus()
    {
        var admin = await RegisterAndLoginAsync("status-invalid");
        var (clubId, _, taskId) = await ClubWithTaskAsync(admin);

        using var res = await SetStatusAsync(clubId, taskId, admin.Token, "archived");

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Equal("todo", await SavedStatusAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task SetStatus_FromOtherClub_Returns403_WithoutDataOrChange()
    {
        var admin = await RegisterAndLoginAsync("status-tenant-a");
        var outsider = await RegisterAndLoginAsync("status-tenant-b");
        var (clubId, _, taskId) = await ClubWithTaskAsync(admin);

        using var res = await SetStatusAsync(clubId, taskId, outsider.Token, "done");

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.DoesNotContain("Book the hall", await res.Content.ReadAsStringAsync());
        Assert.Equal("todo", await SavedStatusAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task SetStatus_AsMemberOnSomeoneElsesTask_Returns403_AndKeepsStatus()
    {
        var admin = await RegisterAndLoginAsync("status-owner");
        var assignee = await RegisterAndLoginAsync("status-assignee");
        var other = await RegisterAndLoginAsync("status-other");
        var (clubId, code, taskId) = await ClubWithTaskAsync(admin);
        await JoinAsync(assignee, code);
        await JoinAsync(other, code);
        await AssignAsync(clubId, taskId, admin, assignee);

        using var res = await SetStatusAsync(clubId, taskId, other.Token, "in_progress");

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Equal("todo", await SavedStatusAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task SetStatus_AsMemberOnUnassignedTask_Returns403_ButAdminCanMoveIt()
    {
        var admin = await RegisterAndLoginAsync("status-unassigned-admin");
        var member = await RegisterAndLoginAsync("status-unassigned-member");
        var (clubId, code, taskId) = await ClubWithTaskAsync(admin);
        await JoinAsync(member, code);

        using (var res = await SetStatusAsync(clubId, taskId, member.Token, "done"))
        {
            Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        }
        Assert.Equal("todo", await SavedStatusAsync(clubId, taskId, admin.Token));

        using (var res = await SetStatusAsync(clubId, taskId, admin.Token, "done"))
        {
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        }
        Assert.Equal("done", await SavedStatusAsync(clubId, taskId, admin.Token));
    }
}
