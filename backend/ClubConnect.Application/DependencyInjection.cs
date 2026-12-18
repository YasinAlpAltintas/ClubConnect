using Microsoft.Extensions.DependencyInjection;
using ClubConnect.Application.Abstractions;
using ClubConnect.Application.Clubs;
using ClubConnect.Application.Members;
using ClubConnect.Domain.Abstractions;

namespace ClubConnect.Application;

/// <summary>
/// Registers Application-layer services.
/// </summary>
public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<RegisterMemberUseCase>();
        services.AddScoped<AttachmentUseCases>();
        services.AddScoped<UpdateClubDetailsUseCase>();
        services.AddScoped<ClubLogoUseCases>();
        services.AddScoped<LoginMemberUseCase>();
        services.AddScoped<GetMemberPreferencesUseCase>();
        services.AddScoped<ChangeMemberPasswordUseCase>();
        services.AddScoped<ChangeMemberEmailUseCase>();
        services.AddScoped<UpdateMemberPreferencesUseCase>();
        services.AddScoped<CreateClubUseCase>();
        services.AddScoped<JoinClubUseCase>();
        services.AddScoped<GetClubMembersUseCase>();
        services.AddScoped<UpdateMemberRoleUseCase>();
        services.AddScoped<RemoveClubMemberUseCase>();
        services.AddScoped<GetClubEventsUseCase>();
        services.AddScoped<CreateClubEventUseCase>();
        services.AddScoped<UpdateClubEventUseCase>();
        services.AddScoped<SetEventRsvpUseCase>();
        services.AddScoped<GetClubTasksUseCase>();
        services.AddScoped<CreateClubTaskUseCase>();
        services.AddScoped<AssignClubTaskUseCase>();
        services.AddScoped<UpdateClubTaskDetailsUseCase>();
        services.AddScoped<UpdateClubTaskStatusUseCase>();
        services.AddScoped<GetTaskCommentsUseCase>();
        services.AddScoped<AddTaskCommentUseCase>();
        services.AddScoped<GetClubInventoryUseCase>();
        services.AddScoped<AddInventoryItemUseCase>();
        services.AddScoped<BorrowInventoryItemUseCase>();
        services.AddScoped<ReturnInventoryItemUseCase>();
        return services;
    }
}
