using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>POST /api/clubs/{id}/inventory</c> (INC-32 add an inventory item).
/// </summary>
public class AddInventoryItemEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public AddInventoryItemEndpointTests(ApiTestFixture fixture)
    {
        _fixture = fixture;
    }

    private async Task<string> RegisterAndLoginAsync(string prefix)
    {
        var email = $"{prefix}-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        var loginRes = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password });
        loginRes.EnsureSuccessStatusCode();
        return (await loginRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token, object? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        if (body is not null) req.Content = JsonContent.Create(body);
        if (token is not null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    private async Task<(Guid ClubId, string Code)> CreateClubAsync(string adminToken)
    {
        using var clubRes = await SendAsync(HttpMethod.Post, "/api/clubs", adminToken, new { name = "Gear Club" });
        var club = await clubRes.Content.ReadFromJsonAsync<JsonElement>();
        return (Guid.Parse(club.GetProperty("id").GetString()!), club.GetProperty("inviteCode").GetString()!);
    }

    private async Task<List<JsonElement>> GetInventoryAsync(Guid clubId, string token)
    {
        using var res = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/inventory", token);
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToList();
    }

    [Fact]
    public async Task AddItem_AsAdmin_Returns201_AndTheItemIsListedAsAvailable()
    {
        var admin = await RegisterAndLoginAsync("add-item-admin");
        var (clubId, _) = await CreateClubAsync(admin);

        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin, new { name = "  Beamer ", description = "Epson" });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var created = Assert.Single((await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal("Beamer", created.GetProperty("name").GetString());
        Assert.Equal("available", created.GetProperty("status").GetString());

        var items = await GetInventoryAsync(clubId, admin);
        var item = Assert.Single(items);
        Assert.Equal("Beamer", item.GetProperty("name").GetString());
        Assert.Equal("Epson", item.GetProperty("description").GetString());
        Assert.Equal("available", item.GetProperty("status").GetString());
    }

    [Fact]
    public async Task AddItem_BlankName_Returns400_AndNothingIsSaved()
    {
        var admin = await RegisterAndLoginAsync("add-item-blank");
        var (clubId, _) = await CreateClubAsync(admin);

        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin, new { name = "   " });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("Item name is required.", await res.Content.ReadAsStringAsync());
        Assert.Empty(await GetInventoryAsync(clubId, admin));
    }

    [Fact]
    public async Task AddItem_AsPlainMember_Returns403_AndNothingIsSaved()
    {
        var admin = await RegisterAndLoginAsync("add-item-owner");
        var member = await RegisterAndLoginAsync("add-item-member");
        var (clubId, code) = await CreateClubAsync(admin);
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", member, new { code })).Dispose();

        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", member, new { name = "Drill" });

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Empty(await GetInventoryAsync(clubId, admin));
    }

    [Fact]
    public async Task AddItem_InAnotherClub_Returns403()
    {
        var admin = await RegisterAndLoginAsync("add-item-club-a");
        var otherAdmin = await RegisterAndLoginAsync("add-item-club-b");
        var (clubId, _) = await CreateClubAsync(admin);
        await CreateClubAsync(otherAdmin);

        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", otherAdmin, new { name = "Ladder" });

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
    }

    [Fact]
    public async Task AddItem_WithoutToken_Returns401()
    {
        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{Guid.NewGuid()}/inventory", null, new { name = "Beamer" });

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task AddItem_UnknownClub_Returns404()
    {
        var admin = await RegisterAndLoginAsync("add-item-unknown");

        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{Guid.NewGuid()}/inventory", admin, new { name = "Beamer" });

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task AddItem_WithDetailsAndQuantity_ListsNumberedItemsWithTheirRules_INC92()
    {
        var admin = await RegisterAndLoginAsync("add-item-details");
        var (clubId, _) = await CreateClubAsync(admin);

        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin, new
        {
            name = "Walkie-talkie",
            category = "audio_video",
            location = "Lab 2",
            canBeBorrowed = true,
            maxLoanDays = 7,
            quantity = 3
        });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var items = await GetInventoryAsync(clubId, admin);
        Assert.Equal(new[] { "Walkie-talkie 1", "Walkie-talkie 2", "Walkie-talkie 3" }, items.Select(i => i.GetProperty("name").GetString()));
        Assert.All(items, i =>
        {
            Assert.Equal("audio_video", i.GetProperty("category").GetString());
            Assert.Equal("Lab 2", i.GetProperty("location").GetString());
            Assert.True(i.GetProperty("canBeBorrowed").GetBoolean());
            Assert.Equal(7, i.GetProperty("maxLoanDays").GetInt32());
            Assert.Equal("available", i.GetProperty("status").GetString());
        });
    }

    [Fact]
    public async Task AddItem_WithUnknownCategory_Returns400_AndNothingIsSaved_INC92()
    {
        var admin = await RegisterAndLoginAsync("add-item-category");
        var (clubId, _) = await CreateClubAsync(admin);

        using var res = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin, new { name = "Drill", category = "weapons" });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Empty(await GetInventoryAsync(clubId, admin));
    }
}
