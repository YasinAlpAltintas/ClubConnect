namespace ClubConnect.Domain.Entities;

/// <summary>The editable fields of a task (INC-75), already checked by the use case.</summary>
public sealed record ClubTaskDetails(string Title, string? Description, DateOnly? DueDate, Guid? EventId);
