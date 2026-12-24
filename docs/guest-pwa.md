# Dainynas svečiams

Svečio režimu prisijungti nereikia. Jei norite naudotis paskyromis, papildomai atlikite [paskyrų serverio paleidimo veiksmus](accounts.md).

Ši versija veikia atskirai nuo ankstesnės API. Viešam katalogui skaityti pakanka statinių failų. Nereikia debesijos paskyros, prisijungimo duomenų ar veikiančios API. Nuotraukoms, archyvo nuorodoms ir garso įrašams reikia interneto ryšio.

## Vietinis paleidimas

Naudokite „Node.js“ 24, „pnpm“ 12, .NET 10 SDK ir „Docker“ su „Compose“. Paleiskite „Docker Desktop“. Visas komandas vykdykite projekto šakniniame kataloge.

```sh
pnpm run publish:site
pnpm run preview
```

Atverkite [http://localhost:4174](http://localhost:4174). Atsivers „Dainos“. Antraštėje paspauskite „Meniu“. Užveskite pelę ant mygtuko „Atnaujinti katalogą“ arba pasirinkite jį klavišu „Tab“. Pasirodys katalogo būsena ir paskutinio sėkmingo patikrinimo laikas. Paaiškinimą užversite klavišu „Esc“.

Jutikliniame ekrane palaikykite mygtuką nuspaudę pusę sekundės, jei norite tik peržiūrėti būseną. Trumpai palietę mygtuką atnaujinsite katalogą. Būsena bus rodoma atnaujinant ir dar tris sekundes baigus. Sulaukę užrašo „Pasiekiama be interneto“, išjunkite ryšį ir iš naujo atverkite dainyną.

* `publish:site` paleidžia atskirą „PostgreSQL 16“ konteinerį, sukuria pradinę schemą ir duomenis tik naujoje bazėje, eksportuoja katalogą ir sustabdo konteinerį, jei pati jį paleido. Tada įdiegiamos PWA priklausomybės ir paruošiamas `src/pwa/dist`. Komanda failų niekur neišsiunčia.
* `preview` pateikia paskutinį paruoštą leidimą. Paleidžiant jį iš naujo duomenų bazės nereikia. Sustabdykite su Ctrl+C.
* Kuriant sąsają po pirmojo eksporto galima naudoti `pnpm run dev` ir [http://localhost:5174](http://localhost:5174). Šiuo režimu „Service Worker“ neregistruojamas. Veikimą be interneto tikrinkite su `preview`.

## Paieška ir naršymas

Paieška veikia pasirinktame skyriuje. Įvedę `Grigaliuniene` skyriuje „Dainos“ rasite tris Onos Grigaliūnienės dainas, o skyriuje „Pateikėjai“ pagal tą pačią užklausą rasite jos kortelę. Didžiųjų raidžių ir diakritinių ženklų skirtumai nesvarbūs.

| Skyrius | Filtrai | Užklausos pavyzdys |
| --- | --- | --- |
| Dainos | `pateikėjas:`, `metai:`, `vieta:`, `albumas:`, `žodžiai:` | `pateikėjas:"Ona Grigaliūnienė" metai:1965` |
| Pateikėjai | `pateikėjas:`, `metai:`, `vieta:` | `metai:1890 vieta:Slabada` |
| Albumai | `albumas:` | `albumas:"Dzūkijos dainos"` |

Dainoms taikomi įrašymo metai ir vieta, pateikėjams – gimimo metai ir gyvenamoji vieta. Dainos teksto frazę rašykite kabutėse, pavyzdžiui, `zodziai:"gegute raibaja"`. Derinant filtrus turi būti tenkinamos visos sąlygos. Pasiūlymus pasirinkite rodyklėmis ir „Enter“, sąrašą užverkite „Esc“. Filtrą pašalinsite spustelėję jo žymą.

Kiekvienas skyrius tame pačiame naršyklės skirtuke įsimena savo užklausą, filtrus, rikiavimą, puslapį ir slinkties vietą. Jie atkuriami perėjus į kitą skyrių ir grįžus, atnaujinus puslapį ar paspaudus „Grįžti į katalogą“. Pakeitus užklausą ar rikiavimą atveriamas pirmas rezultatų puslapis. Išvalius paiešką kitų skyrių pasirinkimai išlieka.

Nuorodoje nurodyta užklausa, rikiavimas ir puslapis turi pirmenybę prieš išsaugotus pasirinkimus. Slinkties vieta lieka skirtuke. Jei naršyklė neleidžia naudoti `sessionStorage`, pasirinkimai atmintyje išlieka iki puslapio įkėlimo iš naujo. Sinchronizavus katalogą, naršyti ir atverti [albumo nuorodą](http://localhost:4174/albumai/1) galima be interneto.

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
2. Pirmą kartą atsisiunčiamas `/catalog/latest.json` ir vienas jame nurodytas JSON failas. Vėliau programa tikrina versiją paleidžiant, sugrįžus į skirtuką ar atsiradus ryšiui, jei nuo paskutinio bandymo praėjo bent 15 minučių. Atnaujinimo mygtukas leidžia tai padaryti iškart. Meniu rodomas paskutinės sėkmingos patikros laikas. Nepasikeitus versijai užtenka vienos užklausos.
3. Pasikeitus versijai patikrinamas išskleisto failo dydis, SHA-256, schemos versija ir įrašų ryšiai. Viena „IndexedDB“ operacija pakeičia visą kopiją ir jos metaduomenis. Kitos kortelės gauna pranešimą. Kol atsisiuntimas nebaigtas arba jam nepavykus pasiekiama ankstesnė kopija.
4. Išvalius svetainės duomenis ar naršyklei pašalinus kopiją, reikės vėl prisijungti prie interneto. Jei pirmos kopijos įrašyti nepavyksta, naršyti galima iki skirtuko uždarymo. Atlaisvinę vietos spauskite „Bandyti dar kartą“. Jei versija ta pati, išsaugoma atmintyje likusi kopija.

## Statinių failų talpinimas

Jei naudojate [automatinį dainų viešinimą](accounts.md#dainų-viešinimas), kelią `/catalog/` susiekite su atskiru serverio atnaujinamu aplanku. Šio aplanko nekeiskite diegdami naują PWA versiją. Vien svečio svetainei pakanka žemiau aprašytos statinės kopijos.

Pateikite tik sėkmingai paruošto `src/pwa/dist` turinį atskiro HTTPS domeno šaknyje. Patogiausia visą leidimą pakeisti vienu veiksmu. Jei failai keliami po vieną, pirmiausia įkelkite naujus išteklius ir katalogo kopiją, tada atnaujinkite `latest.json`. Senus neviešintinus failus pašalinkite iš talpyklos ir svetainės.

| Failai | HTTP nustatymai |
| --- | --- |
| `/catalog/latest.json` | `Cache-Control: no-cache` ir `ETag` |
| `/catalog/<sha256>.json`, `/assets/*` | `Cache-Control: public, max-age=31536000, immutable` |
| `/index.html`, `/sw.js`, `/manifest.json` | `Cache-Control: no-cache` |

Palaikykite JSON glaudinimą. Naršyklėms, kurios priima „gzip“, galima pateikti paruoštą `.json.gz` tuo pačiu `.json` adresu su `Content-Type: application/json`, `Content-Encoding: gzip` ir `Vary: Accept-Encoding`. Nekeiskite išskleisto JSON baitų. Naršymo adresams `/dainos`, `/albumai`, `/pateikejai` ir jų įrašų nuorodoms grąžinkite `index.html`. Nerastiems katalogo failams grąžinkite HTTP 404.

## Patikros

Eksportavimo testas sukuria ir pašalina tik savo laikiną duomenų bazę. Sąsajos testams reikia pradinio katalogo, įdiegto „Chrome“ ir laisvo 4175 prievado. Testai paleidžia atskirą peržiūros serverį ir veikia sustabdžius duomenų bazę.

```sh
pnpm run db:up
node src/Dainynas.Catalog/test-export.mjs
pnpm run db:stop
pnpm run publish:site
pnpm --dir src/pwa run lint
pnpm test
```

Funkciniai testai tikrina skyrių paiešką ir naršymo būsenos atkūrimą su kelių šimtų dainų katalogu. Pasirenkamą spartos matavimą paleiskite atskirai komanda `pnpm --dir src/pwa run benchmark`. Naudojama 10 000 sintetinių dainų, 500 pateikėjų ir 250 albumų. „Chrome“ atveriamas 390 px pločio langas, procesoriaus darbas lėtinamas keturis kartus. Išvedami JSON ir „gzip“ dydžiai, indekso sudarymo trukmė bei 50 paieškų trukmės 95-asis procentilis. Šie matavimai yra informaciniai.

## Asmeninis katalogas

Registruoti naudotojai prisijungę prie interneto gali [tvarkyti asmeninį katalogą](accounts.md#asmeninis-katalogas). Privatūs įrašai saugomi atskiroje paskyrų bazėje. Jie nepatenka į viešą eksportą, „IndexedDB“ ar programos failų podėlį. Svečiai, moderatoriai ir administratoriai mato tik viešą katalogą.
