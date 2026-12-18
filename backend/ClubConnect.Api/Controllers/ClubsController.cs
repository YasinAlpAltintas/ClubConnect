using System.Text.Json.Serialization;
using ClubConnect.Application.Abstractions;
using ClubConnect.Application.Clubs;
using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ClubConnect.Api.Controllers;

/// <summary>
/// Endpoints for creating, managing, and joining clubs.
/// </summary>
[ApiController]
[Route("api/clubs")]
public class ClubsController(
    CreateClubUseCase createClubUseCase,
    JoinClubUseCase joinClubUseCase,
    IJwtTokenService? jwtTokenService = null,
    IClubRepository? clubRepository = null,
    GetClubMembersUseCase? getClubMembersUseCase = null,
    UpdateMemberRoleUseCase? updateMemberRoleUseCase = null,
    RemoveClubMemberUseCase? removeClubMemberUseCase = null,
    GetClubEventsUseCase? getClubEventsUseCase = null,
    CreateClubEventUseCase? createClubEventUseCase = null,
    UpdateClubEventUseCase? updateClubEventUseCase = null,
    GetClubTasksUseCase? getClubTasksUseCase = null,
    CreateClubTaskUseCase? createClubTaskUseCase = null,
    AssignClubTaskUseCase? assignClubTaskUseCase = null,
    UpdateClubTaskStatusUseCase? updateClubTaskStatusUseCase = null,
    GetTaskCommentsUseCase? getTaskCommentsUseCase = null,
    AddTaskCommentUseCase? addTaskCommentUseCase = null,
    GetClubInventoryUseCase? getClubInventoryUseCase = null,
    AddInventoryItemUseCase? addInventoryItemUseCase = null,
    BorrowInventoryItemUseCase? borrowInventoryItemUseCase = null,
    ReturnInventoryItemUseCase? returnInventoryItemUseCase = null,
    UpdateClubTaskDetailsUseCase? updateClubTaskDetailsUseCase = null) : ControllerBase
{
    private readonly IJwtTokenService _jwtTokenService =
        jwtTokenService ?? new Infrastructure.Security.JwtTokenService(new ConfigurationBuilder().Build());

    /// <summary>Request body for <c>POST /api/clubs</c>.</summary>
    public sealed record CreateClubRequest(
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("description")] string? Description = null,
        [property: JsonPropertyName("type")] string? Type = null,
        [property: JsonPropertyName("address")] string? Address = null,
        [property: JsonPropertyName("colour")] string? Colour = null,
        [property: JsonPropertyName("contactEmail")] string? ContactEmail = null,
        [property: JsonPropertyName("website")] string? Website = null);

    /// <summary>Request body for <c>PUT /api/clubs/{id}/details</c> (INC-71).</summary>
    public sealed record UpdateClubDetailsRequest(
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("description")] string? Description = null,
        [property: JsonPropertyName("type")] string? Type = null,
        [property: JsonPropertyName("address")] string? Address = null,
        [property: JsonPropertyName("colour")] string? Colour = null,
        [property: JsonPropertyName("contactEmail")] string? ContactEmail = null,
        [property: JsonPropertyName("website")] string? Website = null);

    /// <summary>Response body for <c>POST /api/clubs</c>.</summary>
    public sealed record CreateClubResponse(
        Guid Id,
        string Name,
        string? Description,
        string Role,
        DateTimeOffset CreatedAtUtc,
        string? InviteCode = null);

    /// <summary>Request body for <c>POST /api/clubs/join</c>.</summary>
    public sealed record JoinClubRequest(
        [property: JsonPropertyName("code")] string? Code);

    /// <summary>Response body for <c>POST /api/clubs/join</c>.</summary>
    public sealed record JoinClubResponse(
        Guid ClubId,
        string Name,
        string? Description,
        string Role,
        DateTimeOffset JoinedAtUtc);

    /// <summary>
    /// Creates a new club workspace and assigns the authenticated member as Club Admin.
    /// 201 → created · 400 → validation error · 401 → unauthenticated.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(CreateClubResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> CreateClub(
        [FromBody] CreateClubRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        var command = new CreateClubCommand
        {
            Name = request?.Name ?? string.Empty,
            Description = request?.Description,
            Type = request?.Type,
            Address = request?.Address,
            Colour = request?.Colour,
            ContactEmail = request?.ContactEmail,
            Website = request?.Website,
            AdminMemberId = validation.MemberId.Value
        };

        var outcome = await createClubUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            CreateClubStatus.Success => StatusCode(StatusCodes.Status201Created, new CreateClubResponse(
                outcome.ClubId!.Value,
                outcome.Name!,
                outcome.Description,
                outcome.Role!,
                outcome.CreatedAtUtc!.Value,
                outcome.InviteCode)),
            CreateClubStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "creation_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Joins an existing club using an exact 6-digit invite code.
    /// 200 → joined as Club Member · 400 → invalid input · 401 → unauthorized · 404 → not found · 409 → already a member · 429 → rate limited.
    /// </summary>
    [HttpPost("join")]
    [EnableRateLimiting("invite-code-policy")]
    [ProducesResponseType(typeof(JoinClubResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> JoinClub(
        [FromBody] JoinClubRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        var command = new JoinClubCommand
        {
            MemberId = validation.MemberId.Value,
            Code = request?.Code ?? string.Empty
        };

        var outcome = await joinClubUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            JoinClubStatus.Success => Ok(new JoinClubResponse(
                outcome.ClubId!.Value,
                outcome.Name!,
                outcome.Description,
                outcome.Role!,
                outcome.JoinedAtUtc!.Value)),
            JoinClubStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            JoinClubStatus.NotFound => NotFound(new { error = "invalid_code", detail = outcome.Violation }),
            JoinClubStatus.Expired => StatusCode(StatusCodes.Status410Gone, new { error = "expired_code", detail = outcome.Violation }),
            JoinClubStatus.AlreadyMember => Conflict(new { error = "already_member", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "join_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Retrieves clubs for the authenticated member.
    /// 200 → list of clubs · 401 → unauthenticated.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<ClubMembershipSummary>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetClubs(CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (clubRepository is null)
        {
            return Ok(Array.Empty<ClubMembershipSummary>());
        }

        var clubs = await clubRepository.GetClubsForMemberAsync(validation.MemberId.Value, cancellationToken).ConfigureAwait(false);
        return Ok(clubs);
    }

    /// <summary>
    /// "Club details" (INC-71): Club Admins change the club's name, description, type, address,
    /// colour, contact email and website. 200 → the club as the admin sees it · 400 → invalid ·
    /// 401 → unauthenticated · 403 → not a Club Admin · 404 → club not found.
    /// </summary>
    [HttpPut("{id:guid}/details")]
    public async Task<IActionResult> UpdateClubDetails(
        [FromRoute] Guid id,
        [FromBody] UpdateClubDetailsRequest request,
        [FromServices] UpdateClubDetailsUseCase updateClubDetailsUseCase,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var validation = _jwtTokenService.ValidateToken(authHeader["Bearer ".Length..].Trim());
        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var outcome = await updateClubDetailsUseCase.ExecuteAsync(new UpdateClubDetailsCommand(
            id, validation.MemberId.Value, request.Name, request.Description, request.Type, request.Address,
            request.Colour, request.ContactEmail, request.Website), cancellationToken).ConfigureAwait(false);

        if (outcome.Status != UpdateClubDetailsStatus.Success)
        {
            return outcome.Status switch
            {
                UpdateClubDetailsStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Error }),
                UpdateClubDetailsStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Error }),
                _ => NotFound(new { error = "not_found", detail = outcome.Error }),
            };
        }

        var summary = clubRepository is null
            ? null
            : await clubRepository.GetClubForMemberAsync(id, validation.MemberId.Value, cancellationToken).ConfigureAwait(false);
        return Ok(summary);
    }

    /// <summary>
    /// Retrieves details of a specific club workspace for the authenticated member.
    /// Enforces tenant isolation: 200 → club details · 401 → unauthenticated · 403 → forbidden (not a member) · 404 → club not found.
    /// </summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(ClubMembershipSummary), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetClubById([FromRoute] Guid id, CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (clubRepository is null)
        {
            return NotFound(new { error = "not_found", detail = "Club not found." });
        }

        // Verify if club exists at all
        var club = await clubRepository.GetByIdAsync(id, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return NotFound(new { error = "not_found", detail = "Club not found." });
        }

        // Verify tenant isolation: does the authenticated member belong to this club?
        var summary = await clubRepository.GetClubForMemberAsync(id, validation.MemberId.Value, cancellationToken).ConfigureAwait(false);
        if (summary is null)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = "You do not have access to this club workspace." });
        }

        return Ok(summary);
    }

    /// <summary>Response item for <c>GET /api/clubs/{id}/members</c>.</summary>
    public sealed record ClubMemberResponse(
        Guid MemberId,
        string DisplayName,
        string Email,
        string Role,
        DateTimeOffset JoinedAtUtc);

    /// <summary>
    /// Retrieves all members of the specified club workspace.
    /// Enforces strict admin authorization and tenant isolation:
    /// 200 → members list · 401 → unauthenticated · 403 → forbidden (not a Club Admin of this club) · 404 → club not found.
    /// </summary>
    [HttpGet("{id:guid}/members")]
    [ProducesResponseType(typeof(IEnumerable<ClubMemberResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetClubMembers([FromRoute] Guid id, CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (getClubMembersUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Member retrieval service is unavailable." });
        }

        var query = new GetClubMembersQuery
        {
            ClubId = id,
            RequestingMemberId = validation.MemberId.Value
        };

        var outcome = await getClubMembersUseCase.ExecuteAsync(query, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            GetClubMembersStatus.Success => Ok(outcome.Members.Select(m => new ClubMemberResponse(
                m.MemberId,
                m.DisplayName,
                m.Email,
                m.Role,
                m.JoinedAtUtc))),
            GetClubMembersStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            GetClubMembersStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            GetClubMembersStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "retrieval_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Request body for <c>PATCH /api/clubs/{id}/members/{memberId}/role</c>.</summary>
    public sealed record UpdateMemberRoleRequest(
        [property: JsonPropertyName("role")] string? Role);

    /// <summary>
    /// Updates the role of a club member (e.g. promoting a "Club Member" to "Club Admin").
    /// Requires the authenticated user to be a "Club Admin" of the specified club.
    /// 200 → role updated · 400 → invalid input · 401 → unauthenticated · 403 → forbidden · 404 → not found.
    /// </summary>
    [HttpPatch("{id:guid}/members/{memberId:guid}/role")]
    [ProducesResponseType(typeof(ClubMemberResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateMemberRole(
        [FromRoute] Guid id,
        [FromRoute] Guid memberId,
        [FromBody] UpdateMemberRoleRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (updateMemberRoleUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Member role management service is unavailable." });
        }

        var command = new UpdateMemberRoleCommand
        {
            ClubId = id,
            RequestingMemberId = validation.MemberId.Value,
            TargetMemberId = memberId,
            Role = request?.Role ?? string.Empty
        };

        var outcome = await updateMemberRoleUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            UpdateMemberRoleStatus.Success => Ok(new ClubMemberResponse(
                outcome.Member!.MemberId,
                outcome.Member.DisplayName,
                outcome.Member.Email,
                outcome.Member.Role,
                outcome.Member.JoinedAtUtc)),
            UpdateMemberRoleStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            UpdateMemberRoleStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            UpdateMemberRoleStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "update_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Removes a member from the club workspace, immediately revoking their access to the club and its data.
    /// Requires the authenticated user to be a "Club Admin" of the specified club.
    /// 204 → member removed · 400 → invalid input or cannot remove sole admin · 401 → unauthenticated · 403 → forbidden · 404 → not found.
    /// </summary>
    [HttpDelete("{id:guid}/members/{memberId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RemoveMember(
        [FromRoute] Guid id,
        [FromRoute] Guid memberId,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (removeClubMemberUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Member removal service is unavailable." });
        }

        var command = new RemoveClubMemberCommand
        {
            ClubId = id,
            RequestingMemberId = validation.MemberId.Value,
            TargetMemberId = memberId
        };

        var outcome = await removeClubMemberUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            RemoveClubMemberStatus.Success => NoContent(),
            RemoveClubMemberStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            RemoveClubMemberStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            RemoveClubMemberStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "removal_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Request body for <c>POST /api/clubs/{id}/events</c>.</summary>
    public sealed record CreateClubEventRequest(
        [property: JsonPropertyName("title")] string? Title,
        [property: JsonPropertyName("description")] string? Description,
        [property: JsonPropertyName("location")] string? Location,
        [property: JsonPropertyName("startTimeUtc")] DateTimeOffset StartTimeUtc,
        [property: JsonPropertyName("endTimeUtc")] DateTimeOffset EndTimeUtc,
        [property: JsonPropertyName("mode")] string? Mode = null,
        [property: JsonPropertyName("onlineUrl")] string? OnlineUrl = null);

    /// <summary>Attendee item representation for event RSVP (INC-26).</summary>
    public sealed record ClubEventAttendeeResponse(
        Guid MemberId,
        string DisplayName,
        string Email,
        DateTimeOffset RsvpAtUtc);

    /// <summary>Response item for <c>GET /api/clubs/{id}/events</c>.</summary>
    public sealed record ClubEventResponse(
        Guid Id,
        Guid ClubId,
        string Title,
        string? Description,
        string? Location,
        DateTimeOffset StartTimeUtc,
        DateTimeOffset EndTimeUtc,
        Guid CreatedByMemberId,
        DateTimeOffset CreatedAtUtc,
        int AttendeeCount = 0,
        bool IsAttending = false,
        IReadOnlyList<ClubEventAttendeeResponse>? Attendees = null,
        string Mode = "on_site",
        string? OnlineUrl = null);

    private static ClubEventResponse MapToEventResponse(ClubEvent e, Guid requestingMemberId)
    {
        var attendeeList = (e.Attendees ?? Array.Empty<ClubEventAttendee>())
            .Select(a => new ClubEventAttendeeResponse(
                a.MemberId,
                string.IsNullOrWhiteSpace(a.Member?.DisplayName) ? string.Empty : a.Member.DisplayName,
                a.Member?.Email ?? string.Empty,
                a.RsvpAtUtc))
            .ToList();

        var isAttending = (e.Attendees ?? Array.Empty<ClubEventAttendee>())
            .Any(a => a.MemberId == requestingMemberId);

        return new ClubEventResponse(
            e.Id,
            e.ClubId,
            e.Title,
            e.Description,
            e.Location,
            e.StartTimeUtc,
            e.EndTimeUtc,
            e.CreatedByMemberId,
            e.CreatedAtUtc,
            attendeeList.Count,
            isAttending,
            attendeeList,
            e.Mode,
            e.OnlineUrl);
    }

    /// <summary>
    /// Retrieves scheduled events for the specified club workspace (INC-23).
    /// Filterable by year and month.
    /// Enforces tenant isolation: only authenticated members of the club can view its calendar.
    /// 200 → events list · 400 → invalid year/month · 401 → unauthenticated · 403 → forbidden · 404 → club not found.
    /// </summary>
    [HttpGet("{id:guid}/events")]
    [ProducesResponseType(typeof(IEnumerable<ClubEventResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetClubEvents(
        [FromRoute] Guid id,
        [FromQuery] int? year,
        [FromQuery] int? month,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (getClubEventsUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Event retrieval service is unavailable." });
        }

        var query = new GetClubEventsQuery
        {
            ClubId = id,
            RequestingMemberId = validation.MemberId.Value,
            Year = year,
            Month = month
        };

        var outcome = await getClubEventsUseCase.ExecuteAsync(query, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            GetClubEventsStatus.Success => Ok(outcome.Events.Select(e => MapToEventResponse(e, validation.MemberId.Value))),
            GetClubEventsStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            GetClubEventsStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            GetClubEventsStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "retrieval_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Response item for <c>GET /api/clubs/{id}/tasks</c> (INC-27).</summary>
    public sealed record ClubTaskResponse(
        Guid Id,
        Guid ClubId,
        string Title,
        string? Description,
        string Status,
        Guid? AssigneeMemberId,
        string? AssigneeDisplayName,
        DateTimeOffset CreatedAtUtc,
        IReadOnlyList<TaskAssigneeResponse> Assignees,
        DateOnly? DueDate = null,
        Guid? EventId = null,
        string? EventTitle = null);

    /// <summary>One assignee of a task (INC-89), in the order they were assigned.</summary>
    public sealed record TaskAssigneeResponse(Guid MemberId, string DisplayName);

    private static string MapTaskStatus(ClubTaskStatus status) => status switch
    {
        ClubTaskStatus.InProgress => "in_progress",
        ClubTaskStatus.Done => "done",
        _ => "todo"
    };

    private static ClubTaskResponse MapToTaskResponse(ClubTask t)
    {
        // Fall back to the e-mail address when an assignee has no display name yet.
        var assignees = t.Assignees
            .OrderBy(a => a.AssignedAtUtc)
            .Select(a => new TaskAssigneeResponse(
                a.MemberId,
                a.Member is null ? string.Empty
                    : string.IsNullOrWhiteSpace(a.Member.DisplayName) ? a.Member.Email : a.Member.DisplayName))
            .ToList();
        var first = assignees.FirstOrDefault();

        // assigneeMemberId / assigneeDisplayName: the first assignee, kept for older clients.
        return new ClubTaskResponse(
            t.Id,
            t.ClubId,
            t.Title,
            t.Description,
            MapTaskStatus(t.Status),
            first?.MemberId,
            first?.DisplayName,
            t.CreatedAtUtc,
            assignees,
            t.DueDate,
            t.EventId,
            t.Event?.Title);
    }

    /// <summary>
    /// Retrieves the Kanban board tasks of the specified club workspace (INC-27).
    /// Enforces tenant isolation: only authenticated members of the club can view its tasks.
    /// 200 → task list · 401 → unauthenticated · 403 → forbidden · 404 → club not found.
    /// </summary>
    [HttpGet("{id:guid}/tasks")]
    [ProducesResponseType(typeof(IEnumerable<ClubTaskResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetClubTasks(
        [FromRoute] Guid id,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (getClubTasksUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Task retrieval service is unavailable." });
        }

        var query = new GetClubTasksQuery
        {
            ClubId = id,
            RequestingMemberId = validation.MemberId.Value
        };

        var outcome = await getClubTasksUseCase.ExecuteAsync(query, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            GetClubTasksStatus.Success => Ok(outcome.Tasks.Select(MapToTaskResponse)),
            GetClubTasksStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            GetClubTasksStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            GetClubTasksStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "retrieval_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Request body for <c>POST /api/clubs/{id}/tasks</c> (INC-37).</summary>
    public sealed record CreateClubTaskRequest(
        string? Title,
        string? Description,
        Guid? AssigneeMemberId,
        IReadOnlyList<Guid>? AssigneeMemberIds = null,
        DateOnly? DueDate = null,
        Guid? EventId = null);

    /// <summary>
    /// Creates a new task on the club's Kanban board (INC-37). The task starts in To Do.
    /// Only authenticated Club Admins of the club can create tasks; the optional assignee must be a club member.
    /// 201 → created task · 400 → invalid title, description or assignee · 401 → unauthenticated · 403 → forbidden · 404 → club not found.
    /// </summary>
    [HttpPost("{id:guid}/tasks")]
    [ProducesResponseType(typeof(ClubTaskResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CreateClubTask(
        [FromRoute] Guid id,
        [FromBody] CreateClubTaskRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (createClubTaskUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Task creation service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        // The creator always comes from the token, never from the request body.
        var command = new CreateClubTaskCommand
        {
            ClubId = id,
            AdminMemberId = validation.MemberId.Value,
            Title = request.Title ?? string.Empty,
            Description = request.Description,
            AssigneeMemberId = request.AssigneeMemberId,
            AssigneeMemberIds = request.AssigneeMemberIds,
            DueDate = request.DueDate,
            EventId = request.EventId
        };

        var outcome = await createClubTaskUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            CreateClubTaskStatus.Success => CreatedAtAction(
                nameof(GetClubTasks),
                new { id = outcome.Task!.ClubId },
                MapToTaskResponse(outcome.Task)),
            CreateClubTaskStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            CreateClubTaskStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            CreateClubTaskStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "creation_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Request body for <c>PUT /api/clubs/{id}/tasks/{taskId}</c> (INC-75). All fields are replaced:
    /// a missing <c>dueDate</c> or <c>eventId</c> clears it.
    /// </summary>
    public sealed record UpdateClubTaskRequest(string? Title, string? Description, DateOnly? DueDate, Guid? EventId);

    /// <summary>
    /// Edits a task's title, description, due date and linked event (INC-75). Club Admins only;
    /// the event must belong to the same club.
    /// 200 → updated task · 400 → invalid input or event of another club · 401 · 403 · 404 → club or task not found.
    /// </summary>
    [HttpPut("{id:guid}/tasks/{taskId:guid}")]
    [ProducesResponseType(typeof(ClubTaskResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateClubTask(
        [FromRoute] Guid id,
        [FromRoute] Guid taskId,
        [FromBody] UpdateClubTaskRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var validation = _jwtTokenService.ValidateToken(authHeader["Bearer ".Length..].Trim());
        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (updateClubTaskDetailsUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Task editing service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var outcome = await updateClubTaskDetailsUseCase.ExecuteAsync(new UpdateClubTaskDetailsCommand
        {
            ClubId = id,
            TaskId = taskId,
            AdminMemberId = validation.MemberId.Value,
            Title = request.Title ?? string.Empty,
            Description = request.Description,
            DueDate = request.DueDate,
            EventId = request.EventId
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            UpdateClubTaskDetailsStatus.Success => Ok(MapToTaskResponse(outcome.Task!)),
            UpdateClubTaskDetailsStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            UpdateClubTaskDetailsStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            _ => BadRequest(new { error = "invalid_input", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Request body for <c>PUT /api/clubs/{id}/tasks/{taskId}/assignee</c> (INC-38, INC-89).
    /// <c>assigneeMemberIds</c> replaces all assignees (an empty list clears them; at most 5).
    /// The single <c>assigneeMemberId</c> (null clears) is still accepted for older clients.
    /// </summary>
    public sealed record AssignClubTaskRequest(Guid? AssigneeMemberId, IReadOnlyList<Guid>? AssigneeMemberIds = null);

    /// <summary>
    /// Assigns, reassigns or clears the assignee of an existing task (INC-38).
    /// Only authenticated Club Admins of the club can change assignments; the assignee must be a club member.
    /// 200 → updated task · 400 → assignee not in club · 401 → unauthenticated · 403 → forbidden · 404 → club or task not found.
    /// </summary>
    [HttpPut("{id:guid}/tasks/{taskId:guid}/assignee")]
    [ProducesResponseType(typeof(ClubTaskResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> AssignClubTask(
        [FromRoute] Guid id,
        [FromRoute] Guid taskId,
        [FromBody] AssignClubTaskRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (assignClubTaskUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Task assignment service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var outcome = await assignClubTaskUseCase.ExecuteAsync(new AssignClubTaskCommand
        {
            ClubId = id,
            TaskId = taskId,
            AdminMemberId = validation.MemberId.Value,
            AssigneeMemberId = request.AssigneeMemberId,
            AssigneeMemberIds = request.AssigneeMemberIds
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            AssignClubTaskStatus.Success => Ok(MapToTaskResponse(outcome.Task!)),
            AssignClubTaskStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            AssignClubTaskStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            AssignClubTaskStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "assignment_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Request body for <c>PUT /api/clubs/{id}/tasks/{taskId}/status</c> (INC-35): <c>todo</c>, <c>in_progress</c> or <c>done</c>.</summary>
    public sealed record UpdateClubTaskStatusRequest(string? Status);

    /// <summary>
    /// Moves a task to To Do, In Progress or Done (INC-35; drag and drop in INC-36 uses the same endpoint).
    /// Only the task's assignee and Club Admins may change the status; unassigned tasks only Club Admins (INC-103).
    /// 200 → updated task · 400 → unknown status · 401 → unauthenticated · 403 → not a club member, or not the assignee or an admin · 404 → club or task not found.
    /// </summary>
    [HttpPut("{id:guid}/tasks/{taskId:guid}/status")]
    [ProducesResponseType(typeof(ClubTaskResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateClubTaskStatus(
        [FromRoute] Guid id,
        [FromRoute] Guid taskId,
        [FromBody] UpdateClubTaskStatusRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (updateClubTaskStatusUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Task status service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var outcome = await updateClubTaskStatusUseCase.ExecuteAsync(new UpdateClubTaskStatusCommand
        {
            ClubId = id,
            TaskId = taskId,
            MemberId = validation.MemberId.Value,
            Status = request.Status ?? string.Empty
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            UpdateClubTaskStatusStatus.Success => Ok(MapToTaskResponse(outcome.Task!)),
            UpdateClubTaskStatusStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            UpdateClubTaskStatusStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            UpdateClubTaskStatusStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "status_update_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Response item for <c>GET /api/clubs/{id}/tasks/{taskId}/comments</c> (INC-39).</summary>
    public sealed record TaskCommentResponse(
        Guid Id,
        Guid TaskId,
        Guid AuthorMemberId,
        string AuthorDisplayName,
        string Body,
        DateTimeOffset CreatedAtUtc);

    private static TaskCommentResponse MapToCommentResponse(TaskComment c)
    {
        // Fall back to the e-mail address when the author has no display name yet.
        var authorName = c.Author is null
            ? string.Empty
            : string.IsNullOrWhiteSpace(c.Author.DisplayName) ? c.Author.Email : c.Author.DisplayName;

        return new TaskCommentResponse(c.Id, c.TaskId, c.AuthorMemberId, authorName, c.Body, c.CreatedAtUtc);
    }

    /// <summary>
    /// Reads the discussion of a task, oldest comment first (INC-39).
    /// Only authenticated members of the club can read it.
    /// 200 → comments · 401 → unauthenticated · 403 → not a club member · 404 → club or task not found.
    /// </summary>
    [HttpGet("{id:guid}/tasks/{taskId:guid}/comments")]
    [ProducesResponseType(typeof(IEnumerable<TaskCommentResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetTaskComments(
        [FromRoute] Guid id,
        [FromRoute] Guid taskId,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (getTaskCommentsUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Task comment service is unavailable." });
        }

        var outcome = await getTaskCommentsUseCase.ExecuteAsync(new GetTaskCommentsQuery
        {
            ClubId = id,
            TaskId = taskId,
            RequestingMemberId = validation.MemberId.Value
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            GetTaskCommentsStatus.Success => Ok(outcome.Comments.Select(MapToCommentResponse)),
            GetTaskCommentsStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            GetTaskCommentsStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            GetTaskCommentsStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "retrieval_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Request body for <c>POST /api/clubs/{id}/tasks/{taskId}/comments</c> (INC-40).
    /// Only the text is read: the author always comes from the login token.
    /// </summary>
    public sealed record AddTaskCommentRequest(string? Body);

    /// <summary>
    /// Adds a comment to a task (INC-40). Any authenticated member of the club may comment.
    /// 201 → saved comment · 400 → blank or too long · 401 → unauthenticated · 403 → not a club member · 404 → club or task not found.
    /// </summary>
    [HttpPost("{id:guid}/tasks/{taskId:guid}/comments")]
    [ProducesResponseType(typeof(TaskCommentResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> AddTaskComment(
        [FromRoute] Guid id,
        [FromRoute] Guid taskId,
        [FromBody] AddTaskCommentRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (addTaskCommentUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Task comment service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var outcome = await addTaskCommentUseCase.ExecuteAsync(new AddTaskCommentCommand
        {
            ClubId = id,
            TaskId = taskId,
            AuthorMemberId = validation.MemberId.Value,
            Body = request.Body ?? string.Empty
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            AddTaskCommentStatus.Success => CreatedAtAction(
                nameof(GetTaskComments),
                new { id, taskId },
                MapToCommentResponse(outcome.Comment!)),
            AddTaskCommentStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            AddTaskCommentStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            AddTaskCommentStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "comment_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Response item for <c>GET /api/clubs/{id}/inventory</c> (INC-41). Status is "available" or "borrowed".</summary>
    public sealed record InventoryItemResponse(
        Guid Id,
        Guid ClubId,
        string Name,
        string? Description,
        string Category,
        string? Location,
        bool CanBeBorrowed,
        int MaxLoanDays,
        string Status,
        DateTimeOffset CreatedAtUtc,
        ItemLoanResponse? CurrentLoan,
        ItemReturnResponse? LastReturn);

    /// <summary>The last return of an available item: who borrowed it and who pressed Return (INC-34); <c>null</c> when never borrowed.</summary>
    public sealed record ItemReturnResponse(
        Guid BorrowerMemberId,
        string? BorrowerDisplayName,
        Guid? ReturnedByMemberId,
        string? ReturnedByDisplayName,
        DateTimeOffset ReturnedAtUtc);

    /// <summary>Display name of a member, or their e-mail address when they have none yet.</summary>
    private static string? NameOf(Member? member) =>
        member is null ? null : string.IsNullOrWhiteSpace(member.DisplayName) ? member.Email : member.DisplayName;

    /// <summary>
    /// The open loan of a borrowed item (INC-43, INC-44); <c>null</c> for available items.
    /// The borrower's name is their display name, or their e-mail address when they have none yet (INC-42).
    /// </summary>
    public sealed record ItemLoanResponse(
        Guid BorrowerMemberId,
        string? BorrowerDisplayName,
        DateTimeOffset BorrowedAtUtc,
        DateOnly ExpectedReturnDate);

    private static InventoryItemResponse MapToInventoryResponse(InventoryItem item)
    {
        var openLoan = item.Loans.FirstOrDefault(l => l.ReturnedAtUtc is null);
        var lastReturn = openLoan is null
            ? item.Loans.Where(l => l.ReturnedAtUtc is not null).OrderByDescending(l => l.ReturnedAtUtc).FirstOrDefault()
            : null;
        return new InventoryItemResponse(
            item.Id,
            item.ClubId,
            item.Name,
            item.Description,
            item.Category,
            item.Location,
            item.CanBeBorrowed,
            item.MaxLoanDays,
            openLoan is null ? "available" : "borrowed",
            item.CreatedAtUtc,
            openLoan is null
                ? null
                : new ItemLoanResponse(
                    openLoan.BorrowerMemberId,
                    NameOf(openLoan.Borrower),
                    openLoan.BorrowedAtUtc,
                    openLoan.ExpectedReturnDate),
            lastReturn is null
                ? null
                : new ItemReturnResponse(
                    lastReturn.BorrowerMemberId,
                    NameOf(lastReturn.Borrower),
                    lastReturn.ReturnedByMemberId,
                    NameOf(lastReturn.ReturnedBy),
                    lastReturn.ReturnedAtUtc!.Value));
    }

    /// <summary>
    /// Lists the inventory of a club with each item's status, ordered by name (INC-41).
    /// Only authenticated members of the club can see it.
    /// 200 → items · 401 → unauthenticated · 403 → not a club member · 404 → club not found.
    /// </summary>
    [HttpGet("{id:guid}/inventory")]
    [ProducesResponseType(typeof(IEnumerable<InventoryItemResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetClubInventory(
        [FromRoute] Guid id,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (getClubInventoryUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Inventory service is unavailable." });
        }

        var outcome = await getClubInventoryUseCase.ExecuteAsync(new GetClubInventoryQuery
        {
            ClubId = id,
            RequestingMemberId = validation.MemberId.Value
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            GetClubInventoryStatus.Success => Ok(outcome.Items.Select(MapToInventoryResponse)),
            GetClubInventoryStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            GetClubInventoryStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            GetClubInventoryStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "retrieval_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Request body for <c>POST /api/clubs/{id}/inventory</c> (INC-32). Category, location, whether it can be borrowed,
    /// longest loan in days and quantity are optional (INC-92): defaults are "other", none, yes, 14 days and 1.
    /// </summary>
    public sealed record AddInventoryItemRequest(
        string? Name,
        string? Description,
        string? Category = null,
        string? Location = null,
        bool? CanBeBorrowed = null,
        int? MaxLoanDays = null,
        int? Quantity = null);

    /// <summary>
    /// Adds items to the club's inventory (INC-32, INC-92). Only authenticated Club Admins of the club can add items.
    /// 201 → the created items, all Available (several numbered items when quantity &gt; 1) ·
    /// 400 → invalid name, description, category, location, longest loan or quantity · 401 → unauthenticated · 403 → not a Club Admin · 404 → club not found.
    /// </summary>
    [HttpPost("{id:guid}/inventory")]
    [ProducesResponseType(typeof(IEnumerable<InventoryItemResponse>), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> AddInventoryItem(
        [FromRoute] Guid id,
        [FromBody] AddInventoryItemRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (addInventoryItemUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Inventory service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var outcome = await addInventoryItemUseCase.ExecuteAsync(new AddInventoryItemCommand
        {
            ClubId = id,
            AdminMemberId = validation.MemberId.Value,
            Name = request.Name ?? string.Empty,
            Description = request.Description,
            Category = request.Category,
            Location = request.Location,
            CanBeBorrowed = request.CanBeBorrowed ?? true,
            MaxLoanDays = request.MaxLoanDays,
            Quantity = request.Quantity ?? 1
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            AddInventoryItemStatus.Success => CreatedAtAction(
                nameof(GetClubInventory),
                new { id },
                outcome.Items.Select(MapToInventoryResponse)),
            AddInventoryItemStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            AddInventoryItemStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            AddInventoryItemStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "creation_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Request body for <c>POST /api/clubs/{id}/inventory/{itemId}/borrow</c> (INC-43, INC-44). Date as yyyy-MM-dd.</summary>
    public sealed record BorrowInventoryItemRequest(DateOnly? ExpectedReturnDate);

    /// <summary>
    /// Borrows an available item for the authenticated member until the expected return date (INC-43, INC-44).
    /// 200 → the item, now borrowed · 400 → missing or past return date · 401 → unauthenticated ·
    /// 403 → not a club member · 404 → club or item not found · 409 → the item is already borrowed.
    /// </summary>
    [HttpPost("{id:guid}/inventory/{itemId:guid}/borrow")]
    [ProducesResponseType(typeof(InventoryItemResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> BorrowInventoryItem(
        [FromRoute] Guid id,
        [FromRoute] Guid itemId,
        [FromBody] BorrowInventoryItemRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (borrowInventoryItemUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Inventory service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var outcome = await borrowInventoryItemUseCase.ExecuteAsync(new BorrowInventoryItemCommand
        {
            ClubId = id,
            ItemId = itemId,
            BorrowerMemberId = validation.MemberId.Value,
            ExpectedReturnDate = request.ExpectedReturnDate
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            BorrowInventoryItemStatus.Success => Ok(MapToInventoryResponse(outcome.Item!)),
            BorrowInventoryItemStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            BorrowInventoryItemStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            BorrowInventoryItemStatus.Conflict => Conflict(new { error = "already_borrowed", detail = outcome.Violation }),
            BorrowInventoryItemStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "borrow_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Returns a borrowed item (INC-34): the borrower, or a Club Admin of the club on their behalf.
    /// 200 → the item, now available · 401 → unauthenticated · 403 → not a club member, or neither borrower nor admin ·
    /// 404 → club or item not found · 409 → the item is not borrowed.
    /// </summary>
    [HttpPost("{id:guid}/inventory/{itemId:guid}/return")]
    [ProducesResponseType(typeof(InventoryItemResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ReturnInventoryItem(
        [FromRoute] Guid id,
        [FromRoute] Guid itemId,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (returnInventoryItemUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Inventory service is unavailable." });
        }

        var outcome = await returnInventoryItemUseCase.ExecuteAsync(new ReturnInventoryItemCommand
        {
            ClubId = id,
            ItemId = itemId,
            MemberId = validation.MemberId.Value
        }, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            ReturnInventoryItemStatus.Success => Ok(MapToInventoryResponse(outcome.Item!)),
            ReturnInventoryItemStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            ReturnInventoryItemStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            ReturnInventoryItemStatus.Conflict => Conflict(new { error = "not_borrowed", detail = outcome.Violation }),
            ReturnInventoryItemStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "return_failed", detail = outcome.Violation })
        };
    }

    /// <summary>
    /// Schedules a new event for the specified club workspace (INC-24).
    /// Enforces multi-tenant authorization: only authenticated Club Admins of the club can schedule events.
    /// 201 → created event · 400 → invalid title / time bounds · 401 → unauthenticated · 403 → forbidden · 404 → club not found.
    /// </summary>
    [HttpPost("{id:guid}/events")]
    [ProducesResponseType(typeof(ClubEventResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CreateClubEvent(
        [FromRoute] Guid id,
        [FromBody] CreateClubEventRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (createClubEventUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Event creation service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var command = new CreateClubEventCommand
        {
            ClubId = id,
            AdminMemberId = validation.MemberId.Value,
            Title = request.Title ?? string.Empty,
            Description = request.Description,
            Location = request.Location,
            Mode = request.Mode,
            OnlineUrl = request.OnlineUrl,
            StartTimeUtc = request.StartTimeUtc,
            EndTimeUtc = request.EndTimeUtc
        };

        var outcome = await createClubEventUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            CreateClubEventStatus.Success => CreatedAtAction(
                nameof(GetClubEvents),
                new { id = outcome.Event!.ClubId },
                MapToEventResponse(outcome.Event, validation.MemberId.Value)),
            CreateClubEventStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.Violation }),
            CreateClubEventStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.Violation }),
            CreateClubEventStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.Violation }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "creation_failed", detail = outcome.Violation })
        };
    }

    /// <summary>Request body for <c>PUT /api/clubs/{id}/events/{eventId}</c> (INC-25).</summary>
    public sealed record UpdateClubEventRequest(
        [property: JsonPropertyName("title")] string? Title,
        [property: JsonPropertyName("description")] string? Description,
        [property: JsonPropertyName("location")] string? Location,
        [property: JsonPropertyName("startTimeUtc")] DateTimeOffset StartTimeUtc,
        [property: JsonPropertyName("endTimeUtc")] DateTimeOffset EndTimeUtc,
        [property: JsonPropertyName("mode")] string? Mode = null,
        [property: JsonPropertyName("onlineUrl")] string? OnlineUrl = null);

    /// <summary>
    /// Updates a scheduled event in the club workspace (INC-25).
    /// Enforces multi-tenant authorization: only authenticated Club Admins of the club can update events.
    /// 200 → updated event · 400 → validation error · 401 → unauthenticated · 403 → forbidden · 404 → club or event not found.
    /// </summary>
    [HttpPut("{id:guid}/events/{eventId:guid}")]
    [ProducesResponseType(typeof(ClubEventResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateClubEvent(
        [FromRoute] Guid id,
        [FromRoute] Guid eventId,
        [FromBody] UpdateClubEventRequest request,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (updateClubEventUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "Event update service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var command = new UpdateClubEventCommand(
            ClubId: id,
            EventId: eventId,
            AdminMemberId: validation.MemberId.Value,
            Title: request.Title ?? string.Empty,
            Description: request.Description,
            Location: request.Location,
            StartTimeUtc: request.StartTimeUtc,
            EndTimeUtc: request.EndTimeUtc,
            Mode: request.Mode,
            OnlineUrl: request.OnlineUrl);

        var outcome = await updateClubEventUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            UpdateClubEventStatus.Success => Ok(MapToEventResponse(outcome.Event!, validation.MemberId.Value)),
            UpdateClubEventStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.ErrorMessage }),
            UpdateClubEventStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.ErrorMessage }),
            UpdateClubEventStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.ErrorMessage }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "update_failed", detail = outcome.ErrorMessage })
        };
    }

    /// <summary>Request body for <c>POST /api/clubs/{id}/events/{eventId}/rsvp</c> (INC-26).</summary>
    public sealed record EventRsvpRequest(
        [property: JsonPropertyName("isAttending")] bool IsAttending);

    /// <summary>
    /// Records or cancels an RSVP attendance for a scheduled event (INC-26).
    /// Enforces multi-tenant isolation: only active members of the requested club can RSVP.
    /// 200 → updated event response · 400 → invalid input · 401 → unauthenticated · 403 → forbidden · 404 → not found.
    /// </summary>
    [HttpPost("{id:guid}/events/{eventId:guid}/rsvp")]
    [ProducesResponseType(typeof(ClubEventResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetEventRsvp(
        [FromRoute] Guid id,
        [FromRoute] Guid eventId,
        [FromBody] EventRsvpRequest request,
        [FromServices] SetEventRsvpUseCase setEventRsvpUseCase,
        CancellationToken cancellationToken)
    {
        var authHeader = Request?.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(authHeader) || !authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "unauthorized", detail = "Authorization header is missing or malformed." });
        }

        var token = authHeader["Bearer ".Length..].Trim();
        var validation = _jwtTokenService.ValidateToken(token);

        if (validation.Status == JwtValidationStatus.Expired)
        {
            return Unauthorized(new { error = "token_expired", detail = "The session has expired. Please log in again." });
        }

        if (validation.Status != JwtValidationStatus.Valid || validation.MemberId is null)
        {
            return Unauthorized(new { error = "invalid_token", detail = "The provided token is invalid." });
        }

        if (setEventRsvpUseCase is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "service_unavailable", detail = "RSVP service is unavailable." });
        }

        if (request is null)
        {
            return BadRequest(new { error = "invalid_input", detail = "Request body is required." });
        }

        var command = new SetEventRsvpCommand(
            ClubId: id,
            EventId: eventId,
            MemberId: validation.MemberId.Value,
            IsAttending: request.IsAttending);

        var outcome = await setEventRsvpUseCase.ExecuteAsync(command, cancellationToken).ConfigureAwait(false);

        return outcome.Status switch
        {
            SetEventRsvpStatus.Success => Ok(MapToEventResponse(outcome.Event!, validation.MemberId.Value)),
            SetEventRsvpStatus.NotFound => NotFound(new { error = "not_found", detail = outcome.ErrorMessage }),
            SetEventRsvpStatus.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = "forbidden", detail = outcome.ErrorMessage }),
            SetEventRsvpStatus.InvalidInput => BadRequest(new { error = "invalid_input", detail = outcome.ErrorMessage }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "rsvp_failed", detail = outcome.ErrorMessage })
        };
    }
}
