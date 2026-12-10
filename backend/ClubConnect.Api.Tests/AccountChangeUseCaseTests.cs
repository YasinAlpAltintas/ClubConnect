using ClubConnect.Application.Abstractions;
using ClubConnect.Application.Members;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Moq;
using Xunit;

namespace ClubConnect.Api.Tests;

/// <summary>INC-59: changing the password and the email of the logged-in member.</summary>
public class AccountChangeUseCaseTests
{
    private readonly Mock<IMemberRepository> _members = new();
    private readonly Mock<IPasswordHasher> _hasher = new();
    private readonly Member _member = new() { Email = "ada@example.com", PasswordHash = "hash-of-Current123" };

    public AccountChangeUseCaseTests()
    {
        _members.Setup(m => m.FindByIdAsync(_member.Id, It.IsAny<CancellationToken>())).ReturnsAsync(_member);
        _hasher.Setup(h => h.Verify(It.IsAny<string>(), It.IsAny<string>())).Returns(false);
        _hasher.Setup(h => h.Verify("Current123", "hash-of-Current123")).Returns(true);
        _hasher.Setup(h => h.Hash(It.IsAny<string>())).Returns((string p) => $"hash-of-{p}");
        _members.Setup(m => m.UpdatePasswordHashAsync(_member.Id, It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, string hash, CancellationToken _) => { _member.PasswordHash = hash; return _member; });
        _members.Setup(m => m.UpdateEmailAsync(_member.Id, It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Guid _, string email, CancellationToken _) => { _member.Email = email; return _member; });
    }

    private ChangeMemberPasswordUseCase Password => new(_members.Object, _hasher.Object);
    private ChangeMemberEmailUseCase Email => new(_members.Object, _hasher.Object);

    [Fact]
    public async Task Password_WithTheRightCurrentPassword_IsChanged()
    {
        var outcome = await Password.ExecuteAsync(new(_member.Id, "Current123", "Newpass456"));
        Assert.Equal(AccountChangeStatus.Success, outcome.Status);
        Assert.Equal("hash-of-Newpass456", _member.PasswordHash);
    }

    [Fact]
    public async Task Password_WithAWrongCurrentPassword_IsRefused()
    {
        var outcome = await Password.ExecuteAsync(new(_member.Id, "Wrong999", "Newpass456"));
        Assert.Equal(AccountChangeStatus.WrongPassword, outcome.Status);
        _members.Verify(m => m.UpdatePasswordHashAsync(It.IsAny<Guid>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData("short1", "at least 8 characters")]
    [InlineData("onlyletters", "at least one digit")]
    [InlineData("12345678", "at least one letter")]
    [InlineData("Current123", "different from the current one")]
    public async Task Password_ThatBreaksTheRules_IsRefused(string newPassword, string message)
    {
        var outcome = await Password.ExecuteAsync(new(_member.Id, "Current123", newPassword));
        Assert.Equal(AccountChangeStatus.InvalidInput, outcome.Status);
        Assert.Contains(message, outcome.Violation);
    }

    [Fact]
    public async Task Email_IsCanonicalisedAndChanged()
    {
        var outcome = await Email.ExecuteAsync(new(_member.Id, "Current123", "  Ada.Lovelace@Example.COM "));
        Assert.Equal(AccountChangeStatus.Success, outcome.Status);
        Assert.Equal("ada.lovelace@example.com", _member.Email);
    }

    [Fact]
    public async Task Email_InUseByAnotherMember_IsRefused()
    {
        _members.Setup(m => m.FindByEmailAsync("taken@example.com", It.IsAny<CancellationToken>())).ReturnsAsync(new Member());
        var outcome = await Email.ExecuteAsync(new(_member.Id, "Current123", "taken@example.com"));
        Assert.Equal(AccountChangeStatus.EmailTaken, outcome.Status);
    }

    [Fact]
    public async Task Email_TakenAtTheSameMoment_IsRefused()
    {
        _members.Setup(m => m.UpdateEmailAsync(_member.Id, "race@example.com", It.IsAny<CancellationToken>()))
            .ThrowsAsync(new EmailAlreadyInUseException("race@example.com"));
        var outcome = await Email.ExecuteAsync(new(_member.Id, "Current123", "race@example.com"));
        Assert.Equal(AccountChangeStatus.EmailTaken, outcome.Status);
    }

    [Fact]
    public async Task Email_WithAWrongPassword_IsRefused()
    {
        var outcome = await Email.ExecuteAsync(new(_member.Id, "Wrong999", "new@example.com"));
        Assert.Equal(AccountChangeStatus.WrongPassword, outcome.Status);
        Assert.Equal("ada@example.com", _member.Email);
    }

    [Theory]
    [InlineData("not-an-email", "not valid")]
    [InlineData("ADA@example.com", "already your email")]
    public async Task Email_InvalidOrUnchanged_IsRefused(string newEmail, string message)
    {
        var outcome = await Email.ExecuteAsync(new(_member.Id, "Current123", newEmail));
        Assert.Equal(AccountChangeStatus.InvalidInput, outcome.Status);
        Assert.Contains(message, outcome.Violation);
    }
}
