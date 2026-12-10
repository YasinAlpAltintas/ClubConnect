using ClubConnect.Application.Abstractions;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Members;

/// <summary>Status of a password or email change (INC-59).</summary>
public enum AccountChangeStatus
{
    Success,
    InvalidInput,
    WrongPassword,
    EmailTaken,
    NotFound,
}

/// <summary>Outcome of <see cref="ChangeMemberPasswordUseCase"/> and <see cref="ChangeMemberEmailUseCase"/>.</summary>
public sealed record AccountChangeOutcome
{
    public AccountChangeStatus Status { get; init; }
    public Member? Member { get; init; }
    public string? Violation { get; init; }

    public static AccountChangeOutcome Success(Member member) => new() { Status = AccountChangeStatus.Success, Member = member };
    public static AccountChangeOutcome InvalidInput(string violation) => new() { Status = AccountChangeStatus.InvalidInput, Violation = violation };
    public static AccountChangeOutcome WrongPassword() =>
        new() { Status = AccountChangeStatus.WrongPassword, Violation = "The current password is not correct." };
    public static AccountChangeOutcome EmailTaken() =>
        new() { Status = AccountChangeStatus.EmailTaken, Violation = "This email address is already in use." };
    public static AccountChangeOutcome NotFound() => new() { Status = AccountChangeStatus.NotFound, Violation = "Member not found." };
}

public sealed record ChangeMemberPasswordCommand(Guid MemberId, string? CurrentPassword, string? NewPassword);

public sealed record ChangeMemberEmailCommand(Guid MemberId, string? CurrentPassword, string? NewEmail);

/// <summary>Changes the password of the logged-in member after checking the current one (INC-59).</summary>
public class ChangeMemberPasswordUseCase(IMemberRepository members, IPasswordHasher passwordHasher)
{
    public async Task<AccountChangeOutcome> ExecuteAsync(ChangeMemberPasswordCommand command, CancellationToken cancellationToken = default)
    {
        if (command is null || command.MemberId == Guid.Empty)
            return AccountChangeOutcome.InvalidInput("Member ID must be a valid non-empty GUID.");
        if (string.IsNullOrEmpty(command.CurrentPassword))
            return AccountChangeOutcome.InvalidInput("The current password is required.");

        var rule = MemberPassword.Validate(command.NewPassword);
        if (rule is not null)
            return AccountChangeOutcome.InvalidInput(rule);
        if (command.NewPassword == command.CurrentPassword)
            return AccountChangeOutcome.InvalidInput("The new password must be different from the current one.");

        var member = await members.FindByIdAsync(command.MemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
            return AccountChangeOutcome.NotFound();
        if (!passwordHasher.Verify(command.CurrentPassword, member.PasswordHash))
            return AccountChangeOutcome.WrongPassword();

        var saved = await members
            .UpdatePasswordHashAsync(member.Id, passwordHasher.Hash(command.NewPassword!), cancellationToken)
            .ConfigureAwait(false);
        return saved is null ? AccountChangeOutcome.NotFound() : AccountChangeOutcome.Success(saved);
    }
}

/// <summary>Changes the email of the logged-in member after checking the password (INC-59).</summary>
public class ChangeMemberEmailUseCase(IMemberRepository members, IPasswordHasher passwordHasher)
{
    public async Task<AccountChangeOutcome> ExecuteAsync(ChangeMemberEmailCommand command, CancellationToken cancellationToken = default)
    {
        if (command is null || command.MemberId == Guid.Empty)
            return AccountChangeOutcome.InvalidInput("Member ID must be a valid non-empty GUID.");
        if (string.IsNullOrEmpty(command.CurrentPassword))
            return AccountChangeOutcome.InvalidInput("The current password is required.");

        var email = MemberEmail.Canonicalize(command.NewEmail);
        if (email is null)
            return AccountChangeOutcome.InvalidInput("E-mail is not valid.");

        var member = await members.FindByIdAsync(command.MemberId, cancellationToken).ConfigureAwait(false);
        if (member is null)
            return AccountChangeOutcome.NotFound();
        if (!passwordHasher.Verify(command.CurrentPassword, member.PasswordHash))
            return AccountChangeOutcome.WrongPassword();
        if (email == member.Email)
            return AccountChangeOutcome.InvalidInput("This is already your email address.");

        var existing = await members.FindByEmailAsync(email, cancellationToken).ConfigureAwait(false);
        if (existing is not null)
            return AccountChangeOutcome.EmailTaken();

        try
        {
            var saved = await members.UpdateEmailAsync(member.Id, email, cancellationToken).ConfigureAwait(false);
            return saved is null ? AccountChangeOutcome.NotFound() : AccountChangeOutcome.Success(saved);
        }
        catch (EmailAlreadyInUseException)
        {
            return AccountChangeOutcome.EmailTaken();
        }
    }
}
