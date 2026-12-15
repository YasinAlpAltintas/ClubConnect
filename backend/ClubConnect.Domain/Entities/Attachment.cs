namespace ClubConnect.Domain.Entities;

/// <summary>
/// A file attached to a task or an event of a club (INC-109). The content is stored in the
/// database, so it is part of the existing backup. Exactly one of <see cref="TaskId"/> and
/// <see cref="EventId"/> is set.
/// </summary>
public class Attachment
{
    /// <summary>Largest file that can be attached: 10 MB.</summary>
    public const int MaxFileBytes = 10 * 1024 * 1024;

    /// <summary>Most files on one task or event.</summary>
    public const int MaxPerItem = 10;

    public const int MaxFileNameLength = 255;

    public Guid Id { get; init; } = Guid.NewGuid();

    public Guid ClubId { get; set; }

    public Guid? TaskId { get; set; }
    public ClubTask? Task { get; set; }

    public Guid? EventId { get; set; }
    public ClubEvent? Event { get; set; }

    /// <summary>The name the file had when it was added, without any folder.</summary>
    public string FileName { get; set; } = string.Empty;

    /// <summary>Media type derived from the extension (never taken from the browser).</summary>
    public string ContentType { get; set; } = "application/octet-stream";

    public long SizeBytes { get; set; }

    public byte[] Content { get; set; } = [];

    public Guid UploadedByMemberId { get; set; }
    public Member? UploadedBy { get; set; }

    public DateTimeOffset CreatedAtUtc { get; init; } = DateTimeOffset.UtcNow;
}
