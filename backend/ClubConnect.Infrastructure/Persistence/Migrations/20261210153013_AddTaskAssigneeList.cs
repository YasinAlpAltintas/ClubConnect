using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClubConnect.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTaskAssigneeList : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // INC-89: create the list first, copy every existing assignee into it, then drop the old column.
            migrationBuilder.CreateTable(
                name: "ClubTaskAssignees",
                columns: table => new
                {
                    TaskId = table.Column<Guid>(type: "uuid", nullable: false),
                    MemberId = table.Column<Guid>(type: "uuid", nullable: false),
                    AssignedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClubTaskAssignees", x => new { x.TaskId, x.MemberId });
                    table.ForeignKey(
                        name: "FK_ClubTaskAssignees_ClubTasks_TaskId",
                        column: x => x.TaskId,
                        principalTable: "ClubTasks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ClubTaskAssignees_Members_MemberId",
                        column: x => x.MemberId,
                        principalTable: "Members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ClubTaskAssignees_MemberId",
                table: "ClubTaskAssignees",
                column: "MemberId");

            migrationBuilder.Sql(
                @"INSERT INTO ""ClubTaskAssignees"" (""TaskId"", ""MemberId"", ""AssignedAtUtc"")
                  SELECT ""Id"", ""AssigneeMemberId"", ""CreatedAtUtc"" FROM ""ClubTasks""
                  WHERE ""AssigneeMemberId"" IS NOT NULL;");

            migrationBuilder.DropForeignKey(
                name: "FK_ClubTasks_Members_AssigneeMemberId",
                table: "ClubTasks");

            migrationBuilder.DropIndex(
                name: "IX_ClubTasks_AssigneeMemberId",
                table: "ClubTasks");

            migrationBuilder.DropColumn(
                name: "AssigneeMemberId",
                table: "ClubTasks");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "AssigneeMemberId",
                table: "ClubTasks",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ClubTasks_AssigneeMemberId",
                table: "ClubTasks",
                column: "AssigneeMemberId");

            migrationBuilder.AddForeignKey(
                name: "FK_ClubTasks_Members_AssigneeMemberId",
                table: "ClubTasks",
                column: "AssigneeMemberId",
                principalTable: "Members",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            // Keep the first assignee of each task; the others cannot be stored in the single column.
            migrationBuilder.Sql(
                @"UPDATE ""ClubTasks"" t SET ""AssigneeMemberId"" = (
                    SELECT a.""MemberId"" FROM ""ClubTaskAssignees"" a
                    WHERE a.""TaskId"" = t.""Id"" ORDER BY a.""AssignedAtUtc"" LIMIT 1);");

            migrationBuilder.DropTable(
                name: "ClubTaskAssignees");
        }
    }
}
