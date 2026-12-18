using ClubConnect.Application.Abstractions;
using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Entities;
using Microsoft.AspNetCore.Mvc;

namespace ClubConnect.Api.Controllers;

/// <summary>
/// The club's logo or photo (INC-73). GET for members of the club; PUT (multipart field "file")
/// and DELETE for Club Admins. 401 without a valid token.
/// </summary>
[ApiController]
[Route("api/clubs/{id:guid}/logo")]
public class ClubLogoController(ClubLogoUseCases useCases, IJwtTokenService jwtTokenService) : ControllerBase
{
    private const long MaxRequestBytes = ClubLogo.MaxBytes + 256 * 1024;

    private (Guid? MemberId, IActionResult? Error) Authenticate()
    {
        var header = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(header) || !header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return (null, Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." }));
        var validation = jwtTokenService.ValidateToken(header["Bearer ".Length..].Trim());
        if (validation.Status == JwtValidationStatus.Expired)
            return (null, Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." }));
        return validation.Status != JwtValidationStatus.Valid || validation.MemberId is null
            ? (null, Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." }))
            : (validation.MemberId, null);
    }

    private IActionResult Failure(ClubLogoOutcome outcome) => outcome.Status switch
    {
        ClubLogoStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Error }),
        ClubLogoStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Error }),
        _ => NotFound(new { error = "not_found", detail = outcome.Error }),
    };

    [HttpGet]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var (memberId, error) = Authenticate();
        if (error is not null) return error;
        var outcome = await useCases.GetAsync(id, memberId!.Value, ct).ConfigureAwait(false);
        if (outcome.Status != ClubLogoStatus.Success) return Failure(outcome);
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.CacheControl = "private, max-age=86400";
        return File(outcome.Logo!.Content, outcome.Logo.ContentType);
    }

    [HttpPut]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public async Task<IActionResult> Put(Guid id, IFormFile? file, CancellationToken ct)
    {
        var (memberId, error) = Authenticate();
        if (error is not null) return error;
        if (file is null) return BadRequest(new { error = "invalid_input", detail = "Choose a picture." });
        await using var stream = file.OpenReadStream();
        var outcome = await useCases.SaveAsync(id, memberId!.Value, stream, ct).ConfigureAwait(false);
        return outcome.Status == ClubLogoStatus.Success
            ? Ok(new { logoVersion = outcome.Logo!.UpdatedAtUtc.ToUnixTimeMilliseconds().ToString(System.Globalization.CultureInfo.InvariantCulture) })
            : Failure(outcome);
    }

    [HttpDelete]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var (memberId, error) = Authenticate();
        if (error is not null) return error;
        var outcome = await useCases.RemoveAsync(id, memberId!.Value, ct).ConfigureAwait(false);
        return outcome.Status == ClubLogoStatus.Success ? NoContent() : Failure(outcome);
    }
}
