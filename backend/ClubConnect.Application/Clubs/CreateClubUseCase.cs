using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for creating a new club workspace and assigning the creator as Club Admin.
/// </summary>
public sealed class CreateClubUseCase(IClubRepository clubRepository)
{
    public const int MinNameLength = 2;
    public const int MaxNameLength = 100;
    public const int MaxDescriptionLength = 500;

    public async Task<CreateClubOutcome> ExecuteAsync(
        CreateClubCommand command,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(command);

        if (command.AdminMemberId == Guid.Empty)
        {
            return CreateClubOutcome.InvalidInput("Authenticated member ID is required.");
        }

        var trimmedName = command.Name?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return CreateClubOutcome.InvalidInput("Club name is required.");
        }

        if (trimmedName.Length < MinNameLength)
        {
            return CreateClubOutcome.InvalidInput($"Club name must be at least {MinNameLength} characters.");
        }

        if (trimmedName.Length > MaxNameLength)
        {
            return CreateClubOutcome.InvalidInput($"Club name cannot exceed {MaxNameLength} characters.");
        }

        var trimmedDescription = command.Description?.Trim();
        if (trimmedDescription is not null && trimmedDescription.Length > MaxDescriptionLength)
        {
            return CreateClubOutcome.InvalidInput($"Club description cannot exceed {MaxDescriptionLength} characters.");
        }

        var details = ClubDetailRules.Resolve(command.Type, command.Address, command.Colour, command.ContactEmail, command.Website);
        if (details.Error is not null)
        {
            return CreateClubOutcome.InvalidInput(details.Error);
        }

        try
        {
            var club = await clubRepository.CreateClubWithAdminAsync(
                trimmedName,
                trimmedDescription,
                command.AdminMemberId,
                cancellationToken).ConfigureAwait(false);

            // INC-71: the details are saved right after the club itself.
            if (details.Type is not null || details.Address is not null || details.Colour is not null
                || details.ContactEmail is not null || details.Website is not null)
            {
                await clubRepository.UpdateClubDetailsAsync(club.Id, new ClubDetails(
                    club.Name, club.Description, details.Type, details.Address, details.Colour, details.ContactEmail, details.Website),
                    cancellationToken).ConfigureAwait(false);
            }

            var initialInviteCode = club.Invites.FirstOrDefault()?.Code;

            return CreateClubOutcome.Success(
                club.Id,
                club.Name,
                club.Description,
                "Club Admin",
                club.CreatedAtUtc,
                initialInviteCode);
        }
        catch (Exception ex)
        {
            return CreateClubOutcome.Failure(ex.Message);
        }
    }
}
