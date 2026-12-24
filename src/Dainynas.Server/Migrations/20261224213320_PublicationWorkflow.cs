using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Dainynas.Server.Migrations
{
    /// <inheritdoc />
    public partial class PublicationWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PerformerProposals",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PerformerId = table.Column<int>(type: "integer", nullable: false),
                    Snapshot = table.Column<string>(type: "text", nullable: false),
                    PublicPerformerId = table.Column<int>(type: "integer", nullable: true),
                    Resolved = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PerformerProposals", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "PublicationRequests",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Key = table.Column<Guid>(type: "uuid", nullable: false),
                    OwnerId = table.Column<int>(type: "integer", nullable: false),
                    SongId = table.Column<int>(type: "integer", nullable: false),
                    SubmittedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    State = table.Column<string>(type: "text", nullable: false),
                    SongJson = table.Column<string>(type: "text", nullable: false),
                    PerformerJson = table.Column<string>(type: "text", nullable: false),
                    PublicPerformerId = table.Column<int>(type: "integer", nullable: true),
                    ProposalId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PublicationRequests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PublicationRequests_Accounts_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_PublicationRequests_PerformerProposals_ProposalId",
                        column: x => x.ProposalId,
                        principalTable: "PerformerProposals",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "PublicationDecisions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false),
                    ModeratorId = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Approved = table.Column<bool>(type: "boolean", nullable: false),
                    Note = table.Column<string>(type: "text", nullable: true),
                    ExistingPerformerId = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PublicationDecisions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PublicationDecisions_PublicationRequests_Id",
                        column: x => x.Id,
                        principalTable: "PublicationRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PublicationJobs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false),
                    Failures = table.Column<int>(type: "integer", nullable: false),
                    NextAttempt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PublicationJobs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PublicationJobs_PublicationRequests_Id",
                        column: x => x.Id,
                        principalTable: "PublicationRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PublicationLinks",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false),
                    PublicSongId = table.Column<int>(type: "integer", nullable: false),
                    PublicPerformerId = table.Column<int>(type: "integer", nullable: false),
                    PublishedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Revision = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PublicationLinks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PublicationLinks_PublicationRequests_Id",
                        column: x => x.Id,
                        principalTable: "PublicationRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PublicationJobs_NextAttempt",
                table: "PublicationJobs",
                column: "NextAttempt");

            migrationBuilder.CreateIndex(
                name: "IX_PublicationLinks_PublicSongId",
                table: "PublicationLinks",
                column: "PublicSongId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PublicationRequests_Key",
                table: "PublicationRequests",
                column: "Key",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PublicationRequests_OwnerId_SongId",
                table: "PublicationRequests",
                columns: new[] { "OwnerId", "SongId" },
                unique: true,
                filter: " \"State\" IN ('Pending','Approved','Published') ");

            migrationBuilder.CreateIndex(
                name: "IX_PublicationRequests_ProposalId",
                table: "PublicationRequests",
                column: "ProposalId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PublicationDecisions");

            migrationBuilder.DropTable(
                name: "PublicationJobs");

            migrationBuilder.DropTable(
                name: "PublicationLinks");

            migrationBuilder.DropTable(
                name: "PublicationRequests");

            migrationBuilder.DropTable(
                name: "PerformerProposals");
        }
    }
}
