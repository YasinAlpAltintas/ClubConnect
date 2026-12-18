using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

public enum UpdateClubDetailsStatus { Success, InvalidInput, Forbidden, NotFound }

public sealed record UpdateClubDetailsOutcome(UpdateClubDetailsStatus Status, Club? Club, string? Error);

public sealed record UpdateClubDetailsCommand(
    Guid ClubId,
    Guid AdminMemberId,
    string? Name,
    string? Description,
    string? Type,
    string? Address,
    string? Colour,
    string? ContactEmail,
    string? Website);

/// <summary>
/// "Club details" (INC-71): Club Admins change the name, description, type, address, colour,
/// contact email and website. The same rules as when the club is created.
/// </summary>
public class UpdateClubDetailsUseCase(IClubRepository clubRepository)
{
    public async Task<UpdateClubDetailsOutcome> ExecuteAsync(UpdateClubDetailsCommand command, CancellationToken cancellationToken = default)
    {
        static UpdateClubDetailsOutcome Invalid(string error) => new(UpdateClubDetailsStatus.InvalidInput, null, error);

        var name = command.Name?.Trim() ?? string.Empty;
        if (name.Length < CreateClubUseCase.MinNameLength) return Invalid($"Club name must be at least {CreateClubUseCase.MinNameLength} characters.");
        if (name.Length > CreateClubUseCase.MaxNameLength) return Invalid($"Club name cannot exceed {CreateClubUseCase.MaxNameLength} characters.");
        var description = string.IsNullOrWhiteSpace(command.Description) ? null : command.Description.Trim();
        if (description is not null && description.Length > CreateClubUseCase.MaxDescriptionLength)
            return Invalid($"Club description cannot exceed {CreateClubUseCase.MaxDescriptionLength} characters.");

        var details = ClubDetailRules.Resolve(command.Type, command.Address, command.Colour, command.ContactEmail, command.Website);
        if (details.Error is not null) return Invalid(details.Error);

        if (await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false) is null)
            return new(UpdateClubDetailsStatus.NotFound, null, "Club not found.");
        if (!await clubRepository.IsClubAdminAsync(command.ClubId, command.AdminMemberId, cancellationToken).ConfigureAwait(false))
            return new(UpdateClubDetailsStatus.Forbidden, null, "Only Club Admins can change the club details.");

        var club = await clubRepository.UpdateClubDetailsAsync(command.ClubId, new ClubDetails(
            name, description, details.Type, details.Address, details.Colour, details.ContactEmail, details.Website), cancellationToken).ConfigureAwait(false);
        return club is null
            ? new(UpdateClubDetailsStatus.NotFound, null, "Club not found.")
            : new(UpdateClubDetailsStatus.Success, club, null);
    }
}
