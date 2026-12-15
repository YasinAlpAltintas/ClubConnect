using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-109: files on tasks and events.</summary>
public class AttachmentUseCaseTests
{
    private readonly Mock<IClubRepository> _clubs = new();
    private readonly Mock<IAttachmentRepository> _files = new();
    private readonly Guid _clubId = Guid.NewGuid();
    private readonly Guid _memberId = Guid.NewGuid();
    private readonly Guid _adminId = Guid.NewGuid();
    private readonly Guid _outsiderId = Guid.NewGuid();
    private readonly Guid _taskId = Guid.NewGuid();
    private Attachment? _saved;

    public AttachmentUseCaseTests()
    {
        _clubs.Setup(r => r.GetByIdAsync(_clubId, It.IsAny<CancellationToken>())).ReturnsAsync(new Club { Id = _clubId, Name = "Robotics" });
        foreach (var id in new[] { _memberId, _adminId })
        {
            _clubs.Setup(r => r.GetClubMemberAsync(_clubId, id, It.IsAny<CancellationToken>()))
                .ReturnsAsync(new ClubMemberDetail(id, "Name", "x@y.be", id == _adminId ? "Club Admin" : "Club Member", DateTimeOffset.UtcNow));
        }
        _clubs.Setup(r => r.IsClubAdminAsync(_clubId, _adminId, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _clubs.Setup(r => r.GetTaskByIdAsync(_clubId, _taskId, It.IsAny<CancellationToken>())).ReturnsAsync(new ClubTask { Id = _taskId, ClubId = _clubId, Title = "T" });
        _files.Setup(r => r.AddAsync(It.IsAny<Attachment>(), It.IsAny<CancellationToken>()))
            .Callback((Attachment a, CancellationToken _) => _saved = a)
            .ReturnsAsync((Attachment a, CancellationToken _) => Info(a.Id, a.UploadedByMemberId, a.FileName, a.ContentType));
    }

    private AttachmentInfo Info(Guid id, Guid by, string name = "a.pdf", string type = "application/pdf") =>
        new(id, _clubId, _taskId, null, name, type, 3, by, "Name", DateTimeOffset.UtcNow);

    private AttachmentUseCases UseCases => new(_clubs.Object, _files.Object);

    private Task<AttachmentOutcome<AttachmentInfo>> Add(string name, long length = 3, Guid? by = null) =>
        UseCases.AddAsync(_clubId, by ?? _memberId, AttachmentTarget.ForTask(_taskId), name, length, new MemoryStream(new byte[] { 1, 2, 3 }));

    [Fact]
    public async Task AMember_AddsAFile_NamedWithoutFolders_AndTypedFromItsExtension()
    {
        var outcome = await Add(@"C:\Users\sara\Desktop\Poster draft.PNG");
        Assert.Equal(AttachmentStatus.Success, outcome.Status);
        Assert.Equal("Poster draft.PNG", _saved!.FileName);
        Assert.Equal("image/png", _saved.ContentType);
        Assert.Equal(3, _saved.SizeBytes);
        Assert.Equal(_taskId, _saved.TaskId);
        Assert.Null(_saved.EventId);
    }

    [Theory]
    [InlineData("page.html")]
    [InlineData("logo.svg")]
    [InlineData("setup.exe")]
    [InlineData("script.js")]
    [InlineData("noextension")]
    public async Task UnsafeOrUnknownTypes_AreRefused(string name)
    {
        var outcome = await Add(name);
        Assert.Equal(AttachmentStatus.InvalidInput, outcome.Status);
        Assert.Contains("cannot be attached", outcome.Error);
    }

    [Fact]
    public async Task AFileOver10MB_IsRefused()
    {
        var outcome = await Add("big.pdf", Attachment.MaxFileBytes + 1);
        Assert.Equal(AttachmentStatus.InvalidInput, outcome.Status);
        Assert.Contains("10 MB", outcome.Error);
    }

    [Fact]
    public async Task AnEleventhFile_IsRefused()
    {
        _files.Setup(r => r.CountAsync(_clubId, _taskId, null, It.IsAny<CancellationToken>())).ReturnsAsync(Attachment.MaxPerItem);
        var outcome = await Add("one-more.pdf");
        Assert.Equal(AttachmentStatus.InvalidInput, outcome.Status);
        Assert.Contains("at most 10", outcome.Error);
    }

    [Fact]
    public async Task SomeoneOutsideTheClub_CannotListOrAdd_AndLearnsNothingAboutTheTask()
    {
        var list = await UseCases.ListAsync(_clubId, _outsiderId, AttachmentTarget.ForTask(Guid.NewGuid()));
        Assert.Equal(AttachmentStatus.Forbidden, list.Status);
        Assert.Equal(AttachmentStatus.Forbidden, (await Add("a.pdf", by: _outsiderId)).Status);
        _clubs.Verify(r => r.GetTaskByIdAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task OnlyTheUploaderOrAnAdmin_CanRemoveAFile()
    {
        var fileId = Guid.NewGuid();
        _files.Setup(r => r.GetInfoAsync(_clubId, fileId, It.IsAny<CancellationToken>())).ReturnsAsync(Info(fileId, by: _adminId));

        Assert.Equal(AttachmentStatus.Forbidden, (await UseCases.DeleteAsync(_clubId, _memberId, fileId)).Status);
        Assert.Equal(AttachmentStatus.Success, (await UseCases.DeleteAsync(_clubId, _adminId, fileId)).Status);
        _files.Verify(r => r.DeleteAsync(_clubId, fileId, It.IsAny<CancellationToken>()), Times.Once);
    }
}

public class AttachmentEndpointTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public AttachmentEndpointTests(ApiTestFixture fixture) => _fixture = fixture;

    private async Task<string> RegisterAndLoginAsync()
    {
        var email = $"attach-{Guid.NewGuid():N}@example.com";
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

    private static MultipartFormDataContent FileContent(string name, byte[] bytes)
    {
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        form.Add(file, "file", name);
        return form;
    }

    [Fact]
    public async Task FilesOnATask_CanBeAddedListedOpenedAndRemoved_OnlyByTheClub()
    {
        var admin = await RegisterAndLoginAsync();
        using var clubRes = await SendAsync(HttpMethod.Post, "/api/clubs", admin, JsonContent.Create(new { name = $"Club {Guid.NewGuid():N}" }));
        var club = await clubRes.Content.ReadFromJsonAsync<JsonElement>();
        var clubId = club.GetProperty("id").GetString();
        using var taskRes = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks", admin, JsonContent.Create(new { title = "Posters" }));
        var taskId = (await taskRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();

        var png = new byte[] { 0x89, 0x50, 0x4E, 0x47, 1, 2, 3 };
        using var added = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks/{taskId}/attachments", admin, FileContent("draft.png", png));
        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var file = await added.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("draft.png", file.GetProperty("fileName").GetString());
        Assert.True(file.GetProperty("isImage").GetBoolean());
        Assert.Equal(png.Length, file.GetProperty("sizeBytes").GetInt64());

        using var pdfAdded = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks/{taskId}/attachments", admin, FileContent("quote.pdf", [1, 2, 3]));
        var pdfId = (await pdfAdded.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();

        using var refused = await SendAsync(HttpMethod.Post, $"/api/clubs/{clubId}/tasks/{taskId}/attachments", admin, FileContent("evil.html", [1]));
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);

        using var list = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/tasks/{taskId}/attachments", admin);
        Assert.Equal(2, (await list.Content.ReadFromJsonAsync<JsonElement>()).GetArrayLength());

        using var image = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/attachments/{file.GetProperty("id").GetString()}", admin);
        Assert.Equal("image/png", image.Content.Headers.ContentType!.MediaType);
        Assert.Equal(png, await image.Content.ReadAsByteArrayAsync());
        Assert.Equal("nosniff", image.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Null(image.Content.Headers.ContentDisposition);

        using var pdf = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/attachments/{pdfId}", admin);
        Assert.Equal("attachment", pdf.Content.Headers.ContentDisposition!.DispositionType);

        var outsider = await RegisterAndLoginAsync();
        using var forbidden = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/attachments/{pdfId}", outsider);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
        using var noToken = await _fixture.Client.GetAsync($"/api/clubs/{clubId}/tasks/{taskId}/attachments");
        Assert.Equal(HttpStatusCode.Unauthorized, noToken.StatusCode);

        using var removed = await SendAsync(HttpMethod.Delete, $"/api/clubs/{clubId}/attachments/{pdfId}", admin);
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        using var after = await SendAsync(HttpMethod.Get, $"/api/clubs/{clubId}/tasks/{taskId}/attachments", admin);
        Assert.Equal(1, (await after.Content.ReadFromJsonAsync<JsonElement>()).GetArrayLength());
    }
}
