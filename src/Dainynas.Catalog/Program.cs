using Dainynas.Catalog;

if (args.Length != 1)
    throw new ArgumentException("Expected a catalog output directory.");

var result = await CatalogPublisher.Run(Environment.GetEnvironmentVariable("CATALOG_CONNECTION")
    ?? CatalogPublisher.Local, args[0]);
Console.WriteLine($"{result.Performers} performers, {result.Songs} songs, {result.Albums} albums");
Console.WriteLine($"{result.Revision} ({result.Size} bytes, gzip {result.CompressedSize})");
