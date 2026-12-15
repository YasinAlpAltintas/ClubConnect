using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using ClubConnect.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ClubConnect.Infrastructure.Repositories;

/// <summary>EF Core storage of attachments (INC-109). Lists never load the file content.</summary>
public class AttachmentRepository(ClubConnectDbContext context) : IAttachmentRepository
{
    private IQueryable<Attachment> ForItem(Guid clubId, Guid? taskId, Guid? eventId) =>
        context.Attachments.Where(a => a.ClubId == clubId && a.TaskId == taskId && a.EventId == eventId);

    private static IQueryable<AttachmentInfo> AsInfo(IQueryable<Attachment> query) =>
        query.Select(a => new AttachmentInfo(
            a.Id,
            a.ClubId,
            a.TaskId,
            a.EventId,
            a.FileName,
            a.ContentType,
            a.SizeBytes,
            a.UploadedByMemberId,
            a.UploadedBy == null ? string.Empty : (a.UploadedBy.DisplayName != "" ? a.UploadedBy.DisplayName : a.UploadedBy.Email),
            a.CreatedAtUtc));

    public async Task<IReadOnlyList<AttachmentInfo>> ListAsync(Guid clubId, Guid? taskId, Guid? eventId, CancellationToken cancellationToken) =>
        await AsInfo(ForItem(clubId, taskId, eventId).OrderBy(a => a.CreatedAtUtc)).ToListAsync(cancellationToken).ConfigureAwait(false);

    public Task<int> CountAsync(Guid clubId, Guid? taskId, Guid? eventId, CancellationToken cancellationToken) =>
        ForItem(clubId, taskId, eventId).CountAsync(cancellationToken);

    public async Task<AttachmentInfo> AddAsync(Attachment attachment, CancellationToken cancellationToken)
    {
        context.Attachments.Add(attachment);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return (await GetInfoAsync(attachment.ClubId, attachment.Id, cancellationToken).ConfigureAwait(false))!;
    }

    public Task<AttachmentInfo?> GetInfoAsync(Guid clubId, Guid attachmentId, CancellationToken cancellationToken) =>
        AsInfo(context.Attachments.Where(a => a.ClubId == clubId && a.Id == attachmentId)).FirstOrDefaultAsync(cancellationToken);

    public Task<Attachment?> GetWithContentAsync(Guid clubId, Guid attachmentId, CancellationToken cancellationToken) =>
        context.Attachments.AsNoTracking().FirstOrDefaultAsync(a => a.ClubId == clubId && a.Id == attachmentId, cancellationToken);

    public async Task<bool> DeleteAsync(Guid clubId, Guid attachmentId, CancellationToken cancellationToken)
    {
        // Loaded first (not a bulk delete), so it also works with the in-memory test database.
        var attachment = await context.Attachments
            .FirstOrDefaultAsync(a => a.ClubId == clubId && a.Id == attachmentId, cancellationToken)
            .ConfigureAwait(false);
        if (attachment is null) return false;
        context.Attachments.Remove(attachment);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        return true;
    }
}
