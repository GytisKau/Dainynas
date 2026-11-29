using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dainynas.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddPerformerPhotos : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "PhotoMediaId",
                table: "Performers",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "PerformerPhotos",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OwnerId = table.Column<int>(type: "integer", nullable: false),
                    ContentType = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PerformerPhotos", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PerformerPhotos_Users_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Performers_PhotoMediaId",
                table: "Performers",
                column: "PhotoMediaId");

            migrationBuilder.CreateIndex(
                name: "IX_PerformerPhotos_OwnerId",
                table: "PerformerPhotos",
                column: "OwnerId");

            migrationBuilder.AddForeignKey(
                name: "FK_Performers_PerformerPhotos_PhotoMediaId",
                table: "Performers",
                column: "PhotoMediaId",
                principalTable: "PerformerPhotos",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Performers_PerformerPhotos_PhotoMediaId",
                table: "Performers");

            migrationBuilder.DropTable(
                name: "PerformerPhotos");

            migrationBuilder.DropIndex(
                name: "IX_Performers_PhotoMediaId",
                table: "Performers");

            migrationBuilder.DropColumn(
                name: "PhotoMediaId",
                table: "Performers");
        }
    }
}
