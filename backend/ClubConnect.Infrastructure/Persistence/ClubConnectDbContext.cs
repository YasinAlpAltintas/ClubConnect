using ClubConnect.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ClubConnect.Infrastructure.Persistence;

/// <summary>
/// EF Core context for ClubConnect. Owns the <see cref="Members"/>, <see cref="Clubs"/>,
/// <see cref="Memberships"/>, and <see cref="ClubInvites"/> tables and enforces relational constraints.
/// </summary>
public class ClubConnectDbContext : DbContext
{
    public ClubConnectDbContext(DbContextOptions<ClubConnectDbContext> options)
        : base(options)
    {
    }

    public DbSet<Member> Members => Set<Member>();

    public DbSet<Club> Clubs => Set<Club>();

    public DbSet<Membership> Memberships => Set<Membership>();

    public DbSet<ClubInvite> ClubInvites => Set<ClubInvite>();

    public DbSet<ClubEvent> Events => Set<ClubEvent>();

    public DbSet<ClubEventAttendee> EventAttendees => Set<ClubEventAttendee>();

    public DbSet<ClubTask> Tasks => Set<ClubTask>();

    public DbSet<TaskComment> TaskComments => Set<TaskComment>();
    public DbSet<ClubTaskAssignee> TaskAssignees => Set<ClubTaskAssignee>();

    public DbSet<InventoryItem> InventoryItems => Set<InventoryItem>();

    public DbSet<ItemLoan> ItemLoans => Set<ItemLoan>();

    public DbSet<Attachment> Attachments => Set<Attachment>();

    public DbSet<ClubLogo> ClubLogos => Set<ClubLogo>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // The Application layer canonicalizes e-mail (lower-cased, trimmed)
        // before persistence, so a plain unique index is sufficient and avoids
        // a hard dependency on the Postgres citext extension.
        modelBuilder.Entity<Member>(entity =>
        {
            entity.ToTable("Members");

            entity.HasKey(m => m.Id);

            entity.Property(m => m.Email)
                .IsRequired()
                .HasMaxLength(320);

            entity.Property(m => m.PasswordHash)
                .IsRequired()
                .HasMaxLength(512);

            entity.Property(m => m.DisplayName)
                .IsRequired()
                .HasMaxLength(120);

            entity.Property(m => m.CreatedAtUtc)
                .IsRequired();

            // INC-58: preferences live in columns on the Members table; existing rows get the defaults.
            entity.OwnsOne(m => m.Preferences, prefs =>
            {
                prefs.Property(p => p.Theme).HasColumnName("PrefTheme").HasMaxLength(20).IsRequired().HasDefaultValue("system");
                prefs.Property(p => p.Accent).HasColumnName("PrefAccent").HasMaxLength(20).IsRequired().HasDefaultValue("default");
                prefs.Property(p => p.Density).HasColumnName("PrefDensity").HasMaxLength(20).IsRequired().HasDefaultValue("comfortable");
                prefs.Property(p => p.ReduceMotion).HasColumnName("PrefReduceMotion").HasMaxLength(20).IsRequired().HasDefaultValue("system");
                prefs.Property(p => p.TextSize).HasColumnName("PrefTextSize").HasMaxLength(20).IsRequired().HasDefaultValue("default");
                prefs.Property(p => p.HighContrast).HasColumnName("PrefHighContrast").IsRequired().HasDefaultValue(false);
                prefs.Property(p => p.Language).HasColumnName("PrefLanguage").HasMaxLength(10);
                prefs.Property(p => p.UpdatedAtUtc).HasColumnName("PrefUpdatedAtUtc");
            });
            entity.Navigation(m => m.Preferences).IsRequired();

            entity.HasIndex(m => m.Email)
                .IsUnique()
                .HasDatabaseName("IX_Members_Email");
        });

