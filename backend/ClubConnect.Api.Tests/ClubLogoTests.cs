using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClubConnect.Domain.Entities;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-73: a club's logo or photo.</summary>
public class ClubLogoTypeTests
{
    [Fact]
    public void PngJpegAndWebp_AreRecognisedFromTheContent()
    {
        Assert.Equal("image/png", ClubLogo.DetectContentType(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0 }));
        Assert.Equal("image/jpeg", ClubLogo.DetectContentType(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 }));
        Assert.Equal("image/webp", ClubLogo.DetectContentType("RIFF\0\0\0\0WEBPVP8 "u8.ToArray()));
        Assert.Null(ClubLogo.DetectContentType("<svg onload=alert(1)>"u8.ToArray()));
        Assert.Null(ClubLogo.DetectContentType("GIF89a"u8.ToArray()));
    }
}

public class ClubLogoEndpointTests : IClassFixture<ApiTestFixture>
{
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3, 4];
    private readonly ApiTestFixture _fixture;

    public ClubLogoEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private async Task<string> RegisterAndLoginAsync()
    {
        var email = $"logo-{Guid.NewGuid():N}@example.com";
        const string password = "ValidPass123!";
        (await _fixture.Client.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        var body = await (await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email, password })).Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("token").GetString()!;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string token, HttpContent? content = null)
    {
        using var req = new HttpRequestMessage(method, url) { Content = content };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(req);
    }

    private static MultipartFormDataContent Picture(byte[] bytes, string name = "logo.png")
    {
        var form = new MultipartFormDataContent();
        form.Add(new ByteArrayContent(bytes), "file", name);
        return form;
    }

    [Fact]
    public async Task AnAdminSetsAndRemovesTheLogo_MembersSeeIt_OutsidersDoNot()
    {
        var admin = await RegisterAndLoginAsync();
        using var created = await SendAsync(HttpMethod.Post, "/api/clubs", admin, JsonContent.Create(new { name = $"Logo {Guid.NewGuid():N}"[..14] }));
        var club = await created.Content.ReadFromJsonAsync<JsonElement>();
        var clubId = club.GetProperty("id").GetString();
        var member = await RegisterAndLoginAsync();
        (await SendAsync(HttpMethod.Post, "/api/clubs/join", member, JsonContent.Create(new { code = club.GetProperty("inviteCode").GetString() }))).EnsureSuccessStatusCode();

        using var none = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/logo", member);
        Assert.Equal(HttpStatusCode.NotFound, none.StatusCode);

        using var byMember = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/logo", member, Picture(Png));
        Assert.Equal(HttpStatusCode.Forbidden, byMember.StatusCode);

        using var svg = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/logo", admin, Picture("<svg/>"u8.ToArray(), "logo.png"));
        Assert.Equal(HttpStatusCode.BadRequest, svg.StatusCode);

        using var tooBig = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/logo", admin, Picture([.. Png, .. new byte[ClubLogo.MaxBytes]]));
        Assert.Equal(HttpStatusCode.BadRequest, tooBig.StatusCode);

        using var saved = await SendAsync(HttpMethod.Put, $"/api/clubs/{clubId}/logo", admin, Picture(Png));
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var version = (await saved.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("logoVersion").GetString();

        using var mine = await SendAsync(HttpMethod.Get, "/api/auth/me/clubs", member);
        var list = await mine.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Contains(list.EnumerateArray(), c => c.GetProperty("id").GetString() == clubId && c.GetProperty("logoVersion").GetString() == version);

        using var image = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/logo", member);
        Assert.Equal("image/png", image.Content.Headers.ContentType!.MediaType);
        Assert.Equal(Png, await image.Content.ReadAsByteArrayAsync());

        var outsider = await RegisterAndLoginAsync();
        using var hidden = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/logo", outsider);
        Assert.Equal(HttpStatusCode.Forbidden, hidden.StatusCode);

        using var removed = await SendAsync(HttpMethod.Delete, $"/api/clubs/{clubId}/logo", admin);
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        using var club2 = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}", admin);
        Assert.Equal(JsonValueKind.Null, (await club2.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("logoVersion").ValueKind);
    }
}
