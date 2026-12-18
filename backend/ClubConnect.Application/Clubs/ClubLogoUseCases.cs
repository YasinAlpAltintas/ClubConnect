using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

public enum ClubLogoStatus { Success, InvalidInput, Forbidden, NotFound }

public sealed record ClubLogoOutcome(ClubLogoStatus Status, ClubLogo? Logo, string? Error);

/// <summary>
/// The logo or a photo of the place of a club (INC-73). Members of the club can see it; only Club
/// Admins can set, replace or remove it. Only PNG, JPEG and WebP, recognised from the content, at
/// most 1 MB (the browser compresses the picture before it is sent).
/// </summary>
public class ClubLogoUseCases(IClubRepository clubs)
{
    private async Task<ClubLogoOutcome?> CheckAsync(Guid clubId, Guid memberId, bool adminOnly, CancellationToken ct)
    {
        if (await clubs.GetByIdAsync(clubId, ct).ConfigureAwait(false) is null)
            return new(ClubLogoStatus.NotFound, null, "Club not found.");
        var allowed = adminOnly
            ? await clubs.IsClubAdminAsync(clubId, memberId, ct).ConfigureAwait(false)
            : await clubs.GetClubMemberAsync(clubId, memberId, ct).ConfigureAwait(false) is not null;
        return allowed ? null : new(ClubLogoStatus.Forbidden, null, adminOnly ? "Only Club Admins can change the club's logo." : "Only members of the club can see its logo.");
    }

    public async Task<ClubLogoOutcome> GetAsync(Guid clubId, Guid memberId, CancellationToken ct = default)
    {
        if (await CheckAsync(clubId, memberId, adminOnly: false, ct).ConfigureAwait(false) is { } failure) return failure;
        var logo = await clubs.GetLogoAsync(clubId, ct).ConfigureAwait(false);
        return logo is null ? new(ClubLogoStatus.NotFound, null, "This club has no logo.") : new(ClubLogoStatus.Success, logo, null);
    }

    public async Task<ClubLogoOutcome> SaveAsync(Guid clubId, Guid memberId, Stream content, CancellationToken ct = default)
    {
        if (await CheckAsync(clubId, memberId, adminOnly: true, ct).ConfigureAwait(false) is { } failure) return failure;

        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        int read;
        while ((read = await content.ReadAsync(chunk, ct).ConfigureAwait(false)) > 0)
        {
            buffer.Write(chunk, 0, read);
            if (buffer.Length > ClubLogo.MaxBytes)
                return new(ClubLogoStatus.InvalidInput, null, "The picture is larger than 1 MB.");
        }

        if (buffer.Length == 0) return new(ClubLogoStatus.InvalidInput, null, "Choose a picture.");
        var bytes = buffer.ToArray();
        var type = ClubLogo.DetectContentType(bytes);
        if (type is null) return new(ClubLogoStatus.InvalidInput, null, "Use a PNG, JPG or WebP picture.");

        var saved = await clubs.SaveLogoAsync(clubId, bytes, type, ct).ConfigureAwait(false);
        return new(ClubLogoStatus.Success, saved, null);
    }

    public async Task<ClubLogoOutcome> RemoveAsync(Guid clubId, Guid memberId, CancellationToken ct = default)
    {
        if (await CheckAsync(clubId, memberId, adminOnly: true, ct).ConfigureAwait(false) is { } failure) return failure;
        await clubs.RemoveLogoAsync(clubId, ct).ConfigureAwait(false);
        return new(ClubLogoStatus.Success, null, null);
    }
}
