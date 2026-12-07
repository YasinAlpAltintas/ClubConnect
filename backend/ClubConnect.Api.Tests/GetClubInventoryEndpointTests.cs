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
/// Integration tests for <c>GET /api/clubs/{id}/inventory</c> (INC-41 inventory list with status).
/// </summary>
public class GetClubInventoryEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public GetClubInventoryEndpointTests(ApiTestFixture fixture)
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

    private async Task<(Guid ClubId, string Code)> CreateClubAsync(TestMember admin)
    {
        using var clubRes = await SendAsync(HttpMethod.Post, "/api/clubs", admin.Token, new { name = "Inventory Club" });
        var club = await clubRes.Content.ReadFromJsonAsync<JsonElement>();
        return (Guid.Parse(club.GetProperty("id").GetString()!), club.GetProperty("inviteCode").GetString()!);
    }

    /// <summary>Adding items through the API is INC-32 and borrowing INC-43, so these tests store them directly.</summary>
    private async Task<Guid> SeedItemAsync(Guid clubId, string name, Guid? openLoanBy = null, Guid? returnedLoanBy = null)
    {
        using var scope = _fixture.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClubConnectDbContext>();
        var item = new InventoryItem { ClubId = clubId, Name = name, Description = $"{name} description" };
        db.InventoryItems.Add(item);
        if (returnedLoanBy is not null)
        {
            db.ItemLoans.Add(new ItemLoan
            {
                ItemId = item.Id,
                BorrowerMemberId = returnedLoanBy.Value,
                ExpectedReturnDate = DateOnly.FromDateTime(DateTime.UtcNow),
                ReturnedAtUtc = DateTimeOffset.UtcNow
            });
        }
        if (openLoanBy is not null)
        {
            db.ItemLoans.Add(new ItemLoan
            {
                ItemId = item.Id,
                BorrowerMemberId = openLoanBy.Value,
                ExpectedReturnDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(7))
            });
        }
        await db.SaveChangesAsync();
        return item.Id;
    }

    private Task<HttpResponseMessage> GetInventoryAsync(Guid clubId, string? token) =>
        SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/inventory", token);

    [Fact]
    public async Task GetInventory_WithoutToken_Returns401()
    {
        using var res = await GetInventoryAsync(Guid.NewGuid(), null);

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task GetInventory_AsPlainMember_ReturnsItemsByName_WithAvailableOrBorrowedStatus()
    {
        var admin = await RegisterAndLoginAsync("inventory-admin");
        var member = await RegisterAndLoginAsync("inventory-member");
        var (clubId, code) = await CreateClubAsync(admin);
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code })).Dispose();

        await SeedItemAsync(clubId, "Walkie-talkie");
        await SeedItemAsync(clubId, "Beamer", openLoanBy: member.Id);
        await SeedItemAsync(clubId, "Keys", returnedLoanBy: member.Id);

        using var res = await GetInventoryAsync(clubId, member.Token);

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var items = (await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToList();
        Assert.Equal(new[] { "Beamer", "Keys", "Walkie-talkie" }, items.Select(i => i.GetProperty("name").GetString()));
        Assert.Equal(new[] { "borrowed", "available", "available" }, items.Select(i => i.GetProperty("status").GetString()));
        Assert.Equal("Beamer description", items[0].GetProperty("description").GetString());
    }

    [Fact]
    public async Task GetInventory_EmptyClub_ReturnsEmptyList()
    {
        var admin = await RegisterAndLoginAsync("inventory-empty");
        var (clubId, _) = await CreateClubAsync(admin);

        using var res = await GetInventoryAsync(clubId, admin.Token);

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Empty((await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
    }

    [Fact]
    public async Task GetInventory_OnlyShowsItemsOfThatClub()
    {
        var adminA = await RegisterAndLoginAsync("inventory-a");
        var adminB = await RegisterAndLoginAsync("inventory-b");
        var (clubA, _) = await CreateClubAsync(adminA);
        var (clubB, _) = await CreateClubAsync(adminB);
        await SeedItemAsync(clubA, "Club A drill");
        await SeedItemAsync(clubB, "Club B ladder");

        using var res = await GetInventoryAsync(clubA, adminA.Token);

        var names = (await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().Select(i => i.GetProperty("name").GetString());
        Assert.Equal(new[] { "Club A drill" }, names);
    }

    [Fact]
    public async Task GetInventory_FromAnotherClub_Returns403_WithoutContent()
    {
        var admin = await RegisterAndLoginAsync("inventory-owner");
        var outsider = await RegisterAndLoginAsync("inventory-outsider");
        var (clubId, _) = await CreateClubAsync(admin);
        await SeedItemAsync(clubId, "Secret prototype");

        using var res = await GetInventoryAsync(clubId, outsider.Token);

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.DoesNotContain("Secret prototype", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task GetInventory_UnknownClub_Returns404()
    {
        var admin = await RegisterAndLoginAsync("inventory-unknown");

        using var res = await GetInventoryAsync(Guid.NewGuid(), admin.Token);

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }
}
