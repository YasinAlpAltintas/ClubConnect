using ClubConnect.Application.Members;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-58: reading and partially updating a member's preferences.</summary>
public class MemberPreferencesUseCaseTests
{
    private readonly Mock<IMemberRepository> _members = new();
    private readonly Guid _memberId = Guid.NewGuid();
    private readonly MemberPreferences _stored = new();

    public MemberPreferencesUseCaseTests()
    {
        _members
            .Setup(m => m.UpdatePreferencesAsync(_memberId, It.IsAny<Action<MemberPreferences>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, Action<MemberPreferences> update, CancellationToken _) =>
            {
                update(_stored);
                return _stored;
            });
    }

    [Fact]
    public void NewMembers_GetSensibleDefaults()
    {
        var prefs = new Member().Preferences;
        Assert.Equal("system", prefs.Theme);
        Assert.Equal("default", prefs.Accent);
        Assert.Equal("comfortable", prefs.Density);
        Assert.Equal("system", prefs.ReduceMotion);
        Assert.Equal("default", prefs.TextSize);
        Assert.False(prefs.HighContrast);
        Assert.Null(prefs.Language);
        Assert.Null(prefs.UpdatedAtUtc);
    }

    [Fact]
    public async Task Get_ReturnsTheMembersPreferences()
    {
        var member = new Member { Id = _memberId, Preferences = new MemberPreferences { Theme = "forest", Language = "nl-BE" } };
        _members.Setup(m => m.FindByIdAsync(_memberId, It.IsAny<CancellationToken>())).ReturnsAsync(member);

        var outcome = await new GetMemberPreferencesUseCase(_members.Object).ExecuteAsync(_memberId);

        Assert.Equal(MemberPreferencesStatus.Success, outcome.Status);
        Assert.Equal("forest", outcome.Preferences!.Theme);
        Assert.Equal("nl-BE", outcome.Preferences.Language);
    }

    [Fact]
    public async Task Get_UnknownMember_IsNotFound()
    {
        var outcome = await new GetMemberPreferencesUseCase(_members.Object).ExecuteAsync(Guid.NewGuid());
        Assert.Equal(MemberPreferencesStatus.NotFound, outcome.Status);
    }

    [Fact]
    public async Task Update_ChangesOnlyTheGivenFields_AndStampsTheTime()
    {
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 9, 12, 0, 0, TimeSpan.Zero));
        _stored.Density = "compact";

        var outcome = await new UpdateMemberPreferencesUseCase(_members.Object, clock).ExecuteAsync(new UpdateMemberPreferencesCommand
        {
            MemberId = _memberId,
            Theme = "sunset",
            HighContrast = true,
        });

        Assert.Equal(MemberPreferencesStatus.Success, outcome.Status);
        Assert.Equal("sunset", outcome.Preferences!.Theme);
        Assert.True(outcome.Preferences.HighContrast);
        Assert.Equal("compact", outcome.Preferences.Density);
        Assert.Equal("default", outcome.Preferences.Accent);
        Assert.Equal(clock.GetUtcNow(), outcome.Preferences.UpdatedAtUtc);
    }

    [Theory]
    [InlineData("theme", "neon")]
    [InlineData("accent", "gold")]
    [InlineData("density", "tiny")]
    [InlineData("reduceMotion", "maybe")]
    [InlineData("textSize", "huge")]
    [InlineData("language", "fr")]
    public async Task Update_RejectsValuesThatAreNotAllowed_AndSavesNothing(string field, string value)
    {
        var command = field switch
        {
            "theme" => new UpdateMemberPreferencesCommand { Theme = value },
            "accent" => new UpdateMemberPreferencesCommand { Accent = value },
            "density" => new UpdateMemberPreferencesCommand { Density = value },
            "reduceMotion" => new UpdateMemberPreferencesCommand { ReduceMotion = value },
            "textSize" => new UpdateMemberPreferencesCommand { TextSize = value },
            _ => new UpdateMemberPreferencesCommand { Language = value },
        } with { MemberId = _memberId };

        var outcome = await new UpdateMemberPreferencesUseCase(_members.Object).ExecuteAsync(command);

        Assert.Equal(MemberPreferencesStatus.InvalidInput, outcome.Status);
        Assert.Contains($"'{value}' is not a valid {field}", outcome.Violation);
        _members.Verify(m => m.UpdatePreferencesAsync(It.IsAny<Guid>(), It.IsAny<Action<MemberPreferences>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Update_UnknownMember_IsNotFound()
    {
        var outcome = await new UpdateMemberPreferencesUseCase(_members.Object)
            .ExecuteAsync(new UpdateMemberPreferencesCommand { MemberId = Guid.NewGuid(), Theme = "forest" });
        Assert.Equal(MemberPreferencesStatus.NotFound, outcome.Status);
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
