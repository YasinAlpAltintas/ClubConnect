namespace ClubConnect.Application.Clubs;

/// <summary>
/// How an event takes place (INC-108): on site, online, or both. Online and hybrid events need an
/// https meeting link (Teams, Zoom, Google Meet, ...); an on-site event keeps no link, an online
/// event keeps no place. An event without a mode counts as on site, so older clients keep working.
/// </summary>
public static class EventFormatRules
{
    public const string OnSite = "on_site";
    public const string Online = "online";
    public const string Hybrid = "hybrid";
    public const int MaxOnlineUrlLength = 500;

    public sealed record Result(string? Error, string Mode, string? OnlineUrl, string? Location);

    public static Result Resolve(string? mode, string? onlineUrl, string? location)
    {
        var normalized = string.IsNullOrWhiteSpace(mode) ? OnSite : mode.Trim().ToLowerInvariant();
        if (normalized is not (OnSite or Online or Hybrid))
        {
            return new Result("Choose how the event takes place: on_site, online or hybrid.", OnSite, null, null);
        }

        var place = string.IsNullOrWhiteSpace(location) ? null : location.Trim();
        if (normalized == OnSite)
        {
            return new Result(null, OnSite, null, place);
        }

        var link = onlineUrl?.Trim();
        if (string.IsNullOrEmpty(link))
        {
            return new Result("An online event needs a meeting link.", normalized, null, null);
        }

        if (link.Length > MaxOnlineUrlLength)
        {
            return new Result($"The meeting link cannot exceed {MaxOnlineUrlLength} characters.", normalized, null, null);
        }

        if (!Uri.TryCreate(link, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps || string.IsNullOrEmpty(uri.Host))
        {
            return new Result("The meeting link must be a full https:// address.", normalized, null, null);
        }

        return new Result(null, normalized, link, normalized == Online ? null : place);
    }
}
