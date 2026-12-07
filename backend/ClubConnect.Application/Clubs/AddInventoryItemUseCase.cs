using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for adding an item to a club's inventory (INC-32).
/// Only Club Admins of the club can add items. A new item has no loans, so it is Available.
/// </summary>
public class AddInventoryItemUseCase(IClubRepository clubRepository)
{
    public async Task<AddInventoryItemOutcome> ExecuteAsync(
        AddInventoryItemCommand command,
        CancellationToken cancellationToken = default)
    {
        if (command is null)
        {
            return AddInventoryItemOutcome.InvalidInput("Command cannot be null.");
        }

        if (command.ClubId == Guid.Empty || command.AdminMemberId == Guid.Empty)
        {
            return AddInventoryItemOutcome.InvalidInput("Club and member IDs must be valid non-empty GUIDs.");
        }

        if (string.IsNullOrWhiteSpace(command.Name))
        {
            return AddInventoryItemOutcome.InvalidInput("Item name is required.");
        }

        var name = command.Name.Trim();
        if (name.Length > InventoryItem.MaxNameLength)
        {
            return AddInventoryItemOutcome.InvalidInput($"Item name cannot exceed {InventoryItem.MaxNameLength} characters.");
        }

        var description = string.IsNullOrWhiteSpace(command.Description) ? null : command.Description.Trim();
        if (description is not null && description.Length > InventoryItem.MaxDescriptionLength)
        {
            return AddInventoryItemOutcome.InvalidInput($"Item description cannot exceed {InventoryItem.MaxDescriptionLength} characters.");
        }

        var club = await clubRepository.GetByIdAsync(command.ClubId, cancellationToken).ConfigureAwait(false);
        if (club is null)
        {
            return AddInventoryItemOutcome.NotFound();
        }

        var isAdmin = await clubRepository.IsClubAdminAsync(command.ClubId, command.AdminMemberId, cancellationToken).ConfigureAwait(false);
        if (!isAdmin)
        {
            return AddInventoryItemOutcome.Forbidden();
        }

        var item = new InventoryItem
        {
            ClubId = command.ClubId,
            Name = name,
            Description = description
        };

        var created = await clubRepository.AddInventoryItemAsync(item, cancellationToken).ConfigureAwait(false);
        return AddInventoryItemOutcome.Success(created);
    }
}
