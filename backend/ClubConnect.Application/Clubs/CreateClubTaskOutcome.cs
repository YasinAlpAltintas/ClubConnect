using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for a create club task command (INC-37).
/// </summary>
public enum CreateClubTaskStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="CreateClubTaskUseCase"/>.
/// </summary>
public sealed record CreateClubTaskOutcome
{
    public CreateClubTaskStatus Status { get; init; }

    public ClubTask? Task { get; init; }

    public string? Violation { get; init; }

    public static CreateClubTaskOutcome Success(ClubTask createdTask) =>
        new()
        {
            Status = CreateClubTaskStatus.Success,
            Task = createdTask
        };

    public static CreateClubTaskOutcome InvalidInput(string violation) =>
        new() { Status = CreateClubTaskStatus.InvalidInput, Violation = violation };

    public static CreateClubTaskOutcome NotFound(string violation = "Club not found.") =>
        new() { Status = CreateClubTaskStatus.NotFound, Violation = violation };

    public static CreateClubTaskOutcome Forbidden(string violation = "Only Club Admins can create tasks.") =>
        new() { Status = CreateClubTaskStatus.Forbidden, Violation = violation };

    public static CreateClubTaskOutcome Failure(string error) =>
        new() { Status = CreateClubTaskStatus.Failure, Violation = error };
}
