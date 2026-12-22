# PWA paskyros ir prieigos teisės

Viešas katalogas ir [svečio režimas](guest-pwa.md) veikia sustabdžius paskyrų serverį. Paskyroms naudojama atskira „PostgreSQL 16“ duomenų bazė. Ankstesnės sistemos paskyros neperkeliamos.

## Vietinis paleidimas

Naudokite .NET 10 SDK, „Docker Desktop“, „Node.js“ 24 ir „pnpm“ 12. Komandas vykdykite „PowerShell“ projekto šaknyje. Jei dar neturite paruošto katalogo ir PWA, pirmiausia paleiskite `pnpm run publish:site`.

1. Paleiskite paskyrų duomenų bazę. Jos prievadas yra `127.0.0.1:55433`. Paleidžiamas serveris pats pritaiko EF Core migracijas.

   ```powershell
   pnpm run accounts:up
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

Serverį ir peržiūrą užverkite su Ctrl+C. Sustabdykite paskyrų bazę komanda `pnpm run accounts:stop`. Paskyros išliks atskirame tome `dainynas-accounts_accounts-data`.

## Naudojimas

Meniu pasirinkite „Registruotis“ arba „Prisijungti“. Užsiregistravę iš karto prisijungsite. „Mano paskyra“ rodo el. paštą bei vaidmenį ir leidžia keisti slaptažodį. Keičiant slaptažodį užbaigiamos visos paskyros sesijos.

| Prieiga | Galimybės |
| --- | --- |
| Svečias | Viešas katalogas, registracija, prisijungimas |
| Registruotas naudotojas | Viešas katalogas ir paskyra |
| Moderatorius | Viešas katalogas, paskyra ir atskiras moderavimo puslapis |
| Administratorius | Viešas katalogas, paskyra ir naudotojų administravimas |

Kiekviena paskyra turi vieną vaidmenį. Administratorius gali ieškoti naudotojų, filtruoti pagal vaidmenį ar būseną, keisti vaidmenis, blokuoti ir atblokuoti paskyras, užbaigti sesijas. Savo vaidmens keisti ir savo paskyros blokuoti negalima. Pakeitus teises reikės prisijungti iš naujo. Asmeninių įrašų redagavimas, publikavimo prašymai ir jų vertinimas dar neįdiegti. El. pašto patvirtinimo ir pamiršto slaptažodžio atkūrimo laiškai nesiunčiami.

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

`test:accounts` sukuria laikiną bazę, atsitiktinį raktą bei bandomąjį administratorių ir paleidžia atskirą API. Tikrinami žetonai, teisės, lygiagretūs veiksmai, sąsaja ir atsijungimas be ryšio. Baigus patikrą laikina bazė pašalinama. `pnpm test` atskirai tikrina viešą katalogą be paskyrų serverio.
