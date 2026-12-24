using Microsoft.EntityFrameworkCore;

namespace Dainynas.Catalog;

public record Performer(int Id, string Name, int? BirthYear, string? Residence, string? PhotoUrl, bool Published);
public record Song(int Id, string Title, int PerformerId, int? RecordingYear, string? RecordingPlace,
    string? Lyrics, string? AudioUrl, string? ExternalArchiveUrl, bool Published);
public record Album(int Id, string Title, string? Description, bool Published);
public record Track(int AlbumId, int SongId, int Position);
public record PublicationReceipt(Guid Id, Guid? ProposalId, int SongId, int PerformerId);

public class CatalogDb(DbContextOptions<CatalogDb> options) : DbContext(options)
{
    public DbSet<Performer> Performers => Set<Performer>();
    public DbSet<Song> Songs => Set<Song>();
    public DbSet<Album> Albums => Set<Album>();
    public DbSet<Track> Tracks => Set<Track>();
    public DbSet<PublicationReceipt> PublicationReceipts => Set<PublicationReceipt>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Song>().HasOne<Performer>().WithMany().HasForeignKey(s => s.PerformerId)
            .OnDelete(DeleteBehavior.Restrict);
        model.Entity<Track>().HasKey(t => new { t.AlbumId, t.SongId });
        model.Entity<Track>().HasIndex(t => new { t.AlbumId, t.Position }).IsUnique();
        model.Entity<Track>().HasOne<Album>().WithMany().HasForeignKey(t => t.AlbumId);
        model.Entity<Track>().HasOne<Song>().WithMany().HasForeignKey(t => t.SongId);

        // Reserve stable IDs for the sample archive. Seed once on schema creation.
        model.Entity<Performer>().Property(p => p.Id).HasIdentityOptions(startValue: 6);
        model.Entity<Song>().Property(s => s.Id).HasIdentityOptions(startValue: 8);
        model.Entity<Album>().Property(a => a.Id).HasIdentityOptions(startValue: 4);
        model.Entity<Performer>().HasData(
            new Performer(1, "Ona Grigaliūnienė", 1890, "Slabada k., Kaišiadorių r.",
                "https://www.tautosakos-rankrastynas.lt/imgHashed/c2k9OTAwJmZhaWxhcz12YWl6ZGFzL0xUUkZ0LzIzMC5qcGc=.jpg", true),
            new Performer(2, "Marija Petrauskienė", 1902, "Aukštadvaris, Trakų r.", null, true),
            new Performer(3, "Jonas Kazlauskas", 1898, "Merkinė, Varėnos r.", null, true),
            new Performer(4, "Antanina Žukauskienė", 1905, "Rumšiškės, Kaišiadorių r.", null, true),
            new Performer(5, "Petras Vaitkus", 1901, "Dusetos, Zarasų r.", null, true));

        model.Entity<Song>().HasData(
            new Song(1, "Oi, aš pavirsiu", 1, 1965, "Slabada, Kaišiadorių r.", "Oi, aš pavirsiu gegute raibąja...",
                "https://irasai.archyvas.llti.lt/mp3/LTRF_pl_458/pl.458-01.mp3",
                "https://irasai.archyvas.llti.lt/index.php?id=57226", true),
            new Song(2, "Siuntė mani motinėla", 1, 1965, "Slabada, Kaišiadorių r.", "Siuntė mani motinėla...",
                "https://etnomuzikologai.lmta.lt/files/audio/KF_4551_007.mp3",
                "https://etnomuzikologai.lmta.lt/item/44464", true),
            new Song(3, "Ty ant kalna, ant kranta", 1, 1965, "Slabada, Kaišiadorių r.", "Ty ant kalna, ant kranta...",
                "https://etnomuzikologai.lmta.lt/files/audio/KF_5016_009.mp3",
                "https://etnomuzikologai.lmta.lt/item/44357", true),
            new Song(4, "Ant kalno mūrai", 2, 1968, "Aukštadvaris, Trakų r.", "Ant kalno mūrai, joja lietuviai...", null, null, true),
            new Song(5, "Aš pasėjau žalią rūtą", 3, 1971, "Merkinė, Varėnos r.", "Aš pasėjau žalią rūtą...", null, null, true),
            new Song(6, "Vai tu rugeli", 4, 1969, "Rumšiškės, Kaišiadorių r.", "Vai tu rugeli, žalias rugeli...", null, null, true),
            new Song(7, "Augo girioj ąžuolėlis", 5, 1973, "Dusetos, Zarasų r.", "Augo girioj ąžuolėlis...", null, null, true));

        model.Entity<Album>().HasData(
            new Album(1, "Kaišiadorių dainos", "Kaišiadorių krašto folklorinių dainų rinkinys.", true),
            new Album(2, "Dzūkijos dainos", "Dzūkijos regiono tradicinių dainų rinkinys.", true),
            new Album(3, "Lietuvių liaudies dainų rinktinė", "Įvairių Lietuvos regionų folklorinių dainų rinktinė.", true));
        model.Entity<Track>().HasData(
            new Track(1, 1, 1), new Track(1, 2, 2), new Track(1, 3, 3), new Track(1, 6, 4),
            new Track(2, 3, 1), new Track(2, 5, 2),
            new Track(3, 1, 1), new Track(3, 4, 2), new Track(3, 5, 3), new Track(3, 7, 4));
    }
}
