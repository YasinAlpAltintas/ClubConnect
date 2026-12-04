using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClubConnect.Domain.Entities;
using ClubConnect.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>GET /api/clubs/{id}/tasks/{taskId}/comments</c> (INC-39 read comments on a task).
/// </summary>
public class GetTaskCommentsEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public GetTaskCommentsEndpointTests(ApiTestFixture fixture)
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

    /// <summary>Adding comments through the API is INC-40, so these tests store them directly.</summary>
    private async Task SeedCommentAsync(Guid taskId, Guid authorId, string body, DateTimeOffset createdAt)
    {
        using var scope = _fixture.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClubConnectDbContext>();
        db.TaskComments.Add(new TaskComment { TaskId = taskId, AuthorMemberId = authorId, Body = body, CreatedAtUtc = createdAt });
        await db.SaveChangesAsync();
    }

    private Task<HttpResponseMessage> GetCommentsAsync(Guid clubId, Guid taskId, string? token) =>
        SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/tasks/{taskId}/comments", token);

    [Fact]
    public async Task GetComments_WithoutToken_Returns401()
    {
        using var res = await GetCommentsAsync(Guid.NewGuid(), Guid.NewGuid(), null);

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task GetComments_AsPlainMember_ReturnsAuthorsAndBodies_OldestFirst()
    {
        var admin = await RegisterAndLoginAsync("comments-admin");
        var member = await RegisterAndLoginAsync("comments-member");
        var (clubId, code, taskId) = await ClubWithTaskAsync(admin);
        using (var join = await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code }))
        {
            Assert.Equal(HttpStatusCode.OK, join.StatusCode);
        }

        var now = DateTimeOffset.UtcNow;
        await SeedCommentAsync(taskId, member.Id, "Second: booked for Friday.", now.AddMinutes(-5));
        await SeedCommentAsync(taskId, admin.Id, "First: who can call the hall?", now.AddMinutes(-30));

        using var res = await GetCommentsAsync(clubId, taskId, member.Token);

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var comments = (await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToList();
        Assert.Equal(2, comments.Count);
        Assert.Equal("First: who can call the hall?", comments[0].GetProperty("body").GetString());
        Assert.Equal(admin.Id.ToString(), comments[0].GetProperty("authorMemberId").GetString());
        Assert.Contains("comments-admin", comments[0].GetProperty("authorDisplayName").GetString());
        Assert.Equal("Second: booked for Friday.", comments[1].GetProperty("body").GetString());
    }

    [Fact]
    public async Task GetComments_TaskWithoutComments_ReturnsEmptyList()
    {
        var admin = await RegisterAndLoginAsync("comments-empty");
        var (clubId, _, taskId) = await ClubWithTaskAsync(admin);

        using var res = await GetCommentsAsync(clubId, taskId, admin.Token);

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Empty((await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
    }

    [Fact]
    public async Task GetComments_FromAnotherClub_Returns403_WithoutContent()
    {
        var admin = await RegisterAndLoginAsync("comments-owner");
        var outsider = await RegisterAndLoginAsync("comments-outsider");
        var (clubId, _, taskId) = await ClubWithTaskAsync(admin);
        await SeedCommentAsync(taskId, admin.Id, "Secret plan", DateTimeOffset.UtcNow);

        using var res = await GetCommentsAsync(clubId, taskId, outsider.Token);

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.DoesNotContain("Secret plan", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task GetComments_TaskOfAnotherClub_ThroughOwnClub_Returns404()
    {
        var adminA = await RegisterAndLoginAsync("comments-a");
        var adminB = await RegisterAndLoginAsync("comments-b");
        var (clubA, _, _) = await ClubWithTaskAsync(adminA);
        var (_, _, taskB) = await ClubWithTaskAsync(adminB);
        await SeedCommentAsync(taskB, adminB.Id, "Club B only", DateTimeOffset.UtcNow);

        using var res = await GetCommentsAsync(clubA, taskB, adminA.Token);

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        Assert.DoesNotContain("Club B only", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task GetComments_UnknownTask_Returns404()
    {
        var admin = await RegisterAndLoginAsync("comments-unknown");
        var (clubId, _, _) = await ClubWithTaskAsync(admin);

        using var res = await GetCommentsAsync(clubId, Guid.NewGuid(), admin.Token);

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }
}
