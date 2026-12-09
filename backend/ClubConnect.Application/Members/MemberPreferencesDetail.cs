using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Members;

/// <summary>Preferences of a member as returned to the client (INC-58).</summary>
public sealed record MemberPreferencesDetail(
    string Theme,
    string Accent,
    string Density,
    string ReduceMotion,
    string TextSize,
    bool HighContrast,
    string? Language,
    DateTimeOffset? UpdatedAtUtc)
{
    public static MemberPreferencesDetail From(MemberPreferences p) =>
        new(p.Theme, p.Accent, p.Density, p.ReduceMotion, p.TextSize, p.HighContrast, p.Language, p.UpdatedAtUtc);
}

/// <summary>Status of a preferences query or update.</summary>
public enum MemberPreferencesStatus
{
    Success,
    InvalidInput,
    NotFound,
}

/// <summary>Outcome of <see cref="GetMemberPreferencesUseCase"/> and <see cref="UpdateMemberPreferencesUseCase"/>.</summary>
public sealed record MemberPreferencesOutcome
{
    public MemberPreferencesStatus Status { get; init; }
    public MemberPreferencesDetail? Preferences { get; init; }
    public string? Violation { get; init; }

    public static MemberPreferencesOutcome Success(MemberPreferencesDetail preferences) =>
        new() { Status = MemberPreferencesStatus.Success, Preferences = preferences };

    public static MemberPreferencesOutcome InvalidInput(string violation) =>
        new() { Status = MemberPreferencesStatus.InvalidInput, Violation = violation };

    public static MemberPreferencesOutcome NotFound() =>
        new() { Status = MemberPreferencesStatus.NotFound, Violation = "Member not found." };
}
