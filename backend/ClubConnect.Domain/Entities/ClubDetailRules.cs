using System.Net.Mail;

namespace ClubConnect.Domain.Entities;

/// <summary>
/// The details of a club (INC-71): type, address, colour, contact email and website. Every field
/// is optional here, so clubs made before INC-71 keep working; the create form asks the type,
/// address and contact email.
/// </summary>
public static class ClubDetailRules
{
    public const int MaxAddressLength = 200;
    public const int MaxEmailLength = 254;
    public const int MaxWebsiteLength = 300;

    public static readonly IReadOnlyList<string> Types = ["sport", "study", "culture", "other"];

    /// <summary>Avatar colours; the same fixed set the app shows, all dark enough for white initials.</summary>
    public static readonly IReadOnlyList<string> Colours = ["indigo", "sky", "orange", "teal", "green", "pink"];

    public sealed record Result(string? Error, string? Type, string? Address, string? Colour, string? ContactEmail, string? Website);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    public static Result Resolve(string? type, string? address, string? colour, string? contactEmail, string? website)
    {
        var t = Clean(type)?.ToLowerInvariant();
        if (t is not null && !Types.Contains(t))
            return Fail("Choose a type of club: sport, study, culture or other.");

        var a = Clean(address);
        if (a is not null && a.Length > MaxAddressLength)
            return Fail($"The address cannot be longer than {MaxAddressLength} characters.");

        var c = Clean(colour)?.ToLowerInvariant();
        if (c is not null && !Colours.Contains(c))
            return Fail("Choose one of the club colours.");

        var e = Clean(contactEmail)?.ToLowerInvariant();
        if (e is not null && (e.Length > MaxEmailLength || !IsEmail(e)))
            return Fail("Enter a valid contact email address.");

        var w = Clean(website);
        if (w is not null)
        {
            if (!w.Contains("://", StringComparison.Ordinal)) w = "https://" + w;
            if (w.Length > MaxWebsiteLength || !Uri.TryCreate(w, UriKind.Absolute, out var uri)
                || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp) || !uri.Host.Contains('.'))
                return Fail("Enter a valid website, for example https://myclub.be.");
        }

        return new Result(null, t, a, c, e, w);
    }

    private static bool IsEmail(string value) =>
        MailAddress.TryCreate(value, out var parsed) && parsed.Address == value && value.Split('@')[1].Contains('.');

    private static Result Fail(string error) => new(error, null, null, null, null, null);
}
