namespace ClubConnect.Domain.Entities;

/// <summary>
/// The logo or a photo of the place of a club (INC-73). Kept in its own table, so lists of clubs
/// never load images; stored in the database, so it is part of the existing backup.
/// </summary>
public class ClubLogo
{
    /// <summary>Largest stored image: the browser compresses the picture to at most 1 MB.</summary>
    public const int MaxBytes = 1024 * 1024;

    public Guid ClubId { get; set; }

    public byte[] Content { get; set; } = [];

    /// <summary>image/png, image/jpeg or image/webp, recognised from the content itself.</summary>
    public string ContentType { get; set; } = "image/png";

    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    /// <summary>The image type from the first bytes of the file, or null when it is not PNG, JPEG or WebP.</summary>
    public static string? DetectContentType(ReadOnlySpan<byte> data)
    {
        if (data.Length >= 8 && data[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return "image/png";
        if (data.Length >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF) return "image/jpeg";
        if (data.Length >= 12 && data[..4].SequenceEqual("RIFF"u8) && data[8..12].SequenceEqual("WEBP"u8)) return "image/webp";
        return null;
    }
}
