using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClubConnect.Domain.Entities;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-71: a club has a type, an address, a colour, a contact email and a website.</summary>
public class ClubDetailRulesTests
{
    [Fact]
    public void ValidDetails_AreTrimmedAndNormalised()
    {
        var r = ClubDetailRules.Resolve(" Sport ", "  Naamsestraat 22, Leuven ", "SKY", " Board@Club.BE ", "myclub.be");
        Assert.Null(r.Error);
        Assert.Equal(("sport", "Naamsestraat 22, Leuven", "sky", "board@club.be", "https://myclub.be"), (r.Type, r.Address, r.Colour, r.ContactEmail, r.Website));
    }

    [Fact]
    public void EverythingEmpty_IsAllowed_SoOldClubsKeepWorking()
    {
        var r = ClubDetailRules.Resolve(null, " ", null, "", null);
        Assert.Null(r.Error);
        Assert.Null(r.Type);
        Assert.Null(r.ContactEmail);
    }

    [Theory]
    [InlineData("chess", null, null, null, null, "type of club")]
    [InlineData(null, null, "purple", null, null, "club colours")]
    [InlineData(null, null, null, "abc", null, "contact email")]
    [InlineData(null, null, null, "a@b", null, "contact email")]
    [InlineData(null, null, null, null, "javascript:alert(1)", "valid website")]
    [InlineData(null, null, null, null, "localhost", "valid website")]
    public void InvalidDetails_AreRefusedWithAClearMessage(string? type, string? address, string? colour, string? email, string? website, string expected)
    {
        var r = ClubDetailRules.Resolve(type, address, colour, email, website);
        Assert.NotNull(r.Error);
        Assert.Contains(expected, r.Error);
    }
}

public class ClubDetailsEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public ClubDetailsEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private async Task<string> RegisterAndLoginAsync()
    {
        var email = $"club-details-{Guid.NewGuid():N}@example.com";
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
    public async Task AClubIsCreatedWithItsDetails_AndAdminsCanChangeThemLater()
    {
        var admin = await RegisterAndLoginAsync();
        var name = $"Climbing {Guid.NewGuid():N}"[..20];
        using var created = await SendAsync(HttpMethod.Post, "/api/clubs", admin, new
        {
            name, type = "sport", address = "Sportkot, Leuven", colour = "green", contactEmail = "board@climbing.be", website = "https://climbing.be",
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var createdBody = await created.Content.ReadFromJsonAsync<JsonElement>();
        var clubId = createdBody.GetProperty("id").GetString();
        var invite = createdBody.GetProperty("inviteCode").GetString();

        using var club = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}", admin);
        var body = await club.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("sport", body.GetProperty("type").GetString());
        Assert.Equal("Sportkot, Leuven", body.GetProperty("address").GetString());
        Assert.Equal("green", body.GetProperty("colour").GetString());

        using var badEmail = await SendAsync(HttpMethod.Post, "/api/clubs", admin, new { name = "Bad email club", contactEmail = "abc" });
        Assert.Equal(HttpStatusCode.BadRequest, badEmail.StatusCode);

        using var updated = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/details", admin, new
        {
            name = name + " Club", description = "Bouldering on Tuesdays", type = "sport", address = "Sportkot, Leuven", colour = "orange", contactEmail = "hello@climbing.be",
        });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var after = await updated.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("orange", after.GetProperty("colour").GetString());
        Assert.Equal(JsonValueKind.Null, after.GetProperty("website").ValueKind);

        using var mine = await SendAsync(HttpMethod.Get, "/api/auth/me/clubs", admin);
        var list = await mine.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Contains(list.EnumerateArray(), c => c.GetProperty("id").GetString() == clubId && c.GetProperty("contactEmail").GetString() == "hello@climbing.be");

        // A member of the club cannot change the details.
        var member = await RegisterAndLoginAsync();
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", member, new { code = invite })).EnsureSuccessStatusCode();
        using var refused = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/details", member, new { name = "Taken over" });
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
    }

    [Fact]
    public async Task AClubWithoutDetails_StillWorks()
    {
        var admin = await RegisterAndLoginAsync();
        using var created = await SendAsync(HttpMethod.Post, "/api/clubs", admin, new { name = $"Plain {Guid.NewGuid():N}"[..14] });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var clubId = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();
        using var club = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}", admin);
        Assert.Equal(JsonValueKind.Null, (await club.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("type").ValueKind);
    }
}
