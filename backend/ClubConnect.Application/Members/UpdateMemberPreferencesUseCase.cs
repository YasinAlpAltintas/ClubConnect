using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Members;

/// <summary>
/// A partial update of the logged-in member's preferences (INC-58). Fields left null stay as they are.
/// </summary>
public sealed record UpdateMemberPreferencesCommand
{
    public Guid MemberId { get; init; }
    public string? Theme { get; init; }
    public string? Accent { get; init; }
    public string? Density { get; init; }
    public string? ReduceMotion { get; init; }
    public string? TextSize { get; init; }
    public bool? HighContrast { get; init; }
    public string? Language { get; init; }
}

/// <summary>Validates and saves a partial preferences update; every value must be one of the allowed values.</summary>
public class UpdateMemberPreferencesUseCase(IMemberRepository members, TimeProvider? clock = null)
{
    private readonly TimeProvider _clock = clock ?? TimeProvider.System;

    public async Task<MemberPreferencesOutcome> ExecuteAsync(UpdateMemberPreferencesCommand command, CancellationToken cancellationToken = default)
    {
        if (command is null)
            return MemberPreferencesOutcome.InvalidInput("Command cannot be null.");
        if (command.MemberId == Guid.Empty)
            return MemberPreferencesOutcome.InvalidInput("Member ID must be a valid non-empty GUID.");

        var problem =
            Check("theme", command.Theme, MemberPreferences.Allowed.Themes)
            ?? Check("accent", command.Accent, MemberPreferences.Allowed.Accents)
            ?? Check("density", command.Density, MemberPreferences.Allowed.Densities)
            ?? Check("reduceMotion", command.ReduceMotion, MemberPreferences.Allowed.ReduceMotion)
            ?? Check("textSize", command.TextSize, MemberPreferences.Allowed.TextSizes)
            ?? Check("language", command.Language, MemberPreferences.Allowed.Languages);
        if (problem is not null)
            return MemberPreferencesOutcome.InvalidInput(problem);

        var now = _clock.GetUtcNow();
        var saved = await members.UpdatePreferencesAsync(command.MemberId, prefs =>
        {
            if (command.Theme is not null) prefs.Theme = command.Theme;
            if (command.Accent is not null) prefs.Accent = command.Accent;
            if (command.Density is not null) prefs.Density = command.Density;
            if (command.ReduceMotion is not null) prefs.ReduceMotion = command.ReduceMotion;
            if (command.TextSize is not null) prefs.TextSize = command.TextSize;
            if (command.HighContrast is not null) prefs.HighContrast = command.HighContrast.Value;
            if (command.Language is not null) prefs.Language = command.Language;
            prefs.UpdatedAtUtc = now;
        }, cancellationToken).ConfigureAwait(false);

        return saved is null
            ? MemberPreferencesOutcome.NotFound()
            : MemberPreferencesOutcome.Success(MemberPreferencesDetail.From(saved));
    }

    private static string? Check(string field, string? value, IReadOnlySet<string> allowed) =>
        value is null || allowed.Contains(value)
            ? null
            : $"'{value}' is not a valid {field}. Allowed: {string.Join(", ", allowed)}.";
}