        modelBuilder.Entity<Club>(entity =>
        {
            entity.ToTable("Clubs");

            entity.HasKey(c => c.Id);

            entity.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(100);

            entity.Property(c => c.Description)
                .HasMaxLength(500);

            // INC-71: optional club details; clubs made before them keep working.
            entity.Property(c => c.Type).HasMaxLength(16);
            entity.Property(c => c.Address).HasMaxLength(ClubConnect.Domain.Entities.ClubDetailRules.MaxAddressLength);
            entity.Property(c => c.Colour).HasMaxLength(16);
            entity.Property(c => c.ContactEmail).HasMaxLength(ClubConnect.Domain.Entities.ClubDetailRules.MaxEmailLength);
            entity.Property(c => c.Website).HasMaxLength(ClubConnect.Domain.Entities.ClubDetailRules.MaxWebsiteLength);

            entity.Property(c => c.CreatedAtUtc)
                .IsRequired();

            entity.HasMany(c => c.Memberships)
                .WithOne(m => m.Club)
                .HasForeignKey(m => m.ClubId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasMany(c => c.Invites)
                .WithOne(i => i.Club)
                .HasForeignKey(i => i.ClubId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Membership>(entity =>
        {
            entity.ToTable("Memberships");

            entity.HasKey(m => m.Id);

            entity.Property(m => m.Role)
                .IsRequired()
                .HasMaxLength(50);

            entity.Property(m => m.JoinedAtUtc)
                .IsRequired();

            entity.HasOne(m => m.Member)
                .WithMany(mem => mem.Memberships)
                .HasForeignKey(m => m.MemberId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(m => new { m.ClubId, m.MemberId })
                .IsUnique()
                .HasDatabaseName("IX_Memberships_ClubId_MemberId");
        });

        modelBuilder.Entity<ClubInvite>(entity =>
        {
            entity.ToTable("ClubInvites");

            entity.HasKey(i => i.Id);

            entity.Property(i => i.Code)
                .IsRequired()
                .HasMaxLength(6);

            entity.Property(i => i.CreatedAtUtc)
                .IsRequired();

            entity.Property(i => i.IsActive)
                .IsRequired();

            entity.HasIndex(i => i.Code)
                .IsUnique()
                .HasDatabaseName("IX_ClubInvites_Code");

            entity.HasIndex(i => i.ClubId)
                .HasDatabaseName("IX_ClubInvites_ClubId");
        });

        modelBuilder.Entity<ClubEvent>(entity =>
        {
            entity.ToTable("ClubEvents");

            entity.HasKey(e => e.Id);

            entity.Property(e => e.Title)
                .IsRequired()
                .HasMaxLength(100);

            entity.Property(e => e.Description)
                .HasMaxLength(1000);

            entity.Property(e => e.Location)
                .HasMaxLength(200);

            // INC-108: on site, online or both; existing events are on site.
            entity.Property(e => e.Mode)
                .IsRequired()
                .HasMaxLength(16)
                .HasDefaultValue("on_site");

            entity.Property(e => e.OnlineUrl)
                .HasMaxLength(500);

            entity.Property(e => e.StartTimeUtc)
                .IsRequired();

            entity.Property(e => e.EndTimeUtc)
                .IsRequired();

            entity.Property(e => e.CreatedAtUtc)
                .IsRequired();

            entity.HasOne(e => e.Club)
                .WithMany(c => c.Events)
                .HasForeignKey(e => e.ClubId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.CreatedByMember)
                .WithMany()
                .HasForeignKey(e => e.CreatedByMemberId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(e => new { e.ClubId, e.StartTimeUtc })
                .HasDatabaseName("IX_ClubEvents_ClubId_StartTimeUtc");
        });

        modelBuilder.Entity<ClubEventAttendee>(entity =>
        {
            entity.ToTable("ClubEventAttendees");

            entity.HasKey(a => a.Id);

            entity.Property(a => a.RsvpAtUtc)
                .IsRequired();

            entity.HasOne(a => a.Event)
                .WithMany(e => e.Attendees)
                .HasForeignKey(a => a.EventId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(a => a.Member)
                .WithMany()
                .HasForeignKey(a => a.MemberId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(a => new { a.EventId, a.MemberId })
                .IsUnique()
                .HasDatabaseName("IX_ClubEventAttendees_EventId_MemberId");
        });

        modelBuilder.Entity<ClubTask>(entity =>
        {
            entity.ToTable("ClubTasks");

            entity.HasKey(t => t.Id);

            entity.Property(t => t.Title)
                .IsRequired()
                .HasMaxLength(100);

            entity.Property(t => t.Description)
                .HasMaxLength(1000);

            // Stored as text ("ToDo", "InProgress", "Done") so the column stays readable.
            entity.Property(t => t.Status)
                .IsRequired()
                .HasConversion<string>()
                .HasMaxLength(20);

            entity.Property(t => t.CreatedAtUtc)
                .IsRequired();

            entity.HasOne(t => t.Club)
                .WithMany(c => c.Tasks)
                .HasForeignKey(t => t.ClubId)
                .OnDelete(DeleteBehavior.Cascade);


            entity.HasOne(t => t.CreatedByMember)
                .WithMany()
                .HasForeignKey(t => t.CreatedByMemberId)
                .OnDelete(DeleteBehavior.Restrict);

            // INC-75: deleting the event keeps its tasks and only clears the link.
            entity.HasOne(t => t.Event)
                .WithMany()
                .HasForeignKey(t => t.EventId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(t => new { t.ClubId, t.Status })
                .HasDatabaseName("IX_ClubTasks_ClubId_Status");
        });

        // INC-89: a task has 0 to 5 assignees. Deleting the task or the member removes the row.
        modelBuilder.Entity<ClubTaskAssignee>(entity =>
        {
            entity.ToTable("ClubTaskAssignees");
            entity.HasKey(a => new { a.TaskId, a.MemberId });
            entity.Property(a => a.AssignedAtUtc).IsRequired();
            entity.HasOne(a => a.Task)
                .WithMany(t => t.Assignees)
                .HasForeignKey(a => a.TaskId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(a => a.Member)
                .WithMany()
                .HasForeignKey(a => a.MemberId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(a => a.MemberId).HasDatabaseName("IX_ClubTaskAssignees_MemberId");
        });

        // INC-73: one logo per club, removed with the club.
        modelBuilder.Entity<ClubLogo>(entity =>
        {
            entity.ToTable("ClubLogos");
            entity.HasKey(l => l.ClubId);
            entity.Property(l => l.Content).IsRequired();
            entity.Property(l => l.ContentType).IsRequired().HasMaxLength(32);
            entity.Property(l => l.UpdatedAtUtc).IsRequired();
            entity.HasOne<Club>().WithOne().HasForeignKey<ClubLogo>(l => l.ClubId).OnDelete(DeleteBehavior.Cascade);
        });

        // INC-109: files on tasks and events; deleting the task, event or club deletes its files.
        modelBuilder.Entity<Attachment>(entity =>
        {
            entity.ToTable("Attachments");
            entity.HasKey(a => a.Id);
            entity.Property(a => a.FileName).IsRequired().HasMaxLength(Attachment.MaxFileNameLength);
            entity.Property(a => a.ContentType).IsRequired().HasMaxLength(100);
            entity.Property(a => a.Content).IsRequired();
            entity.Property(a => a.CreatedAtUtc).IsRequired();
            entity.HasIndex(a => new { a.ClubId, a.TaskId });
            entity.HasIndex(a => new { a.ClubId, a.EventId });
            entity.HasOne<Club>().WithMany().HasForeignKey(a => a.ClubId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(a => a.Task).WithMany().HasForeignKey(a => a.TaskId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(a => a.Event).WithMany().HasForeignKey(a => a.EventId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(a => a.UploadedBy).WithMany().HasForeignKey(a => a.UploadedByMemberId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable(t => t.HasCheckConstraint("CK_Attachments_OneTarget", "(\"TaskId\" IS NULL) <> (\"EventId\" IS NULL)"));
        });

        modelBuilder.Entity<TaskComment>(entity =>
        {
            entity.ToTable("TaskComments");

            entity.HasKey(c => c.Id);

            entity.Property(c => c.Body)
                .IsRequired()
                .HasMaxLength(TaskComment.MaxBodyLength);

            entity.Property(c => c.CreatedAtUtc)
                .IsRequired();

            // Deleting a task deletes its discussion.
            entity.HasOne(c => c.Task)
                .WithMany(t => t.Comments)
                .HasForeignKey(c => c.TaskId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(c => c.Author)
                .WithMany()
                .HasForeignKey(c => c.AuthorMemberId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(c => new { c.TaskId, c.CreatedAtUtc })
                .HasDatabaseName("IX_TaskComments_TaskId_CreatedAtUtc");
        });

        modelBuilder.Entity<InventoryItem>(entity =>
        {
            entity.ToTable("InventoryItems");

            entity.HasKey(i => i.Id);

            entity.Property(i => i.Name)
                .IsRequired()
                .HasMaxLength(InventoryItem.MaxNameLength);

            entity.Property(i => i.Description)
                .HasMaxLength(InventoryItem.MaxDescriptionLength);

            entity.Property(i => i.Category)
                .IsRequired()
                .HasMaxLength(30);

            entity.Property(i => i.Location)
                .HasMaxLength(InventoryItem.MaxLocationLength);

            entity.Property(i => i.CreatedAtUtc)
                .IsRequired();

            entity.HasOne(i => i.Club)
                .WithMany(c => c.InventoryItems)
                .HasForeignKey(i => i.ClubId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(i => i.ClubId)
                .HasDatabaseName("IX_InventoryItems_ClubId");
        });

        modelBuilder.Entity<ItemLoan>(entity =>
        {
            entity.ToTable("ItemLoans");

            entity.HasKey(l => l.Id);

            entity.Property(l => l.BorrowedAtUtc)
                .IsRequired();

            entity.Property(l => l.ExpectedReturnDate)
                .IsRequired();

            // Deleting an item deletes its borrowing history.
            entity.HasOne(l => l.Item)
                .WithMany(i => i.Loans)
                .HasForeignKey(l => l.ItemId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(l => l.Borrower)
                .WithMany()
                .HasForeignKey(l => l.BorrowerMemberId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(l => l.ReturnedBy)
                .WithMany()
                .HasForeignKey(l => l.ReturnedByMemberId)
                .OnDelete(DeleteBehavior.Restrict);

            // At most one open loan per item: the database refuses a second borrower at the same time.
            entity.HasIndex(l => l.ItemId)
                .IsUnique()
                .HasFilter("\"ReturnedAtUtc\" IS NULL")
                .HasDatabaseName("IX_ItemLoans_ItemId_Open");
        });
    }
}
