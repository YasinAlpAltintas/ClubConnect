using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClubConnect.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddEventModeAndOnlineUrl : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Mode",
                table: "ClubEvents",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "on_site");

            migrationBuilder.AddColumn<string>(
                name: "OnlineUrl",
                table: "ClubEvents",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Mode",
                table: "ClubEvents");

            migrationBuilder.DropColumn(
                name: "OnlineUrl",
                table: "ClubEvents");
        }
    }
}
