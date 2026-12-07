using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>
/// Integration tests for <c>POST /api/clubs/{id}/inventory/{itemId}/return</c> (INC-34).
/// </summary>
public class ReturnInventoryItemEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public ReturnInventoryItemEndpointTests(ApiTestFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record TestMember(Guid Id, string Token, string Email);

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

    /// <summary>A club with an admin, two members and one item, borrowed by the first member.</summary>
    private async Task<(Guid ClubId, Guid ItemId, TestMember Admin, TestMember Borrower, TestMember Other)> CreateBorrowedItemAsync(string prefix)
    {
        var admin = await RegisterAndLoginAsync($"{prefix}-admin");
        var borrower = await RegisterAndLoginAsync($"{prefix}-borrower");
        var other = await RegisterAndLoginAsync($"{prefix}-other");
        using var clubRes = await SendAsync(HttpMethod.Post, "/api/clubs", admin.Token, new { name = "Gear Club" });
        var club = await clubRes.Content.ReadFromJsonAsync<JsonElement>();
        var clubId = Guid.Parse(club.GetProperty("id").GetString()!);
        var code = club.GetProperty("inviteCode").GetString();
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", borrower.Token, new { code })).Dispose();
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", other.Token, new { code })).Dispose();
        using var itemRes = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory", admin.Token, new { name = "Beamer" });
        var itemId = Guid.Parse((await itemRes.Content.ReadFromJsonAsync<JsonElement>())[0].GetProperty("id").GetString()!);
        (await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory/{itemId}/borrow", borrower.Token, new { expectedReturnDate = Day(5) })).EnsureSuccessStatusCode();
        return (clubId, itemId, admin, borrower, other);
    }

    private Task<HttpResponseMessage> ReturnAsync(Guid clubId, Guid itemId, string? token) =>
        SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory/{itemId}/return", token);

    private async Task<JsonElement> GetOnlyItemAsync(Guid clubId, string token)
    {
        using var res = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/inventory", token);
        return Assert.Single((await res.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
    }

    [Fact]
    public async Task Return_ByBorrower_MakesTheItemAvailableForEveryone_AndShowsWhoReturnedIt()
    {
        var (clubId, itemId, admin, borrower, _) = await CreateBorrowedItemAsync("return-own");

        using var res = await ReturnAsync(clubId, itemId, borrower.Token);

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var item = await GetOnlyItemAsync(clubId, admin.Token);
        Assert.Equal("available", item.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, item.GetProperty("currentLoan").ValueKind);
        var lastReturn = item.GetProperty("lastReturn");
        Assert.Equal(borrower.Id.ToString(), lastReturn.GetProperty("borrowerMemberId").GetString());
        Assert.Equal(borrower.Id.ToString(), lastReturn.GetProperty("returnedByMemberId").GetString());
    }

    [Fact]
    public async Task Return_ByClubAdmin_OnBehalfOfTheBorrower_Returns200_AndKeepsTheAdminAsReturner()
    {
        var (clubId, itemId, admin, borrower, _) = await CreateBorrowedItemAsync("return-admin");

        using var res = await ReturnAsync(clubId, itemId, admin.Token);

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var lastReturn = (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("lastReturn");
        Assert.Equal(borrower.Id.ToString(), lastReturn.GetProperty("borrowerMemberId").GetString());
        Assert.Equal(admin.Id.ToString(), lastReturn.GetProperty("returnedByMemberId").GetString());
        Assert.Equal(admin.Email, lastReturn.GetProperty("returnedByDisplayName").GetString());
    }

    [Fact]
    public async Task Return_ByAnotherPlainMember_Returns403_AndTheItemStaysBorrowed()
    {
        var (clubId, itemId, admin, _, other) = await CreateBorrowedItemAsync("return-other");

        using var res = await ReturnAsync(clubId, itemId, other.Token);

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.Equal("borrowed", (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Return_ItemThatIsNotBorrowed_Returns409()
    {
        var (clubId, itemId, _, borrower, _) = await CreateBorrowedItemAsync("return-twice");
        (await ReturnAsync(clubId, itemId, borrower.Token)).Dispose();

        using var res = await ReturnAsync(clubId, itemId, borrower.Token);

        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
    }

    [Fact]
    public async Task Return_FromAnotherClub_Returns403_WithoutLeakingOrChanging()
    {
        var (clubId, itemId, admin, _, _) = await CreateBorrowedItemAsync("return-cross");
        var outsider = await RegisterAndLoginAsync("return-outsider");

        using var res = await ReturnAsync(clubId, itemId, outsider.Token);

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        Assert.DoesNotContain("Beamer", await res.Content.ReadAsStringAsync());
        Assert.Equal("borrowed", (await GetOnlyItemAsync(clubId, admin.Token)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Return_ThenBorrowAgain_ShowsTheNewLoan()
    {
        var (clubId, itemId, admin, borrower, other) = await CreateBorrowedItemAsync("return-again");
        (await ReturnAsync(clubId, itemId, borrower.Token)).Dispose();

        (await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/inventory/{itemId}/borrow", other.Token, new { expectedReturnDate = Day(2) })).EnsureSuccessStatusCode();

        var item = await GetOnlyItemAsync(clubId, admin.Token);
        Assert.Equal("borrowed", item.GetProperty("status").GetString());
        Assert.Equal(other.Id.ToString(), item.GetProperty("currentLoan").GetProperty("borrowerMemberId").GetString());
        Assert.Equal(JsonValueKind.Null, item.GetProperty("lastReturn").ValueKind);
    }

    [Fact]
    public async Task Return_WithoutToken_Returns401()
    {
        using var res = await ReturnAsync(Guid.NewGuid(), Guid.NewGuid(), null);

        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }
}
