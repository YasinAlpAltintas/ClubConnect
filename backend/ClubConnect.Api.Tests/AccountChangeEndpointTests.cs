using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-59: POST /api/auth/me/password, POST /api/auth/me/email and the name length check on PATCH /me.</summary>
public class AccountChangeEndpointTests : IClassFixture<ApiTestFixture>
{
    private const string Password = "Current123";
    private readonly ApiTestFixture _fixture;

    public AccountChangeEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private static string NewEmail() => $"account-{Guid.NewGuid():N}@example.com";

    private async Task<(string Email, string Token)> RegisterAndLoginAsync()
    {
        var email = NewEmail();
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password = Password, displayName = "Ada" })).EnsureSuccessStatusCode();
        return (email, await LoginAsync(email, Password) ?? throw new InvalidOperationException("login failed"));
    }

    private async Task<string?> LoginAsync(string email, string password)
    {
        var res = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password });
        if (!res.IsSuccessStatusCode) return null;
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token, object body)
    {
        using var request = new HttpRequestMessage(method, url) { Content = JsonContent.Create(body) };
        if (token is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(request);
    }

    [Fact]
    public async Task ChangePassword_ThenOnlyTheNewPasswordWorks()
    {
        var (email, token) = await RegisterAndLoginAsync();
        using var res = await SendAsync(HttpMethod.Post, "/api/auth/me/password", token, new { currentPassword = Password, newPassword = "Brandnew456" });

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Null(await LoginAsync(email, Password));
        Assert.NotNull(await LoginAsync(email, "Brandnew456"));
    }

    [Fact]
    public async Task ChangePassword_WrongCurrentPassword_Is400WrongPassword()
    {
        var (_, token) = await RegisterAndLoginAsync();
        using var res = await SendAsync(HttpMethod.Post, "/api/auth/me/password", token, new { currentPassword = "Nope12345", newPassword = "Brandnew456" });
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Equal("wrong_password", body.GetProperty("error").GetString());
    }

    [Fact]
    public async Task ChangeEmail_ReturnsANewToken_AndTheNewEmailLogsIn()
    {
        var (oldEmail, token) = await RegisterAndLoginAsync();
        var newEmail = NewEmail();
        using var res = await SendAsync(HttpMethod.Post, "/api/auth/me/email", token, new { currentPassword = Password, newEmail });
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal(newEmail, body.GetProperty("email").GetString());
        Assert.False(string.IsNullOrEmpty(body.GetProperty("token").GetString()));
        Assert.NotNull(await LoginAsync(newEmail, Password));
        Assert.Null(await LoginAsync(oldEmail, Password));
    }

    [Fact]
    public async Task ChangeEmail_ToAnAddressInUse_Is409()
    {
        var (otherEmail, _) = await RegisterAndLoginAsync();
        var (_, token) = await RegisterAndLoginAsync();
        using var res = await SendAsync(HttpMethod.Post, "/api/auth/me/email", token, new { currentPassword = Password, newEmail = otherEmail.ToUpperInvariant() });
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        Assert.Equal("email_taken", body.GetProperty("error").GetString());
    }

    [Fact]
    public async Task WithoutAToken_Is401()
    {
        using var pw = await SendAsync(HttpMethod.Post, "/api/auth/me/password", null, new { currentPassword = Password, newPassword = "Brandnew456" });
        using var mail = await SendAsync(HttpMethod.Post, "/api/auth/me/email", null, new { currentPassword = Password, newEmail = NewEmail() });
        Assert.Equal(HttpStatusCode.Unauthorized, pw.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, mail.StatusCode);
    }

    [Fact]
    public async Task UpdateName_LongerThan120Characters_Is400()
    {
        var (_, token) = await RegisterAndLoginAsync();
        using var res = await SendAsync(HttpMethod.Patch, "/api/auth/me", token, new { displayName = new string('a', 121) });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }
}
