using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClubConnect.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMemberPreferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PrefAccent",
                table: "Members",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "default");

            migrationBuilder.AddColumn<string>(
                name: "PrefDensity",
                table: "Members",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "comfortable");

            migrationBuilder.AddColumn<bool>(
                name: "PrefHighContrast",
                table: "Members",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "PrefLanguage",
                table: "Members",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PrefReduceMotion",
                table: "Members",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "system");

            migrationBuilder.AddColumn<string>(
                name: "PrefTextSize",
                table: "Members",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "default");

            migrationBuilder.AddColumn<string>(
                name: "PrefTheme",
                table: "Members",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "system");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "PrefUpdatedAtUtc",
                table: "Members",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PrefAccent",
                table: "Members");

            migrationBuilder.DropColumn(
                name: "PrefDensity",
                table: "Members");

            migrationBuilder.DropColumn(
                name: "PrefHighContrast",
                table: "Members");

            migrationBuilder.DropColumn(
                name: "PrefLanguage",
                table: "Members");

            migrationBuilder.DropColumn(
                name: "PrefReduceMotion",
                table: "Members");

            migrationBuilder.DropColumn(
                name: "PrefTextSize",
                table: "Members");

            migrationBuilder.DropColumn(
                name: "PrefTheme",
                table: "Members");

            migrationBuilder.DropColumn(
                name: "PrefUpdatedAtUtc",
                table: "Members");
        }
    }
}
