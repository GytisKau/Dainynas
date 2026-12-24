# PWA paskyros ir prieigos teisės

Viešas katalogas ir [svečio režimas](guest-pwa.md) veikia sustabdžius paskyrų serverį. Paskyroms naudojama atskira „PostgreSQL 16“ duomenų bazė. Ankstesnės sistemos paskyros neperkeliamos.

## Vietinis paleidimas

Naudokite .NET 10 SDK, „Docker Desktop“, „Node.js“ 24 ir „pnpm“ 12. Komandas vykdykite „PowerShell“ projekto šaknyje. Jei dar neturite paruošto katalogo ir PWA, pirmiausia paleiskite `pnpm run publish:site`.

1. Paleiskite paskyrų (`127.0.0.1:55433`) ir viešo katalogo (`127.0.0.1:55432`) duomenų bazes. Paleidžiamas serveris pats pritaiko EF Core migracijas. Vien paskyroms pakanka `pnpm run accounts:up`.

   ```powershell
   pnpm run moderation:up
   ```

2. Pirmąjį administratorių sukurkite vieną kartą. Naudokite 15–128 ženklų slaptažodį. Nurodžius jau registruotą adresą ar esant administratoriui komanda paskyrų nekeičia. Likusius administratorius galima paskirti naudotojų sąraše.

   ```powershell
   $env:ADMIN_EMAIL = Read-Host "Administratoriaus el. paštas"
   $secret = Read-Host "Slaptažodis" -AsSecureString
   $env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
   try { pnpm run accounts:admin }
   finally {
     Remove-Item Env:ADMIN_PASSWORD, Env:ADMIN_EMAIL
     $secret.Dispose()
   }
   ```

3. Sugeneruokite laikiną vietinį JWT pasirašymo raktą ir paleiskite serverį. Rakto nekelkite į „Git“ ar PWA failus. Pakeitus raktą ankstesni prieigos žetonai nebegalios.

   ```powershell
   $env:Jwt__Key = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))"
   pnpm run accounts:serve
   ```

