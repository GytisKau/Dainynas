# Dainynas svečiams

Ši versija veikia atskirai nuo ankstesnės API. Viešam katalogui skaityti pakanka statinių failų. Nereikia debesijos paskyros, prisijungimo duomenų ar veikiančios API. Nuotraukoms, archyvo nuorodoms ir garso įrašams reikia interneto ryšio.

## Vietinis paleidimas

Naudokite „Node.js“ 24, „pnpm“ 12, .NET 10 SDK ir „Docker“ su „Compose“. Paleiskite „Docker Desktop“. Visas komandas vykdykite projekto šakniniame kataloge.

```sh
pnpm run publish:site
pnpm run preview
```

Atverkite [http://localhost:4174](http://localhost:4174). Atsivers „Dainos“. Antraštėje paspauskite „Meniu“. Čia rasite ryšio būseną, paskutinio patikrinimo laiką ir mygtuką „Atnaujinti katalogą“. Sulaukę užrašo „Pasiekiama be interneto“, išjunkite ryšį ir iš naujo atverkite dainyną.

Skyriuje „Dainos“ įveskite `pateikėjas:"Ona Grigaliūnienė" metai:1965` arba `zodziai:"gegute raibaja"`. Paieška veikia pasirinktame skyriuje ir atpažįsta raides be diakritinių ženklų. Atvėrę įrašą spauskite „Grįžti į katalogą“, kad sugrįžtumėte į tą patį rezultatų puslapį. Perėję į „Pateikėjai“ ar „Albumai“ matysite visą skyriaus sąrašą. Be interneto galite atverti ir [pirmo albumo nuorodą](http://localhost:4174/albumai/1).

* `publish:site` paleidžia atskirą „PostgreSQL 16“ konteinerį, sukuria pradinę schemą ir duomenis tik naujoje bazėje, eksportuoja katalogą ir sustabdo konteinerį. Tada įdiegiamos PWA priklausomybės ir paruošiamas `src/pwa/dist`. Komanda failų niekur neišsiunčia.
* `preview` pateikia paskutinį paruoštą leidimą. Paleidžiant jį iš naujo duomenų bazės nereikia. Sustabdykite su Ctrl+C.
* Kuriant sąsają po pirmojo eksporto galima naudoti `pnpm run dev` ir [http://localhost:5174](http://localhost:5174). Šiuo režimu „Service Worker“ neregistruojamas. Veikimą be interneto tikrinkite su `preview`.

## Katalogo keitimas

```sh
pnpm run db:up
docker compose -f compose.catalog.yml exec db psql -U catalog -d catalog
```

Vietinė bazė pasiekiama per `127.0.0.1:55432`. Jos duomenys saugomi atskirame tome `dainynas-catalog_catalog-data`. Lenteles peržiūrėsite komanda `\dt`. Pavyzdžiui, dainas galima peržiūrėti tokia užklausa.

```sql
SELECT "Id", "Title", "Published" FROM "Songs" ORDER BY "Id";
```

Redaguokite lenteles `"Performers"`, `"Songs"`, `"Albums"` ir `"Tracks"`. Takelių eilę nustato `"Position"`. Naudokite teigiamus ID ir viešas HTTPS nuorodas. Išeikite su `\q`. Pakartokite `pnpm run publish:site`. Vien katalogui atnaujinti kūrimo režimu, kol bazė dar veikia, naudokite `pnpm run catalog:export`, po to `pnpm run db:stop`.

Eksportas apima tik paskelbtus įrašus. Paslėpus pateikėją paslepiamos jo dainos. Albumas įtraukiamas tik kai paskelbti visi jo kūriniai ir pateikėjai. Prieš viešinimą patikrinkite, ar leidžiama platinti visą medžiagą. Jau atsisiųstų kopijų iš atjungtų įrenginių atšaukti negalima.

## Kaip atsinaujina PWA

1. „Service Worker“ išsaugo programos failus. Atskiras „Web Worker“ skaito paskutinę katalogo kopiją iš „IndexedDB“, sudaro paieškos indeksą ir pateikia rezultatus.
2. Pirmą kartą atsisiunčiamas `/catalog/latest.json` ir vienas jame nurodytas JSON failas. Vėliau programa tikrina versiją paleidžiant, sugrįžus į kortelę ar atsiradus ryšiui, jei nuo paskutinės sėkmingos patikros praėjo bent 15 minučių. Atnaujinimo mygtukas leidžia tai padaryti iškart.
3. Pasikeitus versijai patikrinamas išskleisto failo dydis, SHA-256, schemos versija ir įrašų ryšiai. Viena „IndexedDB“ operacija pakeičia visą kopiją ir jos metaduomenis. Kitos kortelės gauna pranešimą. Kol atsisiuntimas nebaigtas arba jam nepavykus pasiekiama ankstesnė kopija.
4. Išvalius svetainės duomenis ar naršyklei pašalinus kopiją, reikės vėl prisijungti prie interneto. Jei pirmos kopijos įrašyti nepavyksta, naršyti galima iki kortelės uždarymo.

## Statinių failų talpinimas

Pateikite tik sėkmingai paruošto `src/pwa/dist` turinį atskiro HTTPS domeno šaknyje. Patogiausia visą leidimą pakeisti vienu veiksmu. Jei failai keliami po vieną, pirmiausia įkelkite naujus išteklius ir katalogo kopiją, tada atnaujinkite `latest.json`. Senus neviešintinus failus pašalinkite iš talpyklos ir svetainės.

| Failai | HTTP nustatymai |
| --- | --- |
| `/catalog/latest.json` | `Cache-Control: no-cache` ir `ETag` |
| `/catalog/<sha256>.json`, `/assets/*` | `Cache-Control: public, max-age=31536000, immutable` |
| `/index.html`, `/sw.js`, `/manifest.json` | `Cache-Control: no-cache` |

Palaikykite JSON glaudinimą. Naršyklėms, kurios priima „gzip“, galima pateikti paruoštą `.json.gz` tuo pačiu `.json` adresu su `Content-Type: application/json`, `Content-Encoding: gzip` ir `Vary: Accept-Encoding`. Nekeiskite išskleisto JSON baitų. Naršymo adresams `/dainos`, `/albumai`, `/pateikejai` ir jų įrašų nuorodoms grąžinkite `index.html`. Nerastiems katalogo failams grąžinkite HTTP 404.

## Patikros

Eksportavimo testas sukuria ir pašalina tik savo laikiną duomenų bazę. Sąsajos testams reikia pradinio katalogo, įdiegto „Chrome“ ir laisvo 4174 prievado. Prieš paleisdami testus sustabdykite peržiūros serverį.

```sh
pnpm run db:up
node src/Dainynas.Catalog/test-export.mjs
pnpm run db:stop
pnpm run publish:site
pnpm --dir src/pwa run lint
pnpm test
```

Spartos testas naudoja 10 000 sintetinių dainų, 390 px pločio langą ir keturis kartus sulėtintą procesorių. Matuojamas laikas nuo įvesties iki atnaujintų rezultatų kadro. 50 matavimų 95-ojo procentilio tikslas yra mažiau nei 100 ms.
