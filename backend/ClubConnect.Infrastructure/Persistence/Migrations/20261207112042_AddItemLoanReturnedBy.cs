using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClubConnect.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddItemLoanReturnedBy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ReturnedByMemberId",
                table: "ItemLoans",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ItemLoans_ReturnedByMemberId",
                table: "ItemLoans",
                column: "ReturnedByMemberId");

            migrationBuilder.AddForeignKey(
                name: "FK_ItemLoans_Members_ReturnedByMemberId",
                table: "ItemLoans",
                column: "ReturnedByMemberId",
                principalTable: "Members",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ItemLoans_Members_ReturnedByMemberId",
                table: "ItemLoans");

            migrationBuilder.DropIndex(
                name: "IX_ItemLoans_ReturnedByMemberId",
                table: "ItemLoans");

            migrationBuilder.DropColumn(
                name: "ReturnedByMemberId",
                table: "ItemLoans");
        }
    }
}
