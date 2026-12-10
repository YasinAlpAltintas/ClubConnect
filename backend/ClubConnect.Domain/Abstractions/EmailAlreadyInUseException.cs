namespace ClubConnect.Domain.Abstractions;

/// <summary>Another member already uses this email address (unique per member).</summary>
public sealed class EmailAlreadyInUseException(string email, Exception? inner = null)
    : Exception($"The email address '{email}' is already in use.", inner);
