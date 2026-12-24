using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Dainynas.Server.Migrations
{
    /// <inheritdoc />
    public partial class PersonalCatalog : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Albums",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    OwnerId = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Albums", x => x.Id);
                    table.UniqueConstraint("AK_Albums_OwnerId_Id", x => new { x.OwnerId, x.Id });
                    table.ForeignKey(
                        name: "FK_Albums_Accounts_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Performers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    OwnerId = table.Column<int>(type: "integer", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    BirthYear = table.Column<int>(type: "integer", nullable: true),
                    Residence = table.Column<string>(type: "text", nullable: true),
                    PhotoUrl = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Performers", x => x.Id);
                    table.UniqueConstraint("AK_Performers_OwnerId_Id", x => new { x.OwnerId, x.Id });
                    table.ForeignKey(
                        name: "FK_Performers_Accounts_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Songs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    OwnerId = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "text", nullable: false),
                    PersonalPerformerId = table.Column<int>(type: "integer", nullable: true),
                    PublicPerformerId = table.Column<int>(type: "integer", nullable: true),
                    RecordingYear = table.Column<int>(type: "integer", nullable: true),
                    RecordingPlace = table.Column<string>(type: "text", nullable: true),
                    Lyrics = table.Column<string>(type: "text", nullable: true),
                    AudioUrl = table.Column<string>(type: "text", nullable: true),
                    ExternalArchiveUrl = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Songs", x => x.Id);
                    table.UniqueConstraint("AK_Songs_OwnerId_Id", x => new { x.OwnerId, x.Id });
                    table.CheckConstraint("one_performer", "num_nonnulls(\"PublicPerformerId\", \"PersonalPerformerId\") = 1");
                    table.ForeignKey(
                        name: "FK_Songs_Accounts_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Songs_Performers_OwnerId_PersonalPerformerId",
                        columns: x => new { x.OwnerId, x.PersonalPerformerId },
                        principalTable: "Performers",
                        principalColumns: new[] { "OwnerId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Tracks",
                columns: table => new
                {
                    AlbumId = table.Column<int>(type: "integer", nullable: false),
                    Position = table.Column<int>(type: "integer", nullable: false),
                    OwnerId = table.Column<int>(type: "integer", nullable: false),
                    PersonalSongId = table.Column<int>(type: "integer", nullable: true),
                    PublicSongId = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Tracks", x => new { x.AlbumId, x.Position });
                    table.CheckConstraint("one_song", "num_nonnulls(\"PublicSongId\", \"PersonalSongId\") = 1");
                    table.ForeignKey(
                        name: "FK_Tracks_Albums_OwnerId_AlbumId",
                        columns: x => new { x.OwnerId, x.AlbumId },
                        principalTable: "Albums",
                        principalColumns: new[] { "OwnerId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Tracks_Songs_OwnerId_PersonalSongId",
                        columns: x => new { x.OwnerId, x.PersonalSongId },
                        principalTable: "Songs",
                        principalColumns: new[] { "OwnerId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Songs_OwnerId_PersonalPerformerId",
                table: "Songs",
                columns: new[] { "OwnerId", "PersonalPerformerId" });

            migrationBuilder.CreateIndex(
                name: "IX_Tracks_AlbumId_PersonalSongId",
                table: "Tracks",
                columns: new[] { "AlbumId", "PersonalSongId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Tracks_AlbumId_PublicSongId",
                table: "Tracks",
                columns: new[] { "AlbumId", "PublicSongId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Tracks_OwnerId_AlbumId",
                table: "Tracks",
                columns: new[] { "OwnerId", "AlbumId" });

            migrationBuilder.CreateIndex(
                name: "IX_Tracks_OwnerId_PersonalSongId",
                table: "Tracks",
                columns: new[] { "OwnerId", "PersonalSongId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Tracks");

            migrationBuilder.DropTable(
                name: "Albums");

            migrationBuilder.DropTable(
                name: "Songs");

            migrationBuilder.DropTable(
                name: "Performers");
        }
    }
}
