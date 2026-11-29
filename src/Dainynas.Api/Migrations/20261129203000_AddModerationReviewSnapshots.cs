using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Dainynas.Api.Migrations;

public partial class AddModerationReviewSnapshots : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "ModerationReviewSnapshots",
            columns: table => new
            {
                RequestId = table.Column<int>(type: "integer", nullable: false),
                ReviewJson = table.Column<string>(type: "jsonb", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ModerationReviewSnapshots", x => x.RequestId);
                table.ForeignKey(
                    name: "FK_ModerationReviewSnapshots_ModerationRequests_RequestId",
                    column: x => x.RequestId,
                    principalTable: "ModerationRequests",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "ModerationReviewSnapshots");
    }
}
