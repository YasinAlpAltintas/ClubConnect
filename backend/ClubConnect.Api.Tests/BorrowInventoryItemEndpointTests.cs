using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>POST /api/clubs/{id}/inventory/{itemId}/borrow</c> (INC-43 borrow, INC-44 return date).
/// </summary>
public class BorrowInventoryItemEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public BorrowInventoryItemEndpointTests(ApiTestFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record TestMember(Guid Id, string Token, string Email = "");

    private static string Day(int daysFromToday) =>
        DateOnly.FromDateTime(DateTime.UtcNow.AddDays(daysFromToday)).ToString("yyyy-MM-dd");

    private async Task<TestMember> RegisterAndLoginAsync(string prefix)
    {
        var email = $"{prefix}-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        var loginRes = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password });
        loginRes.EnsureSuccessStatusCode();
        var body = await loginRes.Content.ReadFromJsonAsync<JsonElement>();
        return new TestMember(Guid.Parse(body.GetProperty("memberId").GetString()!), body.GetProperty("token").GetString()!, email);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token, object? body = null)
    {
        using var req = new HttpRequestMessage(method, url);
        if (body is not null) req.Content = JsonContent.Create(body);
        if (token is not null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    /// <summary>A club with an admin, a joined member and one item.</summary>
    private async Task<(Guid ClubId, Guid ItemId, TestMember Admin, TestMember Member)> CreateClubWithItemAsync(string prefix)
    {
        var admin = await RegisterAndLoginAsync($"{prefix}-admin");
        var member = await RegisterAndLoginAsync($"{prefix}-member");
        using var clubRes = await SendAsync(HttpMethod.Post, "/api/clubs", admin.Token, new { name = "Gear Club" });
        var club = await clubRes.Content.ReadFromJsonAsync<JsonElement>();
        var clubId = Guid.Parse(club.GetProperty("id").GetString()!);
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", member.Token, new { code = club.GetProperty("inviteCode").GetString() })).Dispose();
        using var itemRes = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin.Token, new { name = "Beamer" });
        var item = (await itemRes.Content.ReadFromJsonAsync<JsonElement>())[0];
        return (clubId, Guid.Parse(item.GetProperty("id").GetString()!), admin, member);
    }

    private Task<HttpResponseMessage> BorrowAsync(Guid clubId, Guid itemId, string? token, string? returnDate) =>
        SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory/{itemId}/borrow", token, new { expectedReturnDate = returnDate });

    private async Task<JsonElement> GetOnlyItemAsync(Guid clubId, string token)
    {
        using var res = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/inventory", token);
        return Assert.Single((await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
    }

    [Fact]
    public async Task Borrow_AsMember_Returns200_AndEveryoneSeesTheItemBorrowedUnderTheirName()
    {
        var (clubId, itemId, admin, member) = await CreateClubWithItemAsync("borrow-ok");

        using var res = await BorrowAsync(clubId, itemId, member.Token, Day(7));

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var borrowed = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("borrowed", borrowed.GetProperty("status").GetString());

        // The admin (another member) sees the new status, the borrower and the return date.
        var item = await GetOnlyItemAsync(clubId, admin.Token);
        Assert.Equal("borrowed", item.GetProperty("status").GetString());
        var loan = item.GetProperty("currentLoan");
        Assert.Equal(member.Id.ToString(), loan.GetProperty("borrowerMemberId").GetString());
        Assert.Equal(Day(7), loan.GetProperty("expectedReturnDate").GetString());
    }

    [Fact]
    public async Task Borrow_AvailableItem_HasNoCurrentLoan()
    {
        var (clubId, _, admin, _) = await CreateClubWithItemAsync("borrow-none");

        var item = await GetOnlyItemAsync(clubId, admin.Token);

        Assert.Equal(JsonValueKind.Null, item.GetProperty("currentLoan").ValueKind);
    }

    [Fact]
    public async Task Borrow_AlreadyBorrowedItem_Returns409_AndKeepsTheFirstBorrower()
    {
        var (clubId, itemId, admin, member) = await CreateClubWithItemAsync("borrow-twice");
        (await BorrowAsync(clubId, itemId, member.Token, Day(3))).Dispose();

        using var res = await BorrowAsync(clubId, itemId, admin.Token, Day(5));

        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        var loan = (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("currentLoan");
        Assert.Equal(member.Id.ToString(), loan.GetProperty("borrowerMemberId").GetString());
        Assert.Equal(Day(3), loan.GetProperty("expectedReturnDate").GetString());
    }

    [Fact]
    public async Task Borrow_WithPastOrMissingReturnDate_Returns400_AndTheItemStaysAvailable()
    {
        var (clubId, itemId, admin, member) = await CreateClubWithItemAsync("borrow-past");

        using var past = await BorrowAsync(clubId, itemId, member.Token, Day(-3));
        using var missing = await BorrowAsync(clubId, itemId, member.Token, null);

        Assert.Equal(HttpStatusCode.BadRequest, past.StatusCode);
        Assert.Contains("cannot be in the past", await past.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, missing.StatusCode);
        Assert.Equal("available", (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Borrow_FromAnotherClub_Returns403_AndTheItemStaysAvailable()
    {
        var (clubId, itemId, admin, _) = await CreateClubWithItemAsync("borrow-cross");
        var outsider = await RegisterAndLoginAsync("borrow-outsider");

        using var res = await BorrowAsync(clubId, itemId, outsider.Token, Day(2));

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Equal("available", (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Borrow_ItemOfAnotherClub_Returns404()
    {
        var (clubA, _, adminA, _) = await CreateClubWithItemAsync("borrow-club-a");
        var (_, itemOfB, _, _) = await CreateClubWithItemAsync("borrow-club-b");

        using var res = await BorrowAsync(clubA, itemOfB, adminA.Token, Day(2));

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task Borrow_WithoutToken_Returns401()
    {
        using var res = await BorrowAsync(Guid.NewGuid(), Guid.NewGuid(), null, Day(1));

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Inventory_ShowsTheBorrowersName_OrTheirEmailWithoutAName_INC42()
    {
        var (clubId, itemId, admin, member) = await CreateClubWithItemAsync("borrower-name");
        (await BorrowAsync(clubId, itemId, member.Token, Day(2))).Dispose();

        var withoutName = (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("currentLoan");
        Assert.Equal(member.Email, withoutName.GetProperty("borrowerDisplayName").GetString());

        (await SendAsync(HttpMethod.Patch, "/api/auth/me", member.Token, new { displayName = "Sara Peeters" })).Dispose();

        var withName = (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("currentLoan");
        Assert.Equal("Sara Peeters", withName.GetProperty("borrowerDisplayName").GetString());
    }

    [Fact]
    public async Task Borrow_RespectsTheItemsLoanRules_INC92()
    {
        var (clubId, _, admin, member) = await CreateClubWithItemAsync("borrow-rules");
        using var weekRes = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin.Token, new { name = "Drill", maxLoanDays = 7 });
        var weekItem = Guid.Parse((await weekRes.Content.ReadFromJsonAsync<JsonElement>())[0].GetProperty("id").GetString()!);
        using var staysRes = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin.Token, new { name = "Piano", canBeBorrowed = false });
        var staysItem = Guid.Parse((await staysRes.Content.ReadFromJsonAsync<JsonElement>())[0].GetProperty("id").GetString()!);

        using var tooLong = await BorrowAsync(clubId, weekItem, member.Token, Day(9));
        using var stays = await BorrowAsync(clubId, staysItem, member.Token, Day(1));
        using var ok = await BorrowAsync(clubId, weekItem, member.Token, Day(7));

        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Contains("at most 7 days", await tooLong.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, stays.StatusCode);
        Assert.Contains("stays at the club", await stays.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
    }
}
