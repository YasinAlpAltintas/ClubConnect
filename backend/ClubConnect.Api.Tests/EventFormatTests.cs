using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClubConnect.Application.Clubs;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-108: an event is on site, online or both; online needs an https meeting link.</summary>
public class EventFormatRulesTests
{
    [Fact]
    public void NoMode_IsOnSite_AndKeepsThePlace()
    {
        var r = EventFormatRules.Resolve(null, "https://teams.microsoft.com/l/meetup-join/x", "  Makerspace ");
        Assert.Null(r.Error);
        Assert.Equal("on_site", r.Mode);
        Assert.Equal("Makerspace", r.Location);
        Assert.Null(r.OnlineUrl);
    }

    [Fact]
    public void Online_KeepsTheLink_AndDropsThePlace()
    {
        var r = EventFormatRules.Resolve("ONLINE", " https://zoom.us/j/123 ", "Makerspace");
        Assert.Null(r.Error);
        Assert.Equal("online", r.Mode);
        Assert.Equal("https://zoom.us/j/123", r.OnlineUrl);
        Assert.Null(r.Location);
    }

    [Fact]
    public void Hybrid_KeepsBoth()
    {
        var r = EventFormatRules.Resolve("hybrid", "https://meet.google.com/abc-defg-hij", "Lab 2");
        Assert.Null(r.Error);
        Assert.Equal(("hybrid", "https://meet.google.com/abc-defg-hij", "Lab 2"), (r.Mode, r.OnlineUrl, r.Location));
    }

    [Theory]
    [InlineData("online", null, "needs a meeting link")]
    [InlineData("hybrid", "   ", "needs a meeting link")]
    [InlineData("online", "http://zoom.us/j/1", "https://")]
    [InlineData("online", "javascript:alert(1)", "https://")]
    [InlineData("online", "teams", "https://")]
    [InlineData("somewhere", null, "on_site, online or hybrid")]
    public void InvalidInput_IsRefused_WithAClearMessage(string mode, string? link, string expected)
    {
        var r = EventFormatRules.Resolve(mode, link, null);
        Assert.NotNull(r.Error);
        Assert.Contains(expected, r.Error);
    }

    [Fact]
    public void ATooLongLink_IsRefused()
    {
        var r = EventFormatRules.Resolve("online", "https://example.com/" + new string('a', 500), null);
        Assert.Contains("500", r.Error);
    }
}

public class EventFormatEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public EventFormatEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private async Task<string> RegisterAndLoginAsync()
    {
        var email = $"event-format-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        var body = await (await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password })).Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("token").GetString()!;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string token, object? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        if (body is not null) req.Content = JsonContent.Create(body);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    [Fact]
    public async Task AnOnlineEvent_IsSavedWithItsLink_AndCanBecomeOnSiteAgain()
    {
        var token = await RegisterAndLoginAsync();
        using var club = await SendAsync(HttpMethod.Post, "/api/clubs", token, new { name = $"Club {Guid.NewGuid():N}" });
        var clubId = (await club.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();
        var start = DateTimeOffset.UtcNow.AddDays(5);

        using var refused = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/events", token,
            new { title = "Board call", mode = "online", startTimeUtc = start, endTimeUtc = start.AddHours(1) });
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);

        using var created = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/events", token,
            new { title = "Board call", mode = "online", onlineUrl = "https://teams.microsoft.com/l/meetup-join/abc", location = "Ignored", startTimeUtc = start, endTimeUtc = start.AddHours(1) });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var ev = await created.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("online", ev.GetProperty("mode").GetString());
        Assert.Equal("https://teams.microsoft.com/l/meetup-join/abc", ev.GetProperty("onlineUrl").GetString());
        Assert.Equal(JsonValueKind.Null, ev.GetProperty("location").ValueKind);

        using var updated = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/events/{ev.GetProperty("id").GetString()}", token,
            new { title = "Board meeting", location = "Room 3", onlineUrl = "https://teams.microsoft.com/l/meetup-join/abc", startTimeUtc = start, endTimeUtc = start.AddHours(1) });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var after = await updated.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("on_site", after.GetProperty("mode").GetString());
        Assert.Equal("Room 3", after.GetProperty("location").GetString());
        Assert.Equal(JsonValueKind.Null, after.GetProperty("onlineUrl").ValueKind);
    }
}
