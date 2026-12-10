using ClubConnect.Domain.Abstractions;

namespace ClubConnect.Application.Clubs;

/// <summary>Checks the optional event a task is linked to (INC-75).</summary>
public static class TaskEventRules
{
    /// <summary>Returns the problem with the event id, or null when it is empty or an event of this club.</summary>
    public static async Task<string?> ValidateAsync(
        IClubRepository clubs,
        Guid clubId,
        Guid? eventId,
        CancellationToken cancellationToken)
    {
        if (eventId is not Guid id)
            return null;
        if (id == Guid.Empty)
            return "Event ID must be a valid non-empty GUID.";

        var clubEvent = await clubs.GetEventByIdAsync(clubId, id, cancellationToken).ConfigureAwait(false);
        return clubEvent is null ? "The selected event does not belong to this club." : null;
    }
}
