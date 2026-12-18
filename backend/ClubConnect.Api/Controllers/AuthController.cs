using ClubConnect.Application.Abstractions;
using ClubConnect.Application.Members;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace ClubConnect.Api.Controllers;

/// <summary>
/// Auth endpoints for member registration and authentication.
/// </summary>
[ApiController]
[Route("api/auth")]
public class AuthController(
    RegisterMemberUseCase registerMemberUseCase,
    LoginMemberUseCase loginMemberUseCase,
    IJwtTokenService? jwtTokenService = null,
    IMemberRepository? memberRepository = null,
    IClubRepository? clubRepository = null,
    GetMemberPreferencesUseCase? getPreferencesUseCase = null,
    UpdateMemberPreferencesUseCase? updatePreferencesUseCase = null,
    ChangeMemberPasswordUseCase? changePasswordUseCase = null,
    ChangeMemberEmailUseCase? changeEmailUseCase = null) : ControllerBase
{
    private readonly IJwtTokenService _jwtTokenService =
        jwtTokenService ?? new Infrastructure.Security.JwtTokenService(new ConfigurationBuilder().Build());

    /// <summary>Request body for <c>POST /api/auth/register</c>.</summary>
    public sealed record RegisterRequest(
        [property: System.Text.Json.Serialization.JsonPropertyName("email")] string? Email,
        [property: System.Text.Json.Serialization.JsonPropertyName("password")] string? Password,
        [property: System.Text.Json.Serialization.JsonPropertyName("displayName")] string? DisplayName = null);

    /// <summary>Success payload for <c>POST /api/auth/register</c>.</summary>
    public sealed record RegisterResponse(
        Guid MemberId,
        string Email);

    /// <summary>Request body for <c>POST /api/auth/login</c>.</summary>
    public sealed record LoginRequest(
        [property: System.Text.Json.Serialization.JsonPropertyName("email")] string? Email,
        [property: System.Text.Json.Serialization.JsonPropertyName("password")] string? Password);

    /// <summary>Success payload for <c>POST /api/auth/login</c> and <c>GET /api/auth/me</c>.</summary>
    public sealed record LoginResponse(
        Guid MemberId,
        string Email,
        string DisplayName,
        string Token);

    /// <summary>Response payload for <c>GET /api/auth/check-email</c>.</summary>
    public sealed record CheckEmailResponse(
        string Email,
        bool Exists);

    /// <summary>Summary representation of a club in member club listings.</summary>
    public sealed record UpdateProfileRequest(
        [property: System.Text.Json.Serialization.JsonPropertyName("firstName")] string? FirstName = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("lastName")] string? LastName = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("displayName")] string? DisplayName = null);

    /// <summary>Summary representation of a club in member club listings.</summary>
    public sealed record ClubSummaryResponse(
        Guid Id,
        string Name,
        string Description,
        string Role,
        string? InviteCode = null,
        string? Type = null,
        string? Address = null,
        string? Colour = null,
        string? ContactEmail = null,
        string? Website = null,
        string? LogoVersion = null);

    /// <summary>
    /// Authenticates a club member.
    /// 200 → authenticated · 400 → invalid format · 401 → invalid credentials.
    /// </summary>
    [HttpPost("login")]
    [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var command = new LoginMemberCommand
        {
            Email = request?.Email ?? string.Empty,
            Password = request?.Password ?? string.Empty,
        };

        var outcome = await loginMemberUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        if (outcome.Status == LoginStatus.Success)
        {
            var member = new Member
            {
                Id = outcome.MemberId!.Value,
                Email = outcome.Email!,
                DisplayName = outcome.DisplayName ?? string.Empty,
                PasswordHash = string.Empty,
                CreatedAtUtc = DateTimeOffset.UtcNow
            };
            var token = _jwtTokenService.GenerateToken(member);
            return Ok(new LoginResponse(outcome.MemberId!.Value, outcome.Email!, outcome.DisplayName ?? string.Empty, token));
        }

        return outcome.Status switch
        {
            LoginStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => Unauthorized(new { error = "invalid_credentials", detail = outcome.Violation ?? "Invalid email or password." })
        };
    }

    /// <summary>
    /// Retrieves the profile of the authenticated member using the Bearer token.
    /// 200 → authenticated · 401 → token missing, invalid, or expired.
    /// </summary>
    [HttpGet("me")]
    [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public IActionResult GetProfile()
    {
        var authHeader = Request.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var result = _jwtTokenService.ValidateToken(token);

        return result.Status switch
        {
            JwtValidationStatus.Valid => Ok(new LoginResponse(result.MemberId!.Value, result.Email!, result.DisplayName ?? string.Empty, token)),
            JwtValidationStatus.Expired => Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." }),
            _ => Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." })
        };
    }

    /// <summary>
    /// Updates the display name of the authenticated member.
    /// 200 → updated · 400 → invalid name · 401 → unauthorized · 404 → not found.
    /// </summary>
    [HttpPatch("profile")]
    [HttpPatch("me")]
    [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest request, CancellationToken cancellationToken = default)
    {
        var authHeader = Request?.Headers?.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var result = _jwtTokenService.ValidateToken(token);

        if (result.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (result.Status != JwtValidationStatus.Valid || result.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        var candidateName = !string.IsNullOrWhiteSpace(request?.DisplayName)
            ? request.DisplayName.Trim()
            : $"{request?.FirstName?.Trim()} {request?.LastName?.Trim()}".Trim();

        if (string.IsNullOrWhiteSpace(candidateName))
        {
            return BadRequest(new { error = "invalid_input", detail = "First name and last name cannot be empty." });
        }

        if (candidateName.Length > RegisterMemberUseCase.MaxDisplayNameLength)
        {
            return BadRequest(new { error = "invalid_input", detail = $"Name can be at most {RegisterMemberUseCase.MaxDisplayNameLength} characters." });
        }

        if (memberRepository is null)
        {
            return BadRequest(new { error = "service_unavailable", detail = "Member repository not configured." });
        }

        var updated = await memberRepository.UpdateDisplayNameAsync(result.MemberId.Value, candidateName, cancellationToken).ConfigureAwait(false);
        if (updated is null)
        {
            return NotFound(new { error = "not_found", detail = "Member not found." });
        }

        var newToken = _jwtTokenService.GenerateToken(updated);
        return Ok(new LoginResponse(updated.Id, updated.Email, updated.DisplayName, newToken));
    }

    /// <summary>Request body for <c>POST /api/auth/me/password</c> (INC-59).</summary>
    public sealed record ChangePasswordRequest(
        [property: System.Text.Json.Serialization.JsonPropertyName("currentPassword")] string? CurrentPassword = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("newPassword")] string? NewPassword = null);

    /// <summary>Request body for <c>POST /api/auth/me/email</c> (INC-59).</summary>
    public sealed record ChangeEmailRequest(
        [property: System.Text.Json.Serialization.JsonPropertyName("currentPassword")] string? CurrentPassword = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("newEmail")] string? NewEmail = null);

    /// <summary>
    /// Changes the authenticated member's password (INC-59).
    /// 200 → changed · 400 → invalid input or wrong current password (<c>wrong_password</c>) · 401 → not logged in.
    /// A wrong current password is a 400, not a 401: the session itself is still valid.
    /// </summary>
    [HttpPost("me/password")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest? request, CancellationToken cancellationToken = default)
    {
        var (memberId, unauthorized) = AuthenticateMember();
        if (unauthorized is not null) return unauthorized;
        if (changePasswordUseCase is null)
            return BadRequest(new { error = "service_unavailable", detail = "Account changes are not configured." });

        var outcome = await changePasswordUseCase
            .ExecuteAsync(new ChangeMemberPasswordCommand(memberId, request?.CurrentPassword, request?.NewPassword), cancellationToken)
            .ConfigureAwait(false);
        return outcome.Status == AccountChangeStatus.Success
            ? Ok(new { message = "Password changed." })
            : ToActionResult(outcome);
    }

    /// <summary>
    /// Changes the authenticated member's email (INC-59) and returns a new token, so the member stays logged in.
    /// 200 → changed · 400 → invalid input or wrong current password · 401 → not logged in · 409 → email in use.
    /// </summary>
    [HttpPost("me/email")]
    [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ChangeEmail([FromBody] ChangeEmailRequest? request, CancellationToken cancellationToken = default)
    {
        var (memberId, unauthorized) = AuthenticateMember();
        if (unauthorized is not null) return unauthorized;
        if (changeEmailUseCase is null)
            return BadRequest(new { error = "service_unavailable", detail = "Account changes are not configured." });

        var outcome = await changeEmailUseCase
            .ExecuteAsync(new ChangeMemberEmailCommand(memberId, request?.CurrentPassword, request?.NewEmail), cancellationToken)
            .ConfigureAwait(false);
        if (outcome.Status != AccountChangeStatus.Success)
            return ToActionResult(outcome);

        var member = outcome.Member!;
        return Ok(new LoginResponse(member.Id, member.Email, member.DisplayName, _jwtTokenService.GenerateToken(member)));
    }

    private IActionResult ToActionResult(AccountChangeOutcome outcome) => outcome.Status switch
    {
        AccountChangeStatus.WrongPassword => BadRequest(new { error = "wrong_password", detail = outcome.Violation }),
        AccountChangeStatus.EmailTaken => Conflict(new { error = "email_taken", detail = outcome.Violation }),
        AccountChangeStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
        _ => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
    };

    /// <summary>Request body for <c>PATCH /api/auth/me/preferences</c>; fields left out stay unchanged.</summary>
    public sealed record UpdatePreferencesRequest(
        [property: System.Text.Json.Serialization.JsonPropertyName("theme")] string? Theme = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("accent")] string? Accent = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("density")] string? Density = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("reduceMotion")] string? ReduceMotion = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("textSize")] string? TextSize = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("highContrast")] bool? HighContrast = null,
        [property: System.Text.Json.Serialization.JsonPropertyName("language")] string? Language = null);

    /// <summary>
    /// Preferences of the authenticated member (INC-58). The member comes from the token, so nobody can
    /// read another member's preferences.
    /// 200 → preferences · 401 → unauthorized · 404 → member not found.
    /// </summary>
    [HttpGet("me/preferences")]
    [ProducesResponseType(typeof(MemberPreferencesDetail), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPreferences(CancellationToken cancellationToken = default)
    {
        var (memberId, unauthorized) = AuthenticateMember();
        if (unauthorized is not null) return unauthorized;
        if (getPreferencesUseCase is null)
            return BadRequest(new { error = "service_unavailable", detail = "Preferences are not configured." });

        var outcome = await getPreferencesUseCase.ExecuteAsync(memberId, cancellationToken).ConfigureAwait(false);
        return ToActionResult(outcome);
    }

    /// <summary>
    /// Partially updates the authenticated member's preferences (INC-58).
    /// 200 → saved preferences · 400 → a value is not allowed · 401 → unauthorized · 404 → member not found.
    /// </summary>
    [HttpPatch("me/preferences")]
    [ProducesResponseType(typeof(MemberPreferencesDetail), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdatePreferences([FromBody] UpdatePreferencesRequest? request, CancellationToken cancellationToken = default)
    {
        var (memberId, unauthorized) = AuthenticateMember();
        if (unauthorized is not null) return unauthorized;
        if (updatePreferencesUseCase is null)
            return BadRequest(new { error = "service_unavailable", detail = "Preferences are not configured." });
        if (request is null)
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });

        var outcome = await updatePreferencesUseCase.ExecuteAsync(new UpdateMemberPreferencesCommand
        {
            MemberId = memberId,
            Theme = request.Theme,
            Accent = request.Accent,
            Density = request.Density,
            ReduceMotion = request.ReduceMotion,
            TextSize = request.TextSize,
            HighContrast = request.HighContrast,
            Language = request.Language,
        }, cancellationToken).ConfigureAwait(false);
        return ToActionResult(outcome);
    }

    private IActionResult ToActionResult(MemberPreferencesOutcome outcome) => outcome.Status switch
    {
        MemberPreferencesStatus.Success => Ok(outcome.Preferences),
        MemberPreferencesStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
        _ => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
    };

    /// <summary>Reads the member id from the Bearer token, or returns the 401 to send.</summary>
    private (Guid MemberId, IActionResult? Unauthorized) AuthenticateMember()
    {
        var authHeader = Request?.Headers?.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return (Guid.Empty, Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." }));

        var result = _jwtTokenService.ValidateToken(authHeader["Bearer ".Length..].Trim());
        if (result.Status == JwtValidationStatus.Expired)
            return (Guid.Empty, Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." }));
        if (result.Status != JwtValidationStatus.Valid || result.MemberId is null)
            return (Guid.Empty, Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." }));
        return (result.MemberId.Value, null);
    }

    /// <summary>
    /// Retrieves the clubs the authenticated member belongs to.
    /// 200 → list of clubs (empty for members with no clubs) · 401 → unauthorized.
    /// </summary>
    [HttpGet("me/clubs")]
    [ProducesResponseType(typeof(IEnumerable<ClubSummaryResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMyClubs(CancellationToken cancellationToken = default)
    {
        var authHeader = Request?.Headers?.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var result = _jwtTokenService.ValidateToken(token);

        if (result.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (result.Status != JwtValidationStatus.Valid || result.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (clubRepository is null)
        {
            return Ok(Array.Empty<ClubSummaryResponse>());
        }

        var memberships = await clubRepository.GetClubsForMemberAsync(result.MemberId.Value, cancellationToken).ConfigureAwait(false);
        var response = memberships.Select(m => new ClubSummaryResponse(
            m.Id,
            m.Name,
            m.Description ?? string.Empty,
            m.Role,
            m.InviteCode,
            m.Type,
            m.Address,
            m.Colour,
            m.ContactEmail,
            m.Website,
            m.LogoVersion));

        return Ok(response);
    }

    /// <summary>
    /// Closes the authenticated session.
    /// 200 → session closed.
    /// </summary>
    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult Logout()
    {
        return Ok(new { message = "Logged out successfully." });
    }

    /// <summary>
    /// Checks whether an email address already has an existing account.
    /// 200 → checked · 400 → invalid email format.
    /// </summary>
    [HttpGet("check-email")]
    [ProducesResponseType(typeof(CheckEmailResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CheckEmail([FromQuery] string? email, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return BadRequest(new { error = "invalid_input", detail = "Email is required." });
        }

        var canonical = MemberEmail.Canonicalize(email);
        if (canonical is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Invalid email format." });
        }

        if (memberRepository is null)
        {
            return Ok(new CheckEmailResponse(canonical, false));
        }

        var existing = await memberRepository.FindByEmailAsync(canonical, cancellationToken).ConfigureAwait(false);
        return Ok(new CheckEmailResponse(canonical, existing is not null));
    }

    /// <summary>
    /// Creates a new club member account.
    /// 201 → created · 400 → invalid email or password · 409 → email already taken.
    /// </summary>
    [HttpPost("register")]
    [ProducesResponseType(201)]
    [ProducesResponseType(400)]
    [ProducesResponseType(409)]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request, CancellationToken cancellationToken)
    {
        var command = new RegisterMemberCommand
        {
            Email = request.Email ?? string.Empty,
            Password = request.Password ?? string.Empty,
            DisplayName = request.DisplayName ?? string.Empty,
        };

        var outcome = await SafeRegisterAsync(command, cancellationToken).ConfigureAwait(false);

        switch (outcome.Status)
        {
            case RegisterStatus.Created:
            {
                var response = new RegisterResponse(outcome.MemberId!.Value, outcome.NormalizedEmail!);
                return new ObjectResult(response) { StatusCode = StatusCodes.Status201Created };
            }
            case RegisterStatus.Conflict:
                return Conflict(new { error = "email_conflict", detail = outcome.Violation });
            default:
                return BadRequest(new { error = "invalid_input", detail = outcome.Violation });
        }
    }

    private async Task<RegisterMemberOutcome> SafeRegisterAsync(
        RegisterMemberCommand command,
        CancellationToken cancellationToken)
    {
        try
        {
            return await registerMemberUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);
        }
        catch (DbUpdateException ex) when (IsUniqueConstraintViolation(ex))
        {
            // Lost a race with another request that inserted the same canonical email.
            return new RegisterMemberOutcome(RegisterStatus.Conflict, "E-mail is already registered.");
        }
    }

    private static bool IsUniqueConstraintViolation(Exception top)
    {
        for (var e = top; e is not null; e = e.InnerException)
        {
            if (e.Message.Contains("duplicate key", StringComparison.OrdinalIgnoreCase)
                || e.Message.Contains("unique constraint", StringComparison.OrdinalIgnoreCase)
                || e.Message.Contains("23505", StringComparison.Ordinal))
            {
                return true;
            }
        }

        return top is DbUpdateException du
               && du.Entries.Any(en => en.Entity is Domain.Entities.Member);
    }
}
