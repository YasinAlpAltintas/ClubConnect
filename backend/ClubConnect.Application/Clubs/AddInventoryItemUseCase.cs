using ClubConnect.Domain.Abstractions;
using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Use case for adding an item to a club's inventory (INC-32).
/// Only Club Admins of the club can add items. A new item has no loans, so it is Available.
/// The admin also sets the category, where it is kept, whether it can be borrowed and the longest loan;
/// adding more than one creates numbered items, each with its own status (INC-92).
/// </summary>
public class AddInventoryItemUseCase(IClubRepository clubRepository)
{
    /// <summary>The most items that can be added at once.</summary>
    public const int MaxQuantity = 20;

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

        var category = string.IsNullOrWhiteSpace(command.Category) ? InventoryItem.DefaultCategory : command.Category.Trim();
        if (!InventoryItem.Categories.Contains(category))
        {
            return AddInventoryItemOutcome.InvalidInput("Unknown item category.");
        }

        var location = string.IsNullOrWhiteSpace(command.Location) ? null : command.Location.Trim();
        if (location is not null && location.Length > InventoryItem.MaxLocationLength)
        {
            return AddInventoryItemOutcome.InvalidInput($"Where the item is kept cannot exceed {InventoryItem.MaxLocationLength} characters.");
        }

        var maxLoanDays = command.MaxLoanDays ?? InventoryItem.DefaultMaxLoanDays;
        if (!InventoryItem.MaxLoanDayOptions.Contains(maxLoanDays))
        {
            return AddInventoryItemOutcome.InvalidInput("The longest loan must be 1 week, 2 weeks, 1 month or 2 months.");
        }

        if (command.Quantity < 1 || command.Quantity > MaxQuantity)
        {
            return AddInventoryItemOutcome.InvalidInput($"You can add 1 to {MaxQuantity} items at once.");
        }

        // Numbered names ("Walkie-talkie 12") must still fit.
        var names = command.Quantity == 1
            ? new[] { name }
            : Enumerable.Range(1, command.Quantity).Select(n => $"{name} {n}").ToArray();
        if (names.Any(n => n.Length > InventoryItem.MaxNameLength))
        {
            return AddInventoryItemOutcome.InvalidInput($"Item name cannot exceed {InventoryItem.MaxNameLength} characters.");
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

        var items = names
            .Select(itemName => new InventoryItem
            {
                ClubId = command.ClubId,
                Name = itemName,
                Description = description,
                Category = category,
                Location = location,
                CanBeBorrowed = command.CanBeBorrowed,
                MaxLoanDays = maxLoanDays
            })
            .ToList();

        var created = await clubRepository.AddInventoryItemsAsync(items, cancellationToken).ConfigureAwait(false);
        return AddInventoryItemOutcome.Success(created);
    }
}