4. Kitame terminale paleiskite `pnpm run preview` ir atverkite [dainyną](http://localhost:4174). Sąsajai kurti tinka ir `pnpm run dev` su [5174 prievadu](http://localhost:5174). Jei peržiūros serveris jau veikė prieš atnaujinimą, paleiskite jį iš naujo. Abu režimai perduoda `/api` užklausas į `http://127.0.0.1:5180`. Adresą galima pakeisti kintamuoju `DAINYNAS_SERVER`.

Serverį ir peržiūrą užverkite su Ctrl+C. Abi bazes sustabdykite komanda `pnpm run moderation:stop`. Duomenys išliks atskiruose tomuose.

## Naudojimas

Meniu pasirinkite „Registruotis“ arba „Prisijungti“. Sėkmingai užsiregistravus arba prisijungus atsivers „Dainos“. Jei šiame skirtuke jau naršėte dainas, bus atkurta paieška, filtrai, rikiavimas, puslapis ir slinkties vieta. Automatiškai atkūrus sesiją liksite atvertame puslapyje.

Meniu pasirinkę „Mano paskyra“ matysite el. paštą bei vaidmenį ir galėsite keisti slaptažodį. Keičiant slaptažodį užbaigiamos visos paskyros sesijos.

| Prieiga | Galimybės |
| --- | --- |
| Svečias | Viešas katalogas, registracija, prisijungimas |
| Registruotas naudotojas | Viešas katalogas, paskyra, savo dainų, pateikėjų bei albumų tvarkymas ir dainų teikimas viešinimui |
| Moderatorius | Viešas katalogas, paskyra, prašymų peržiūra ir sprendimai dėl viešinimo |
| Administratorius | Viešas katalogas, paskyra ir naudotojų administravimas |

Kiekviena paskyra turi vieną vaidmenį. Administratorius gali ieškoti naudotojų, filtruoti pagal vaidmenį ar būseną, keisti vaidmenis, blokuoti ir atblokuoti paskyras, užbaigti sesijas. Savo vaidmens keisti ir savo paskyros blokuoti negalima. Pakeitus teises reikės prisijungti iš naujo. El. pašto patvirtinimo ir pamiršto slaptažodžio atkūrimo laiškai nesiunčiami.

## Asmeninis katalogas

Prisijungę kaip registruotas naudotojas kiekviename skyriuje galite pasirinkti „Visi“, „Vieši“ arba „Mano“. Pradinis rodinys apima viešus ir jūsų asmeninius įrašus. Spynelė žymi privatų įrašą. Paieška, rodinys, rikiavimas ir puslapis įsimenami atskirai kiekvienam skyriui.

- Pasirinkę „Pridėti“ užpildykite žvaigždute pažymėtus laukus. Kuriant dainą galima iš karto išsaugoti naują pateikėją. Jis išliks kataloge net jei vėliau atsisakysite išsaugoti dainą.
- Nurodykite 1800–2100 metų reikšmes. Nuotraukoms, garso įrašams ir archyvo šaltiniams tinka HTTPS nuorodos be prisijungimo duomenų. Failų įkelti negalima.
- Albumas gali būti tuščias. Viešas ir savo dainas pridėkite po vieną, jų eilę keiskite rodyklėmis. Ta pati daina albume gali būti tik kartą.
- Atverkite privatų įrašą, kad jį redaguotumėte arba ištrintumėte. Prieš ištrinant dainą reikia pašalinti ją iš albumų. Prieš ištrinant pateikėją reikia pakeisti jo dainų pateikėją arba ištrinti dainas. Ištrynus albumą dainos išlieka.

Asmeniniam katalogui reikia interneto ryšio. Naršyklė įrašus laiko tik atmintyje. Atsijungus, pasikeitus paskyrai, nutrūkus ryšiui ar pasibaigus sesijai jie pašalinami. Viešo katalogo kopija lieka įrenginyje.

Asmeninis katalogas įkeliamas prisijungus arba atkūrus sesiją, taip pat ir po ryšio sutrikimo. Jis atnaujinamas grįžus į naršyklės skirtuką, pasirinkus „Atnaujinti katalogą“, sukūrus, pakeitus ar ištrynus įrašą, pateikus arba atšaukus viešinimo prašymą. Kiti atverti skirtukai gauna pranešimą apie pakeitimą ir įrašus atsisiunčia patys. Atveriant dainą, grįžtant į sąrašą, keičiant skyrius ar ieškant naudojami atmintyje esantys duomenys.

## Dainų viešinimas

1. Registruotas naudotojas atveria savo dainą ir spaudžia „Pateikti viešinimui“. Jei pateikėjas privatus, galima pasirinkti jau viešą pateikėją arba kartu pasiūlyti naują. Vardas pateikiamas visada, gimimo metus, gyvenamąją vietą ir nuotrauką reikia pasirinkti atskirai. Peržiūrėkite ir dainos tekstą, vietą bei nuorodas. Pažymėję, kad turite teisę viešinti medžiagą, pateikite prašymą.
2. Kol laukiama sprendimo, prašymą galima atšaukti. Kad galėtumėte pakeisti kartu pateiktą pateikėją, atšaukite visus su juo susijusius laukiančius prašymus. Kelioms to paties pateikėjo dainoms naudojami pirmame aktyviame prašyme pasirinkti duomenys.
3. Moderatorius meniu pasirenka „Moderavimas“. Prašymus galima filtruoti pagal būseną, dainą ar pateikėją. Atvėrus prašymą, galima abu įrašus patvirtinti kartu, susieti dainą su esamu viešu pateikėju arba atmesti prašymą. Prieš susiedami patikrinkite, ar tai tas pats žmogus. Vienodas vardas nėra pakankamas pagrindas. Atmetant būtina nurodyti priežastį. Pastabą matys dainos savininkas. Moderatorius negali peržiūrėti ar tvirtinti savo ankstesnių prašymų.
4. Savininkas dainos puslapyje mato būseną, datą ir pastabą. Atmestą dainą galima pataisyti ir pateikti iš naujo. „Patvirtinta“ reiškia, kad sprendimas priimtas. „Paskelbta“ atsiranda atnaujinus katalogo failus. Moderatoriaus sprendimai matomi po artimiausio asmeninio katalogo atnaujinimo. Norėdami patikrinti būseną iškart, meniu pasirinkite „Atnaujinti katalogą“.
5. „Visi“ rodo asmeninį originalą vieną kartą, „Vieši“ rodo paskelbtą kopiją, „Mano“ rodo asmeninę dainą. Redaguojant ar trinant originalą viešas įrašas nepasikeičia. Paskelbtų įrašų taisymas, pašalinimas, atskiras pateikėjų ir albumų viešinimas į šį etapą neįtraukti.

## Viešinimo API ir diegimas

- Savininkas pateikia `POST /api/me/songs/{id}/publication-requests` su dainos peržiūra (`song`), nuoroda (`performer`), pasirinktais naujo pateikėjo laukais (`proposed`) ir teisių patvirtinimu (`confirmed`). Istorija ir vienas prašymas gaunami per `GET /api/me/publication-requests` ir `GET /api/me/publication-requests/{id}`. Atšaukiama per `POST /api/me/publication-requests/{id}/cancel`.
- Moderatoriaus sąrašas ir peržiūra pasiekiami per `GET /api/moderation/requests` ir `GET /api/moderation/requests/{id}`. Sprendimai siunčiami metodu `POST`, prie konkretaus prašymo pridedant `/approve` arba `/reject`. Nurodykite `note` ir, jei siejama su viešu pateikėju, `publicPerformerId`. Pasikeitus prašymui grąžinamas HTTP 409. Prieš tęsdami atnaujinkite peržiūrą.
- Vietiniam režimui serveris, `dev` ir `preview` naudoja `src/pwa/public/catalog`. PWA kompiliavimas pakeičia `dist`, todėl automatiniam viešinimui naudokite atskirą aplanką. Diegdami nustatykite `ConnectionStrings__Catalog` į viešo katalogo bazę ir `Catalog__Directory` į absoliutų rašymui prieinamą kelią. Naudokite tą pačią katalogo bazę ir aplanką kaip rankinio eksporto metu. Eksportuotojo komandai jungtis perduodama per `CATALOG_CONNECTION`. Prieš paleisdami serverį paruoškite pradinę versiją komanda `dotnet run --project src/Dainynas.Catalog -c Release -- $env:Catalog__Directory`.
- Iš to aplanko tiesiogiai pateikite tik `/catalog/latest.json` bei versijuotus JSON failus pagal [statinių failų taisykles](guest-pwa.md#statinių-failų-talpinimas). Maršrutams `/moderavimas/{id}` taip pat grąžinkite PWA `index.html`. Platinant į kitą serverį reikalingas bendras failų sistemos aplankas. Ši versija savaime failų į debesiją nesiunčia.
- Sprendimas ir užduotis įrašomi vienoje paskyrų bazės transakcijoje. Pirmą kartą viešinant į senesnę katalogo bazę sukuriama lentelė `PublicationReceipts`. Katalogo bazės naudotojui reikalingos teisės ją sukurti bei įrašyti duomenis. Pasikartojanti užduotis naudoja tą patį publikacijos identifikatorių. Rankinis ir automatinis eksportas naudoja bendrą „PostgreSQL“ užraktą. Nepavykus paskelbti tikrinkite serverio žurnalą pagal prašymo numerį, ryšį su baze ir aplanko teises. Po 1, 5 ir 15 minučių atliekami pakartotiniai bandymai. Jiems pasibaigus, moderatorius gali pasirinkti „Bandyti dar kartą“ (`POST /api/moderation/requests/{id}/retry`). Neužbaigtos užduotys tęsiamos iš naujo paleidus serverį.

## Asmeninio katalogo API

Tik `User` vaidmeniui leidžiama naudoti `GET /api/me/catalog` ir keisti įrašus. Savininką serveris nustato pagal JWT. Kūrimo užklausos siunčiamos metodu `POST` adresais `/api/me/songs`, `/api/me/performers`, `/api/me/albums`. Redaguojant (`PUT`) ir trinant (`DELETE`) prie adreso pridedamas `/{id}`. Dainos lauke `performer` ir albumo masyve `songs` naudojamos nuorodos `{"source":"public","id":1}` arba `{"source":"personal","id":1}`. Albumo masyvo tvarka atitinka dainų eilę.

Serveris tikrina viešo katalogo failo dydį ir SHA-256 kontrolinę sumą. Jei failai nepasiekiami, įrašant nuorodas į viešus įrašus grąžinamas HTTP 503. Jei viešo įrašo nebėra, atverkite asmeninį įrašą ir pakeiskite pateikėją arba pašalinkite nepasiekiamą dainą iš albumo.

## Sesijos ir diegimas

- PWA laiko 10 minučių galiojantį JWT tik atmintyje. Aktyviame skirtuke jis atnaujinamas likus minutei iki galiojimo pabaigos. Atnaujinimo slapukas galioja iki septynių dienų nuo prisijungimo. Kiekvieną kartą jis pakeičiamas. Pakartotinai panaudojus seną slapuką visa susijusi sesija atšaukiama.
- Naršyklėje išlieka tik neslaptas prisijungimo arba laukiančio atsijungimo požymis ir `HttpOnly` slapukas. Be ryšio prieinamas viešas katalogas. Atsijungus be ryšio, paskyros duomenys iškart pašalinami iš atvertų skirtukų. Serveris sesiją užbaigs atkūrus ryšį ir atvėrus programą. Kol serveris to nepatvirtino, sesija jame dar gali galioti.
- [OpenAPI aprašas](http://127.0.0.1:5180/openapi/v1.json) pateikiamas paskyrų serveryje. Saugomoms užklausoms perduokite `Authorization: Bearer <JWT>`. Visoms duomenis keičiančioms užklausoms pridėkite `X-Dainynas-Request: 1`. Atnaujinimui ir atsijungimui naršyklė siunčia slapuką. Po penkių nesėkmingų prisijungimų paskyra penkioms minutėms užrakinama.
- Viešai diegdami naudokite HTTPS. Iš to paties domeno perduokite `/api/*` užklausas paskyrų serveriui. Išlaikykite slapukų, autorizacijos ir `Cache-Control: no-store` antraštes. Neįjunkite tarpdomeninės prieigos. Paskyrų puslapiams `/prisijungti`, `/registracija`, `/paskyra`, `/moderavimas` ir `/administravimas/naudotojai` grąžinkite PWA `index.html`.
- Nurodykite `ConnectionStrings__Accounts` atskirai „PostgreSQL“ bazei ir pastovų `Jwt__Key` iš slaptų duomenų saugyklos. Raktas turi būti bent 32 atsitiktiniai baitai, užkoduoti „Base64“. Vietinė „Compose“ konfigūracija skirta kūrimui. Serveris riboja prisijungimo, registracijos ir slaptažodžio keitimo užklausas iki 30 per minutę vienam matomam IP adresui. Jei naudojate tarpinį serverį, įvertinkite bendrą jo adresui taikomą ribą.

## Patikros

Paruoškite PWA ir paleiskite paskyrų duomenų bazę. Reikia „Chrome“ ir laisvų 4175 bei 4176 prievadų.

```powershell
pnpm run accounts:up
pnpm run test:accounts
pnpm test
pnpm run accounts:stop
```

`test:accounts` paleidžia atskirą API su atsitiktiniu raktu, laikinomis paskyrų ir katalogo bazėmis bei atskiru eksporto aplanku. Tikrinami žetonai, teisės, lygiagretūs veiksmai, įrašų atskyrimas pagal savininką, albumų tvarka, prašymų nagrinėjimas, viešinimas ir darbas be ryšio. Testas tyčia sutrikdo vieną `latest.json` įrašymą ir patikrina, kad pakartojus eksportą daina nesidubliuoja. Baigus patikrą laikinos bazės ir aplankas pašalinami. `pnpm test` atskirai tikrina viešą katalogą be paskyrų serverio.
