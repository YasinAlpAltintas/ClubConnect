using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClubConnect.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTaskDueDateAndEvent : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "DueDate",
                table: "ClubTasks",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "EventId",
                table: "ClubTasks",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ClubTasks_EventId",
                table: "ClubTasks",
                column: "EventId");

            migrationBuilder.AddForeignKey(
                name: "FK_ClubTasks_ClubEvents_EventId",
                table: "ClubTasks",
                column: "EventId",
                principalTable: "ClubEvents",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ClubTasks_ClubEvents_EventId",
                table: "ClubTasks");

            migrationBuilder.DropIndex(
                name: "IX_ClubTasks_EventId",
                table: "ClubTasks");

            migrationBuilder.DropColumn(
                name: "DueDate",
                table: "ClubTasks");

            migrationBuilder.DropColumn(
                name: "EventId",
                table: "ClubTasks");
        }
    }
}
