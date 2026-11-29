using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dainynas.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddSongAudio : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "AudioMediaId",
                table: "Songs",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "SongAudios",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OwnerId = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SongAudios", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SongAudios_Users_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Songs_AudioMediaId",
                table: "Songs",
                column: "AudioMediaId");

            migrationBuilder.CreateIndex(
                name: "IX_SongAudios_OwnerId",
                table: "SongAudios",
                column: "OwnerId");

            migrationBuilder.AddForeignKey(
                name: "FK_Songs_SongAudios_AudioMediaId",
                table: "Songs",
                column: "AudioMediaId",
                principalTable: "SongAudios",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Songs_SongAudios_AudioMediaId",
                table: "Songs");

            migrationBuilder.DropTable(
                name: "SongAudios");

            migrationBuilder.DropIndex(
                name: "IX_Songs_AudioMediaId",
                table: "Songs");

            migrationBuilder.DropColumn(
                name: "AudioMediaId",
                table: "Songs");
        }
    }
}
