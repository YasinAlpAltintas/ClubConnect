using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

public enum AttachmentStatus { Success, InvalidInput, Forbidden, NotFound }

/// <summary>Result of an attachment action (INC-109).</summary>
public sealed record AttachmentOutcome<T>(AttachmentStatus Status, T? Value, string? Error)
{
    public static AttachmentOutcome<T> Ok(T value) => new(AttachmentStatus.Success, value, null);
    public static AttachmentOutcome<T> Invalid(string error) => new(AttachmentStatus.InvalidInput, default, error);
    public static AttachmentOutcome<T> Forbidden(string error = "Only members of the club can do this.") => new(AttachmentStatus.Forbidden, default, error);
    public static AttachmentOutcome<T> NotFound(string error) => new(AttachmentStatus.NotFound, default, error);
}

/// <summary>What a file is attached to: one task or one event of the club.</summary>
public sealed record AttachmentTarget(Guid? TaskId, Guid? EventId)
{
    public static AttachmentTarget ForTask(Guid taskId) => new(taskId, null);
    public static AttachmentTarget ForEvent(Guid eventId) => new(null, eventId);
}

/// <summary>
/// Files on tasks and events (INC-109). Every member of the club can list, add and open them; the
/// member who added a file and Club Admins can remove it. Membership is checked before the task or
/// event is looked up, so outsiders cannot learn what exists. Only known, harmless file types are
/// accepted, and their media type comes from the extension, never from the browser.
/// </summary>
public class AttachmentUseCases(IClubRepository clubs, IAttachmentRepository attachments)
{
    /// <summary>Allowed extensions and the media type they are stored and served with.</summary>
    public static readonly IReadOnlyDictionary<string, string> AllowedTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".gif"] = "image/gif",
        [".webp"] = "image/webp",
        [".pdf"] = "application/pdf",
        [".txt"] = "text/plain",
        [".csv"] = "text/csv",
        [".doc"] = "application/msword",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".xls"] = "application/vnd.ms-excel",
        [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        [".ppt"] = "application/vnd.ms-powerpoint",
        [".pptx"] = "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        [".odt"] = "application/vnd.oasis.opendocument.text",
        [".ods"] = "application/vnd.oasis.opendocument.spreadsheet",
        [".odp"] = "application/vnd.oasis.opendocument.presentation",
    };

    public static bool IsImage(string contentType) => contentType.StartsWith("image/", StringComparison.Ordinal);

    private async Task<string?> CheckAccessAsync(Guid clubId, Guid memberId, CancellationToken ct)
    {
        if (clubId == Guid.Empty || memberId == Guid.Empty) return "invalid";
        var club = await clubs.GetByIdAsync(clubId, ct).ConfigureAwait(false);
        if (club is null) return "club";
        var member = await clubs.GetClubMemberAsync(clubId, memberId, ct).ConfigureAwait(false);
        return member is null ? "forbidden" : null;
    }

    private async Task<bool> TargetExistsAsync(Guid clubId, AttachmentTarget target, CancellationToken ct)
    {
        if ((target.TaskId is null) == (target.EventId is null)) return false;
        return target.TaskId is { } taskId
            ? await clubs.GetTaskByIdAsync(clubId, taskId, ct).ConfigureAwait(false) is not null
            : await clubs.GetEventByIdAsync(clubId, target.EventId!.Value, ct).ConfigureAwait(false) is not null;
    }

    private static AttachmentOutcome<T> AccessFailure<T>(string failure) => failure switch
    {
        "invalid" => AttachmentOutcome<T>.Invalid("Club and member IDs must be valid non-empty GUIDs."),
        "club" => AttachmentOutcome<T>.NotFound("Club not found."),
        _ => AttachmentOutcome<T>.Forbidden(),
    };

    public async Task<AttachmentOutcome<IReadOnlyList<AttachmentInfo>>> ListAsync(
        Guid clubId, Guid memberId, AttachmentTarget target, CancellationToken ct = default)
    {
        if (await CheckAccessAsync(clubId, memberId, ct).ConfigureAwait(false) is { } failure) return AccessFailure<IReadOnlyList<AttachmentInfo>>(failure);
        if (!await TargetExistsAsync(clubId, target, ct).ConfigureAwait(false)) return AttachmentOutcome<IReadOnlyList<AttachmentInfo>>.NotFound("Task or event not found.");
        return AttachmentOutcome<IReadOnlyList<AttachmentInfo>>.Ok(await attachments.ListAsync(clubId, target.TaskId, target.EventId, ct).ConfigureAwait(false));
    }

    public async Task<AttachmentOutcome<AttachmentInfo>> AddAsync(
        Guid clubId, Guid memberId, AttachmentTarget target, string? fileName, long length, Stream content, CancellationToken ct = default)
    {
        if (await CheckAccessAsync(clubId, memberId, ct).ConfigureAwait(false) is { } failure) return AccessFailure<AttachmentInfo>(failure);
        if (!await TargetExistsAsync(clubId, target, ct).ConfigureAwait(false)) return AttachmentOutcome<AttachmentInfo>.NotFound("Task or event not found.");

        // Keep only the file's own name (no folders), without control characters.
        var name = Path.GetFileName((fileName ?? string.Empty).Replace('\\', '/'));
        name = new string(name.Where(c => !char.IsControl(c)).ToArray()).Trim();
        if (name.Length == 0) return AttachmentOutcome<AttachmentInfo>.Invalid("The file needs a name.");
        if (name.Length > Attachment.MaxFileNameLength) return AttachmentOutcome<AttachmentInfo>.Invalid($"The file name cannot be longer than {Attachment.MaxFileNameLength} characters.");
        if (!AllowedTypes.TryGetValue(Path.GetExtension(name), out var contentType))
            return AttachmentOutcome<AttachmentInfo>.Invalid("This type of file cannot be attached. Use an image, a PDF, an Office or OpenDocument file, or a text or CSV file.");
        if (length <= 0) return AttachmentOutcome<AttachmentInfo>.Invalid("The file is empty.");
        if (length > Attachment.MaxFileBytes) return AttachmentOutcome<AttachmentInfo>.Invalid("The file is larger than 10 MB.");

        var count = await attachments.CountAsync(clubId, target.TaskId, target.EventId, ct).ConfigureAwait(false);
        if (count >= Attachment.MaxPerItem) return AttachmentOutcome<AttachmentInfo>.Invalid($"A task or event can have at most {Attachment.MaxPerItem} files.");

        using var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct).ConfigureAwait(false);
        if (buffer.Length == 0) return AttachmentOutcome<AttachmentInfo>.Invalid("The file is empty.");
        if (buffer.Length > Attachment.MaxFileBytes) return AttachmentOutcome<AttachmentInfo>.Invalid("The file is larger than 10 MB.");

        var saved = await attachments.AddAsync(new Attachment
        {
            ClubId = clubId,
            TaskId = target.TaskId,
            EventId = target.EventId,
            FileName = name,
            ContentType = contentType,
            SizeBytes = buffer.Length,
            Content = buffer.ToArray(),
            UploadedByMemberId = memberId,
        }, ct).ConfigureAwait(false);
        return AttachmentOutcome<AttachmentInfo>.Ok(saved);
    }

    public async Task<AttachmentOutcome<Attachment>> GetFileAsync(Guid clubId, Guid memberId, Guid attachmentId, CancellationToken ct = default)
    {
        if (await CheckAccessAsync(clubId, memberId, ct).ConfigureAwait(false) is { } failure) return AccessFailure<Attachment>(failure);
        var file = await attachments.GetWithContentAsync(clubId, attachmentId, ct).ConfigureAwait(false);
        return file is null ? AttachmentOutcome<Attachment>.NotFound("File not found.") : AttachmentOutcome<Attachment>.Ok(file);
    }

    public async Task<AttachmentOutcome<bool>> DeleteAsync(Guid clubId, Guid memberId, Guid attachmentId, CancellationToken ct = default)
    {
        if (await CheckAccessAsync(clubId, memberId, ct).ConfigureAwait(false) is { } failure) return AccessFailure<bool>(failure);
        var info = await attachments.GetInfoAsync(clubId, attachmentId, ct).ConfigureAwait(false);
        if (info is null) return AttachmentOutcome<bool>.NotFound("File not found.");
        if (info.UploadedByMemberId != memberId && !await clubs.IsClubAdminAsync(clubId, memberId, ct).ConfigureAwait(false))
            return AttachmentOutcome<bool>.Forbidden("Only the member who added the file, or a Club Admin, can remove it.");
        await attachments.DeleteAsync(clubId, attachmentId, ct).ConfigureAwait(false);
        return AttachmentOutcome<bool>.Ok(true);
    }
}
