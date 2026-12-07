using ClubConnect.Domain.Entities;

namespace ClubConnect.Application.Clubs;

/// <summary>
/// Status outcome for an add task comment command.
/// </summary>
public enum AddTaskCommentStatus
{
    Success,
    InvalidInput,
    NotFound,
    Forbidden,
    Failure
}

/// <summary>
/// Domain outcome returned by <see cref="AddTaskCommentUseCase"/>.
/// </summary>
public sealed record AddTaskCommentOutcome
{
    public AddTaskCommentStatus Status { get; init; }

    public TaskComment? Comment { get; init; }

    public string? Violation { get; init; }

    public static AddTaskCommentOutcome Success(TaskComment comment) =>
        new() { Status = AddTaskCommentStatus.Success, Comment = comment };

    public static AddTaskCommentOutcome InvalidInput(string violation) =>
        new() { Status = AddTaskCommentStatus.InvalidInput, Violation = violation };

    public static AddTaskCommentOutcome NotFound(string violation) =>
        new() { Status = AddTaskCommentStatus.NotFound, Violation = violation };

    public static AddTaskCommentOutcome Forbidden(string violation = "You do not have access to this club workspace.") =>
        new() { Status = AddTaskCommentStatus.Forbidden, Violation = violation };

    public static AddTaskCommentOutcome Failure(string error) =>
        new() { Status = AddTaskCommentStatus.Failure, Violation = error };
}
