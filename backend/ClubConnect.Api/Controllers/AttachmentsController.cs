using ClubConnect.Application.Abstractions;
using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Microsoft.AspNetCore.Mvc;

namespace ClubConnect.Api.Controllers;

/// <summary>
/// Files on tasks and events (INC-109). Members of the club list, add and open them; the member who
/// added a file and Club Admins remove it. 401 without a valid token, 403 for non-members.
/// </summary>
[ApiController]
[Route("api/clubs/{id:guid}")]
public class AttachmentsController(AttachmentUseCases useCases, IJwtTokenService jwtTokenService) : ControllerBase
{
    /// <summary>A little above 10 MB, for the multipart envelope around the file.</summary>
    private const long MaxRequestBytes = Attachment.MaxFileBytes + 1024 * 1024;

    public sealed record AttachmentResponse(
        Guid Id,
        string FileName,
        string ContentType,
        long SizeBytes,
        bool IsImage,
        Guid UploadedByMemberId,
        string UploadedByName,
        DateTimeOffset CreatedAtUtc);

    private static AttachmentResponse Map(AttachmentInfo a) => new(
        a.Id, a.FileName, a.ContentType, a.SizeBytes, AttachmentUseCases.IsImage(a.ContentType), a.UploadedByMemberId, a.UploadedByName, a.CreatedAtUtc);

    /// <summary>The signed-in member, or a 401 result.</summary>
    private (Guid? MemberId, IActionResult? Error) Authenticate()
    {
        var header = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(header) || !header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return (null, Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." }));
        }

        var validation = jwtTokenService.ValidateToken(header["Bearer ".Length..].Trim());
        if (validation.Status == JwtValidationStatus.Expired)
        {
            return (null, Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." }));
        }

        return validation.Status != JwtValidationStatus.Valid || validation.MemberId is null
            ? (null, Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." }))
            : (validation.MemberId, null);
    }

    private IActionResult Failure<T>(AttachmentOutcome<T> outcome) => outcome.Status switch
    {
        AttachmentStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Error }),
        AttachmentStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Error }),
        AttachmentStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Error }),
        _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "attachment_failed", detail = outcome.Error }),
    };

    private async Task<IActionResult> ListAsync(Guid clubId, AttachmentTarget target, CancellationToken ct)
    {
        var (memberId, error) = Authenticate();
        if (error is not null) return error;
        var outcome = await useCases.ListAsync(clubId, memberId!.Value, target, ct).ConfigureAwait(false);
        return outcome.Status == AttachmentStatus.Success ? Ok(outcome.Value!.Select(Map)) : Failure(outcome);
    }

    private async Task<IActionResult> AddAsync(Guid clubId, AttachmentTarget target, IFormFile? file, CancellationToken ct)
    {
        var (memberId, error) = Authenticate();
        if (error is not null) return error;
        if (file is null) return BadRequest(new { error = "invalid_input", detail = "Choose a file to attach." });
        await using var stream = file.OpenReadStream();
        var outcome = await useCases.AddAsync(clubId, memberId!.Value, target, file.FileName, file.Length, stream, ct).ConfigureAwait(false);
        return outcome.Status == AttachmentStatus.Success ? StatusCode(StatusCodes.Status201Created, Map(outcome.Value!)) : Failure(outcome);
    }

    /// <summary>The files on a task, oldest first.</summary>
    [HttpGet("tasks/{taskId:guid}/attachments")]
    public Task<IActionResult> ListTaskAttachments(Guid id, Guid taskId, CancellationToken ct) => ListAsync(id, AttachmentTarget.ForTask(taskId), ct);

    /// <summary>The files on an event, oldest first.</summary>
    [HttpGet("events/{eventId:guid}/attachments")]
    public Task<IActionResult> ListEventAttachments(Guid id, Guid eventId, CancellationToken ct) => ListAsync(id, AttachmentTarget.ForEvent(eventId), ct);

    /// <summary>Adds a file (multipart field "file") to a task. 201 → the file · 400 → too large, not allowed, or 10 files already.</summary>
    [HttpPost("tasks/{taskId:guid}/attachments")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public Task<IActionResult> AddTaskAttachment(Guid id, Guid taskId, IFormFile? file, CancellationToken ct) => AddAsync(id, AttachmentTarget.ForTask(taskId), file, ct);

    /// <summary>Adds a file (multipart field "file") to an event.</summary>
    [HttpPost("events/{eventId:guid}/attachments")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public Task<IActionResult> AddEventAttachment(Guid id, Guid eventId, IFormFile? file, CancellationToken ct) => AddAsync(id, AttachmentTarget.ForEvent(eventId), file, ct);

    /// <summary>
    /// The file itself. Images are shown in the browser, every other type is downloaded. The type is
    /// fixed by the server, the browser may not guess another one, and the response cannot run script.
    /// </summary>
    [HttpGet("attachments/{attachmentId:guid}")]
    public async Task<IActionResult> GetAttachment(Guid id, Guid attachmentId, CancellationToken ct)
    {
        var (memberId, error) = Authenticate();
        if (error is not null) return error;
        var outcome = await useCases.GetFileAsync(id, memberId!.Value, attachmentId, ct).ConfigureAwait(false);
        if (outcome.Status != AttachmentStatus.Success) return Failure(outcome);

        var file = outcome.Value!;
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers["Content-Security-Policy"] = "default-src 'none'; img-src 'self' data:; sandbox";
        Response.Headers.CacheControl = "private, max-age=300";
        return AttachmentUseCases.IsImage(file.ContentType)
            ? File(file.Content, file.ContentType)
            : File(file.Content, file.ContentType, file.FileName);
    }

    /// <summary>Removes a file. 204 → removed · 403 → not the member who added it and not a Club Admin.</summary>
    [HttpDelete("attachments/{attachmentId:guid}")]
    public async Task<IActionResult> DeleteAttachment(Guid id, Guid attachmentId, CancellationToken ct)
    {
        var (memberId, error) = Authenticate();
        if (error is not null) return error;
        var outcome = await useCases.DeleteAsync(id, memberId!.Value, attachmentId, ct).ConfigureAwait(false);
        return outcome.Status == AttachmentStatus.Success ? NoContent() : Failure(outcome);
    }
}
