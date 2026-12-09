namespace ClubConnect.Domain.Entities;

/// <summary>
/// Appearance, accessibility and language preferences of a member (INC-58). Stored with the member,
/// so they follow the member to every device. Values are validated against <see cref="Allowed"/>.
/// </summary>
public class MemberPreferences
{
    public string Theme { get; set; } = "system";
    public string Accent { get; set; } = "default";
    public string Density { get; set; } = "comfortable";
    public string ReduceMotion { get; set; } = "system";
    public string TextSize { get; set; } = "default";
    public bool HighContrast { get; set; }

    /// <summary>UI language, or null when the member never chose one (the device's choice then applies).</summary>
    public string? Language { get; set; }

    /// <summary>When the member last saved preferences; null means the defaults were never changed.</summary>
    public DateTimeOffset? UpdatedAtUtc { get; set; }

    /// <summary>Allowed values per text preference. Keep in step with the frontend.</summary>
    public static class Allowed
    {
        public static readonly IReadOnlySet<string> Themes =
            new HashSet<string>(StringComparer.Ordinal) { "system", "aurora-dark", "aurora-light", "midnight", "sunset", "forest" };
        public static readonly IReadOnlySet<string> Accents =
            new HashSet<string>(StringComparer.Ordinal) { "default", "indigo", "blue", "teal", "green", "orange", "pink" };
        public static readonly IReadOnlySet<string> Densities =
            new HashSet<string>(StringComparer.Ordinal) { "comfortable", "compact" };
        public static readonly IReadOnlySet<string> ReduceMotion =
            new HashSet<string>(StringComparer.Ordinal) { "system", "on", "off" };
        public static readonly IReadOnlySet<string> TextSizes =
            new HashSet<string>(StringComparer.Ordinal) { "default", "large", "x-large" };
        public static readonly IReadOnlySet<string> Languages =
            new HashSet<string>(StringComparer.Ordinal) { "en", "nl-BE" };
    }
}
