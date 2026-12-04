using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>POST /api/clubs/{id}/tasks</c> (INC-37 create a task).
/// </summary>
public class CreateClubTaskEndpointTests : IClassFixture<ApiTestFixture>
{
    private const string RegisterUrl = "/api/auth/register";
    private const string LoginUrl = "/api/auth/login";
    private const string ClubsUrl = "/api/clubs";
    private const string JoinClubUrl = "/api/clubs/join";

    private readonly ApiTestFixture _fixture;

    public CreateClubTaskEndpointTests(ApiTestFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record TestMember(Guid Id, string Email, string Token);

    private async Task<TestMember> RegisterAndLoginAsync(string prefix)
    {
        var email = $"{prefix}-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";

        var regRes = await _fixture.Client.PostAsJsonAsync(RegisterUrl, new { email, password });
        regRes.EnsureSuccessStatusCode();

        var loginRes = await _fixture.Client.PostAsJsonAsync(LoginUrl, new { email, password });
        loginRes.EnsureSuccessStatusCode();

        var body = await loginRes.Content.ReadFromJsonAsync<JsonElement>();
        return new TestMember(
            Guid.Parse(body.GetProperty("memberId").GetString()!),
            body.GetProperty("email").GetString()!,
            body.GetProperty("token").GetString()!);
    }

    private async Task<(Guid ClubId, string InviteCode)> CreateClubAsync(string token, string name)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, ClubsUrl) { Content = JsonContent.Create(new { name }) };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var res = await _fixture.Client.SendAsync(req);
        res.EnsureSuccessStatusCode();

        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return (Guid.Parse(body.GetProperty("id").GetString()!), body.GetProperty("inviteCode").GetString()!);
    }

    private async Task JoinClubAsync(string token, string inviteCode)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, JoinClubUrl) { Content = JsonContent.Create(new { code = inviteCode }) };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var res = await _fixture.Client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    private async Task<HttpResponseMessage> PostTaskAsync(Guid clubId, string? token, object body)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, $"{ClubsUrl}/{clubId}/tasks") { Content = JsonContent.Create(body) };
        if (token is not null)
        {
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }
        return await _fixture.Client.SendAsync(req);
    }

    private async Task<JsonElement> GetTasksAsync(Guid clubId, string token)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, $"{ClubsUrl}/{clubId}/tasks");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var res = await _fixture.Client.SendAsync(req);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadFromJsonAsync<JsonElement>();
    }

    [Fact]
    public async Task CreateClubTask_WithoutToken_Returns401Unauthorized()
    {
        using var res = await PostTaskAsync(Guid.NewGuid(), token: null, new { title = "Task" });

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task CreateClubTask_WhenClubDoesNotExist_Returns404NotFound()
    {
        var user = await RegisterAndLoginAsync("create-task-404");

        using var res = await PostTaskAsync(Guid.NewGuid(), user.Token, new { title = "Task" });

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task CreateClubTask_AsAdmin_Returns201_AndTaskAppearsInToDo()
    {
        var admin = await RegisterAndLoginAsync("create-task-admin");
        var (clubId, _) = await CreateClubAsync(admin.Token, "Task Club");

        using var res = await PostTaskAsync(clubId, admin.Token, new { title = "  Prepare weekly meeting  ", description = "Set up room and materials" });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var created = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Prepare weekly meeting", created.GetProperty("title").GetString());
        Assert.Equal("Set up room and materials", created.GetProperty("description").GetString());
        Assert.Equal("todo", created.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, created.GetProperty("assigneeMemberId").ValueKind);

        var tasks = await GetTasksAsync(clubId, admin.Token);
        Assert.Equal(1, tasks.GetArrayLength());
        Assert.Equal(created.GetProperty("id").GetString(), tasks[0].GetProperty("id").GetString());
    }

    [Fact]
    public async Task CreateClubTask_WithMemberAsAssignee_ReturnsAssigneeName()
    {
        var admin = await RegisterAndLoginAsync("create-task-assign-admin");
        var member = await RegisterAndLoginAsync("create-task-assign-member");
        var (clubId, inviteCode) = await CreateClubAsync(admin.Token, "Assign Club");
        await JoinClubAsync(member.Token, inviteCode);

        using var res = await PostTaskAsync(clubId, admin.Token, new { title = "Order servos", assigneeMemberId = member.Id });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var created = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(member.Id.ToString(), created.GetProperty("assigneeMemberId").GetString());
        // No display name yet, so the API falls back to the e-mail address.
        Assert.Equal(member.Email, created.GetProperty("assigneeDisplayName").GetString());
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task CreateClubTask_BlankTitle_Returns400_AndCreatesNothing(string title)
    {
        var admin = await RegisterAndLoginAsync("create-task-blank");
        var (clubId, _) = await CreateClubAsync(admin.Token, "Blank Title Club");

        using var res = await PostTaskAsync(clubId, admin.Token, new { title });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Equal(0, (await GetTasksAsync(clubId, admin.Token)).GetArrayLength());
    }

    [Fact]
    public async Task CreateClubTask_AsPlainMember_Returns403_AndCreatesNothing()
    {
        var admin = await RegisterAndLoginAsync("create-task-perm-admin");
        var member = await RegisterAndLoginAsync("create-task-perm-member");
        var (clubId, inviteCode) = await CreateClubAsync(admin.Token, "Permission Club");
        await JoinClubAsync(member.Token, inviteCode);

        using var res = await PostTaskAsync(clubId, member.Token, new { title = "Sneaky task" });

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Equal(0, (await GetTasksAsync(clubId, admin.Token)).GetArrayLength());
    }

    [Fact]
    public async Task CreateClubTask_InOtherClub_Returns403_AndTaskStaysInvisibleThere()
    {
        var adminA = await RegisterAndLoginAsync("create-task-tenant-a");
        var adminB = await RegisterAndLoginAsync("create-task-tenant-b");
        var (clubA, _) = await CreateClubAsync(adminA.Token, "Tenant A");
        var (clubB, _) = await CreateClubAsync(adminB.Token, "Tenant B");

        using var crossRes = await PostTaskAsync(clubB, adminA.Token, new { title = "Cross-tenant task" });
        Assert.Equal(HttpStatusCode.Forbidden, crossRes.StatusCode);

        using var ownRes = await PostTaskAsync(clubA, adminA.Token, new { title = "Own task" });
        Assert.Equal(HttpStatusCode.Created, ownRes.StatusCode);

        Assert.Equal(0, (await GetTasksAsync(clubB, adminB.Token)).GetArrayLength());
    }

    [Fact]
    public async Task CreateClubTask_AssigneeFromOtherClub_Returns400_AndCreatesNothing()
    {
        var admin = await RegisterAndLoginAsync("create-task-outsider-admin");
        var outsider = await RegisterAndLoginAsync("create-task-outsider");
        var (clubId, _) = await CreateClubAsync(admin.Token, "Outsider Club");

        using var res = await PostTaskAsync(clubId, admin.Token, new { title = "Task", assigneeMemberId = outsider.Id });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Equal(0, (await GetTasksAsync(clubId, admin.Token)).GetArrayLength());
    }
}
