using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for a get task comments query.
/// </summary>
public enum GetTaskCommentsStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="GetTaskCommentsUseCase"/>.
/// </summary>
public sealed record GetTaskCommentsOutcome
{
    public GetTaskCommentsStatus Status { get; init; }

    public IReadOnlyList<TaskComment> Comments { get; init; } = Array.Empty<TaskComment>();

    public string? Violation { get; init; }

    public static GetTaskCommentsOutcome Success(IReadOnlyList<TaskComment> comments) =>
        new() { Status = GetTaskCommentsStatus.Success, Comments = comments };

    public static GetTaskCommentsOutcome InvalidInput(string violation) =>
        new() { Status = GetTaskCommentsStatus.InvalidInput, Violation = violation };

    public static GetTaskCommentsOutcome NotFound(string violation) =>
        new() { Status = GetTaskCommentsStatus.NotFound, Violation = violation };

    public static GetTaskCommentsOutcome Forbidden(string violation = "You do not have access to this club workspace.") =>
        new() { Status = GetTaskCommentsStatus.Forbidden, Violation = violation };

    public static GetTaskCommentsOutcome Failure(string error) =>
        new() { Status = GetTaskCommentsStatus.Failure, Violation = error };
}
