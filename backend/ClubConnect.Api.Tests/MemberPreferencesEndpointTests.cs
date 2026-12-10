using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-58: GET and PATCH /api/auth/me/preferences.</summary>
public class MemberPreferencesEndpointTests : IClassFixture<ApiTestFixture>
{
    private const string PreferencesUrl = "/api/auth/me/preferences";
    private readonly ApiTestFixture _fixture;

    public MemberPreferencesEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private async Task<string> RegisterAndLoginAsync()
    {
        var email = $"prefs-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password, displayName = "Pref User" })).EnsureSuccessStatusCode();
        var login = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password });
        login.EnsureSuccessStatusCode();
        return (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string? token, object? body = null)
    {
        using var request = new HttpRequestMessage(method, PreferencesUrl);
        if (token is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null) request.Content = JsonContent.Create(body);
        return await _fixture.Client.SendAsync(request);
    }

    [Fact]
    public async Task Get_NewMember_ReturnsDefaults()
    {
        var token = await RegisterAndLoginAsync();
        using var response = await SendAsync(HttpMethod.Get, token);
        var prefs = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("system", prefs.GetProperty("theme").GetString());
        Assert.Equal("default", prefs.GetProperty("accent").GetString());
        Assert.Equal("comfortable", prefs.GetProperty("density").GetString());
        Assert.False(prefs.GetProperty("highContrast").GetBoolean());
        Assert.Equal(JsonValueKind.Null, prefs.GetProperty("language").ValueKind);
        Assert.Equal(JsonValueKind.Null, prefs.GetProperty("updatedAtUtc").ValueKind);
    }

    [Fact]
    public async Task Patch_SavesAPartialUpdate_AndGetReturnsIt()
    {
        var token = await RegisterAndLoginAsync();
        using var patch = await SendAsync(HttpMethod.Patch, token, new { theme = "midnight", language = "nl-BE" });
        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);

        using var get = await SendAsync(HttpMethod.Get, token);
        var prefs = await get.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("midnight", prefs.GetProperty("theme").GetString());
        Assert.Equal("nl-BE", prefs.GetProperty("language").GetString());
        Assert.Equal("comfortable", prefs.GetProperty("density").GetString());
        Assert.NotEqual(JsonValueKind.Null, prefs.GetProperty("updatedAtUtc").ValueKind);
    }

    [Fact]
    public async Task Patch_InvalidValue_Returns400WithAClearMessage()
    {
        var token = await RegisterAndLoginAsync();
        using var response = await SendAsync(HttpMethod.Patch, token, new { accent = "gold" });
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("invalid_input", body.GetProperty("error").GetString());
        Assert.StartsWith("'gold' is not a valid accent", body.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task WithoutAToken_Returns401()
    {
        using var get = await SendAsync(HttpMethod.Get, null);
        using var patch = await SendAsync(HttpMethod.Patch, null, new { theme = "forest" });
        Assert.Equal(HttpStatusCode.Unauthorized, get.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, patch.StatusCode);
    }

    [Fact]
    public async Task EachMember_OnlySeesTheirOwnPreferences()
    {
        var alice = await RegisterAndLoginAsync();
        var bob = await RegisterAndLoginAsync();
        (await SendAsync(HttpMethod.Patch, alice, new { theme = "forest" })).EnsureSuccessStatusCode();

        using var bobGet = await SendAsync(HttpMethod.Get, bob);
        var bobPrefs = await bobGet.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("system", bobPrefs.GetProperty("theme").GetString());
    }
}
