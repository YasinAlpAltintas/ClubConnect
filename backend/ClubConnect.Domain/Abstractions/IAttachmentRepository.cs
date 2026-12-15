using ClubConnect.Domain.Entities;

namespace ClubConnect.Domain.Abstractions;

/// <summary>An attachment without its content, for lists (INC-109).</summary>
public sealed record AttachmentInfo(
    Guid Id,
    Guid ClubId,
    Guid? TaskId,
    Guid? EventId,
    string FileName,
    string ContentType,
    long SizeBytes,
    Guid UploadedByMemberId,
    string UploadedByName,
    DateTimeOffset CreatedAtUtc);

/// <summary>Storage of files attached to tasks and events (INC-109).</summary>
public interface IAttachmentRepository
{
    /// <summary>The attachments of one task or one event, oldest first, without content.</summary>
    Task<IReadOnlyList<AttachmentInfo>> ListAsync(Guid clubId, Guid? taskId, Guid? eventId, CancellationToken cancellationToken);

    Task<int> CountAsync(Guid clubId, Guid? taskId, Guid? eventId, CancellationToken cancellationToken);

    Task<AttachmentInfo> AddAsync(Attachment attachment, CancellationToken cancellationToken);

    /// <summary>One attachment of the club, without content; null when it does not exist in this club.</summary>
    Task<AttachmentInfo?> GetInfoAsync(Guid clubId, Guid attachmentId, CancellationToken cancellationToken);

    /// <summary>One attachment of the club with its content; null when it does not exist in this club.</summary>
    Task<Attachment?> GetWithContentAsync(Guid clubId, Guid attachmentId, CancellationToken cancellationToken);

    Task<bool> DeleteAsync(Guid clubId, Guid attachmentId, CancellationToken cancellationToken);
}
