using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for an update task status command (INC-35).
/// </summary>
public enum UpdateClubTaskStatusStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="UpdateClubTaskStatusUseCase"/>.
/// </summary>
public sealed record UpdateClubTaskStatusOutcome
{
    public UpdateClubTaskStatusStatus Status { get; init; }

    public ClubTask? Task { get; init; }

    public string? Violation { get; init; }

    public static UpdateClubTaskStatusOutcome Success(ClubTask task) =>
        new() { Status = UpdateClubTaskStatusStatus.Success, Task = task };

    public static UpdateClubTaskStatusOutcome InvalidInput(string violation) =>
        new() { Status = UpdateClubTaskStatusStatus.InvalidInput, Violation = violation };

    public static UpdateClubTaskStatusOutcome NotFound(string violation) =>
        new() { Status = UpdateClubTaskStatusStatus.NotFound, Violation = violation };

    public static UpdateClubTaskStatusOutcome Forbidden(string violation = "You do not have access to this club workspace.") =>
        new() { Status = UpdateClubTaskStatusStatus.Forbidden, Violation = violation };

    public static UpdateClubTaskStatusOutcome Failure(string error) =>
        new() { Status = UpdateClubTaskStatusStatus.Failure, Violation = error };
}
