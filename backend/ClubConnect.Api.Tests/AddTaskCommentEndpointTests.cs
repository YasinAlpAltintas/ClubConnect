using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>POST /api/clubs/{id}/tasks/{taskId}/comments</c> (INC-40 add a comment to a task).
/// </summary>
public class AddTaskCommentEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public AddTaskCommentEndpointTests(ApiTestFixture fixture)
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
        using var clubRes = await SendAsync(HttpMethod.Post, "/api/clubs", admin.Token, new { name = "Comment Club" });
        var club = await clubRes.Content.ReadFromJsonAsync<JsonElement>();
        var clubId = Guid.Parse(club.GetProperty("id").GetString()!);
        using var taskRes = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", admin.Token, new { title = "Book the hall" });
        Assert.Equal(HttpStatusCode.Created, taskRes.StatusCode);
        var task = await taskRes.Content.ReadFromJsonAsync<JsonElement>();
        return (clubId, club.GetProperty("inviteCode").GetString()!, Guid.Parse(task.GetProperty("id").GetString()!));
    }

    private Task<HttpResponseMessage> PostCommentAsync(Guid clubId, Guid taskId, string? token, object body) =>
        SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks/{taskId}/comments", token, body);

    private async Task<List<JsonElement>> CommentsAsync(Guid clubId, Guid taskId, string token)
    {
        using var res = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/tasks/{taskId}/comments", token);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToList();
    }

    [Fact]
    public async Task AddComment_WithoutToken_Returns401()
    {
        using var res = await PostCommentAsync(Guid.NewGuid(), Guid.NewGuid(), null, new { body = "Hi" });

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task AddComment_AsPlainMember_Returns201_AndAppearsInTheDiscussion()
    {
        var admin = await RegisterAndLoginAsync("add-comment-admin");
        var member = await RegisterAndLoginAsync("add-comment-member");
        var (clubId, code, taskId) = await ClubWithTaskAsync(admin);
        using (var join = await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code }))
        {
            Assert.Equal(HttpStatusCode.OK, join.StatusCode);
        }

        using var res = await PostCommentAsync(clubId, taskId, member.Token, new { body = "  I can call the hall tomorrow.  " });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var saved = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("I can call the hall tomorrow.", saved.GetProperty("body").GetString());
        Assert.Equal(member.Id.ToString(), saved.GetProperty("authorMemberId").GetString());
        Assert.Equal(taskId.ToString(), saved.GetProperty("taskId").GetString());

        var comments = await CommentsAsync(clubId, taskId, admin.Token);
        Assert.Single(comments);
        Assert.Equal("I can call the hall tomorrow.", comments[0].GetProperty("body").GetString());
    }

    [Fact]
    public async Task AddComment_WithForgedAuthorId_SavesTheAuthenticatedMemberAsAuthor()
    {
        var admin = await RegisterAndLoginAsync("add-comment-forge-admin");
        var member = await RegisterAndLoginAsync("add-comment-forge-member");
        var (clubId, code, taskId) = await ClubWithTaskAsync(admin);
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code })).Dispose();

        using var res = await PostCommentAsync(clubId, taskId, member.Token, new { body = "Pretending to be the admin", authorMemberId = admin.Id });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var comments = await CommentsAsync(clubId, taskId, admin.Token);
        Assert.Equal(member.Id.ToString(), comments.Single().GetProperty("authorMemberId").GetString());
    }

    [Theory]
    [InlineData("")]
    [InlineData("    ")]
    public async Task AddComment_Blank_Returns400_AndNothingIsSaved(string body)
    {
        var admin = await RegisterAndLoginAsync("add-comment-blank");
        var (clubId, _, taskId) = await ClubWithTaskAsync(admin);

        using var res = await PostCommentAsync(clubId, taskId, admin.Token, new { body });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Empty(await CommentsAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task AddComment_TooLong_Returns400()
    {
        var admin = await RegisterAndLoginAsync("add-comment-long");
        var (clubId, _, taskId) = await ClubWithTaskAsync(admin);

        using var res = await PostCommentAsync(clubId, taskId, admin.Token, new { body = new string('a', 1001) });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Empty(await CommentsAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task AddComment_FromAnotherClub_Returns403_AndNothingIsSaved()
    {
        var admin = await RegisterAndLoginAsync("add-comment-owner");
        var outsider = await RegisterAndLoginAsync("add-comment-outsider");
        var (clubId, _, taskId) = await ClubWithTaskAsync(admin);

        using var res = await PostCommentAsync(clubId, taskId, outsider.Token, new { body = "Let me in" });

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Empty(await CommentsAsync(clubId, taskId, admin.Token));
    }

    [Fact]
    public async Task AddComment_ToTaskOfAnotherClub_ThroughOwnClub_Returns404()
    {
        var adminA = await RegisterAndLoginAsync("add-comment-a");
        var adminB = await RegisterAndLoginAsync("add-comment-b");
        var (clubA, _, _) = await ClubWithTaskAsync(adminA);
        var (clubB, _, taskB) = await ClubWithTaskAsync(adminB);

        using var res = await PostCommentAsync(clubA, taskB, adminA.Token, new { body = "Sneaky" });

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        Assert.Empty(await CommentsAsync(clubB, taskB, adminB.Token));
    }
}
