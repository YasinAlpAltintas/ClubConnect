using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>PUT /api/clubs/{id}/tasks/{taskId}/assignee</c> (INC-38 assign an existing task).
/// </summary>
public class AssignClubTaskEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public AssignClubTaskEndpointTests(ApiTestFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record TestMember(Guid Id, string Email, string Token);

    private async Task<TestMember> RegisterAndLoginAsync(string prefix)
    {
        var email = $"{prefix}-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        var loginRes = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password });
        loginRes.EnsureSuccessStatusCode();
        var body = await loginRes.Content.ReadFromJsonAsync<JsonElement>();
        return new TestMember(Guid.Parse(body.GetProperty("memberId").GetString()!), email, body.GetProperty("token").GetString()!);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token, object? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        if (body is not null) req.Content = JsonContent.Create(body);
        if (token is not null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    private async Task<(Guid ClubId, string InviteCode)> CreateClubAsync(string token, string name)
    {
        using var res = await SendAsync(HttpMethod.Post, "/api/clubs", token, new { name });
        res.EnsureSuccessStatusCode();
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return (Guid.Parse(body.GetProperty("id").GetString()!), body.GetProperty("inviteCode").GetString()!);
    }

    private async Task JoinAsync(string token, string code)
    {
        using var res = await SendAsync(HttpMethod.Post, "/api/clubs/join", token, new { code });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    private async Task<Guid> CreateTaskAsync(Guid clubId, string token, Guid? assignee = null)
    {
        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", token, new { title = "Book the hall", assigneeMemberId = assignee });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return Guid.Parse(body.GetProperty("id").GetString()!);
    }

    private Task<HttpResponseMessage> AssignAsync(Guid clubId, Guid taskId, string? token, Guid? assignee) =>
        SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/tasks/{taskId}/assignee", token, new { assigneeMemberId = assignee });

    private async Task<string?> CurrentAssigneeAsync(Guid clubId, Guid taskId, string token)
    {
        using var res = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/tasks", token);
        var tasks = await res.Content.ReadFromJsonAsync<JsonElement>();
        var task = tasks.EnumerateArray().Single(t => t.GetProperty("id").GetString() == taskId.ToString());
        var a = task.GetProperty("assigneeMemberId");
        return a.ValueKind == JsonValueKind.Null ? null : a.GetString();
    }

    [Fact]
    public async Task Assign_WithoutToken_Returns401()
    {
        using var res = await AssignAsync(Guid.NewGuid(), Guid.NewGuid(), null, null);

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Assign_Reassign_AndClear_PersistAcrossReads()
    {
        var admin = await RegisterAndLoginAsync("assign-admin");
        var a1 = await RegisterAndLoginAsync("assign-a1");
        var a2 = await RegisterAndLoginAsync("assign-a2");
        var (clubId, code) = await CreateClubAsync(admin.Token, "Assign Club");
        await JoinAsync(a1.Token, code);
        await JoinAsync(a2.Token, code);
        var taskId = await CreateTaskAsync(clubId, admin.Token);

        using (var res = await AssignAsync(clubId, taskId, admin.Token, a1.Id))
        {
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var body = await res.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(a1.Email, body.GetProperty("assigneeDisplayName").GetString());
        }
        Assert.Equal(a1.Id.ToString(), await CurrentAssigneeAsync(clubId, taskId, admin.Token));

        using (var res = await AssignAsync(clubId, taskId, admin.Token, a2.Id))
        {
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        }
        Assert.Equal(a2.Id.ToString(), await CurrentAssigneeAsync(clubId, taskId, admin.Token));

        using (var res = await AssignAsync(clubId, taskId, admin.Token, null))
        {
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var body = await res.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(JsonValueKind.Null, body.GetProperty("assigneeDisplayName").ValueKind);
        }
        Assert.Null(await CurrentAssigneeAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task Assign_MemberOfOtherClub_Returns400_AndKeepsPreviousAssignee()
    {
        var admin = await RegisterAndLoginAsync("assign-cross-admin");
        var a1 = await RegisterAndLoginAsync("assign-cross-a1");
        var outsider = await RegisterAndLoginAsync("assign-cross-outsider");
        var (clubId, code) = await CreateClubAsync(admin.Token, "Cross Assign Club");
        await CreateClubAsync(outsider.Token, "Outsider Club");
        await JoinAsync(a1.Token, code);
        var taskId = await CreateTaskAsync(clubId, admin.Token, a1.Id);

        using var res = await AssignAsync(clubId, taskId, admin.Token, outsider.Id);

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.DoesNotContain(outsider.Email, await res.Content.ReadAsStringAsync());
        Assert.Equal(a1.Id.ToString(), await CurrentAssigneeAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task Assign_AsPlainMember_Returns403_AndKeepsAssignee()
    {
        var admin = await RegisterAndLoginAsync("assign-perm-admin");
        var a1 = await RegisterAndLoginAsync("assign-perm-a1");
        var (clubId, code) = await CreateClubAsync(admin.Token, "Permission Assign Club");
        await JoinAsync(a1.Token, code);
        var taskId = await CreateTaskAsync(clubId, admin.Token);

        using var res = await AssignAsync(clubId, taskId, a1.Token, a1.Id);

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Null(await CurrentAssigneeAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task Assign_TaskOfOtherClub_Returns404()
    {
        var adminA = await RegisterAndLoginAsync("assign-tenant-a");
        var adminB = await RegisterAndLoginAsync("assign-tenant-b");
        var (clubA, _) = await CreateClubAsync(adminA.Token, "Tenant A Assign");
        var (clubB, _) = await CreateClubAsync(adminB.Token, "Tenant B Assign");
        var taskInB = await CreateTaskAsync(clubB, adminB.Token);

        // Admin A uses their own club in the URL but a task of club B.
        using var res = await AssignAsync(clubA, taskInB, adminA.Token, adminA.Id);

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        Assert.Null(await CurrentAssigneeAsync(clubB, taskInB, adminB.Token));
    }
}
