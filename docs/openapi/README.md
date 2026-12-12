# Dainynas · API dokumentacija

[OpenAPI 3.1.1 specifikacija](v1.json) · API v1 · 42 keliai · 55 operacijos

Ši dokumentacija skirta elektroninio folklorinių dainų dainyno API. Ji parengta iš vietinės specifikacijos ir ASP.NET Core valdiklių. Pavyzdžiai iliustruoja atskiras situacijas, todėl duomenų bazėje ID, datos, failai ir žetonai skirsis.

## Nuo ko pradėti

Pavyzdžiai naudoja „JavaScript“ `fetch`. Atverkite vietinę „Dainyno“ svetainę (pvz., `http://localhost:8080`) ir naršyklės kūrėjo įrankių skiltį **Console**. Santykiniai adresai `/api/…` siunčia užklausas į tą pačią svetainę. Rašymo operacijos keičia duomenis, todėl naudokite bandomąją aplinką.

Vieną kartą vykdykite šį fragmentą. Jis paruošia kintamąjį `session` ir parodo pirmą viešų dainų puslapį.

```javascript
let session = null

{
  const response = await fetch('/api/Songs?page=1&pageSize=10')

  if (response.ok) {
    const data = await response.json()
    console.table(data.items)
  } else {
    console.error(response.status, await response.text())
  }
}
```

Toliau vykdykite po vieną užklausos pavyzdį tame pačiame skirtuke. Pakeiskite pavyzdinius duomenis savo bandomosios aplinkos reikšmėmis.

1. **Prisijungimas.** [Prisijunkite](#op-login) arba [užregistruokite paskyrą](#op-register). Abu pavyzdžiai įrašo atsakymą į `session`. Kitose užklausose `session.token` naudojamas kaip prieigos žetonas.
2. **Pateikėjas.** [Įkelkite nuotrauką](#op-uploadphoto), perduokite gautą `id` kaip `photoMediaId` [kurdami pateikėją](#op-createperformer). Nuotrauka neprivaloma. [Pateikite juodraštį](#op-submitperformer) ir sulaukite patvirtinimo.
3. **Daina.** [Įkelkite MP3](#op-uploadaudio) ir [sukurkite dainą](#op-createsong) su `audioMediaId` bei paskelbto pateikėjo `performerId`. [Pateikę dainą](#op-submitsong) gausite `requestId`. Jis žymi moderavimo užklausą, o dainai identifikuoti naudojamas atskiras ID.
4. **Moderavimas.** Naudokite moderatoriaus arba administratoriaus žetoną. [Peržiūrėkite užklausą](#op-getrequest) ir ją [patvirtinkite](#op-approverequest) arba [atmeskite](#op-rejectrequest). Pakartotinis sprendimas grąžina `409`.
5. **Albumas.** [Sukurkite albumą](#op-createalbum) su `songIds` pageidaujama tvarka. [Pateikite albumą publikuoti](#op-submitalbum), kai visos jo dainos jau paskelbtos.

## Bendros taisyklės

- **Sesija.** Prieigos žetonas galioja 10 minučių, atnaujinimo žetonas – 7 dienas. [Žetonų atnaujinimo](#op-refresh) pavyzdys siunčia `session.refreshToken` JSON kūne. Perkrovę puslapį vėl vykdykite pradinį fragmentą ir [atkurkite sesiją](#op-restore). Naršyklė pati išsiunčia `HttpOnly` slapuką `dainynas.refresh`. Abiem atvejais sėkmingas atsakymas pakeičia `session`. Tikrų slaptažodžių ir žetonų neskelbkite.
- **Puslapiavimas.** Numatyta `page=1` ir `pageSize=10`. Puslapio dydis gali būti 1–100. Atsakyme `items` yra puslapio įrašai, `totalItems` ir `totalPages` apima visus atrinktus duomenis.
- **Prieiga.** Viešoms užklausoms JWT neprivalomas. Jei norite gauti ir jums prieinamus neviešus duomenis, prie `fetch` parinkčių pridėkite `` headers: { Authorization: `Bearer ${session.token}` } ``. Jei `headers` jau yra, papildykite jį lauku `Authorization`. Lauke `links` pateikiamos susijusių įrašų ir leidžiamų veiksmų nuorodos. Kai kuriems neprieinamiems įrašams grąžinamas `404`.
- **Publikavimas.** Įrašo būsenos yra `Draft`, `Pending` ir `Published`. Moderavimo užklausos būsenos yra `Pending`, `Approved` ir `Rejected`. Įrašo ir užklausos būsenos saugomos atskirai.
- **Rezultatai.** HTTP būseną rodo `response.status`. Patikrinkite `response.ok`, nes `fetch` grąžina atsakymą ir esant HTTP klaidai. Atsakymas `204` neturi kūno. Klaidos kūnas skaitomas kaip tekstas, nes gali būti tuščias arba turėti skirtingos struktūros JSON.
- **Failai.** Įkėlimo pavyzdys puslapio viršuje prideda failo pasirinkimo lauką. Pasirinkus failą jis iškart siunčiamas kaip `FormData`. Naršyklė pati nustato `Content-Type` ir formos dalių skirtuką. Atsisiunčiamus failus pavyzdžiai skaito naudodami `response.blob()`.

<a id="rodykle"></a>

## Operacijų rodyklė

### Autentifikavimas

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `POST` | `/api/Auth/register` | [Užregistruoti naudotoją](#op-register) |
| `POST` | `/api/Auth/login` | [Prisijungti](#op-login) |
| `GET` | `/api/Auth/me` | [Gauti savo paskyros duomenis](#op-getme) |
| `GET` | `/api/Auth/admin` | [Patikrinti administratoriaus prieigą](#op-checkadmin) |
| `POST` | `/api/Auth/refresh` | [Atnaujinti žetonus](#op-refresh) |
| `POST` | `/api/Auth/restore` | [Atkurti sesiją iš slapuko](#op-restore) |
| `POST` | `/api/Auth/logout` | [Atsijungti](#op-logout) |

### Pateikėjai

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `GET` | `/api/Performers` | [Rasti pateikėjus](#op-listperformers) |
| `GET` | `/api/Performers/mine` | [Gauti savo pateikėjų sąrašą](#op-mineperformers) |
| `GET` | `/api/Performers/{id}` | [Gauti pateikėją](#op-getperformer) |
| `POST` | `/api/Performers` | [Sukurti pateikėjo juodraštį](#op-createperformer) |
| `PUT` | `/api/Performers/{id}` | [Redaguoti pateikėją](#op-updateperformer) |
| `POST` | `/api/Performers/{id}/submit` | [Pateikti pateikėją publikuoti](#op-submitperformer) |
| `POST` | `/api/Performers/{id}/unpublish` | [Atšaukti pateikėjo publikavimą](#op-unpublishperformer) |
| `DELETE` | `/api/Performers/{id}` | [Pašalinti pateikėjo juodraštį](#op-deleteperformer) |
| `GET` | `/api/Performers/{id}/profile` | [Gauti pateikėjo profilį](#op-getperformerprofile) |
| `GET` | `/api/Performers/{id}/songs` | [Rasti pateikėjo dainas](#op-listperformersongs) |
| `GET` | `/api/Performers/{performerId}/songs/{songId}/comments` | [Gauti pateikėjo dainos komentarus](#op-listperformersongcomments) |

### Dainos

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `GET` | `/api/Songs` | [Rasti dainas](#op-listsongs) |
| `GET` | `/api/Songs/mine` | [Gauti savo dainų sąrašą](#op-minesongs) |
| `GET` | `/api/Songs/{id}` | [Gauti dainą](#op-getsong) |
| `POST` | `/api/Songs` | [Sukurti dainos juodraštį](#op-createsong) |
| `PUT` | `/api/Songs/{id}` | [Redaguoti dainą](#op-updatesong) |
| `POST` | `/api/Songs/{id}/submit` | [Pateikti dainą publikuoti](#op-submitsong) |
| `POST` | `/api/Songs/{id}/unpublish` | [Atšaukti dainos publikavimą](#op-unpublishsong) |
| `DELETE` | `/api/Songs/{id}` | [Pašalinti dainos juodraštį](#op-deletesong) |

### Albumai

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `GET` | `/api/Albums` | [Rasti albumus](#op-listalbums) |
| `GET` | `/api/Albums/mine` | [Gauti savo albumų sąrašą](#op-minealbums) |
| `GET` | `/api/Albums/{id}` | [Gauti albumą](#op-getalbum) |
| `POST` | `/api/Albums` | [Sukurti albumo juodraštį](#op-createalbum) |
| `PUT` | `/api/Albums/{id}` | [Redaguoti albumą](#op-updatealbum) |
| `POST` | `/api/Albums/{id}/submit` | [Pateikti albumą publikuoti](#op-submitalbum) |
| `POST` | `/api/Albums/{id}/unpublish` | [Atšaukti albumo publikavimą](#op-unpublishalbum) |
| `DELETE` | `/api/Albums/{id}` | [Pašalinti albumo juodraštį](#op-deletealbum) |
| `PUT` | `/api/Albums/{id}/songs/{songId}` | [Pridėti dainą prie albumo](#op-addalbumsong) |
| `DELETE` | `/api/Albums/{id}/songs/{songId}` | [Išimti dainą iš albumo](#op-removealbumsong) |

### Komentarai

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `GET` | `/api/Comments` | [Rasti komentarus](#op-listcomments) |
| `GET` | `/api/Comments/{id}` | [Gauti komentarą](#op-getcomment) |
| `POST` | `/api/Comments` | [Parašyti komentarą](#op-createcomment) |
| `PUT` | `/api/Comments/{id}` | [Redaguoti komentarą](#op-updatecomment) |
| `DELETE` | `/api/Comments/{id}` | [Pašalinti komentarą](#op-deletecomment) |

### Pateikėjų nuotraukos

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `POST` | `/api/performer-photos` | [Įkelti pateikėjo nuotrauką](#op-uploadphoto) |
| `GET` | `/api/performer-photos/{id}` | [Atsisiųsti pateikėjo nuotrauką](#op-getphoto) |

### Dainų garso įrašai

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `POST` | `/api/song-audio` | [Įkelti dainos garso įrašą](#op-uploadaudio) |
| `GET` | `/api/song-audio/{id}` | [Atsisiųsti dainos garso įrašą](#op-getaudio) |

### Moderavimas

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `GET` | `/api/moderation/requests` | [Rasti moderavimo užklausas](#op-listrequests) |
| `GET` | `/api/moderation/requests/{id}` | [Peržiūrėti moderavimo užklausą](#op-getrequest) |
| `POST` | `/api/moderation/requests/{id}/approve` | [Patvirtinti užklausą](#op-approverequest) |
| `POST` | `/api/moderation/requests/{id}/reject` | [Atmesti užklausą](#op-rejectrequest) |

### Naudotojų administravimas

| Metodas | Kelias | Veiksmas |
|---|---|---|
| `GET` | `/api/admin/users` | [Rasti naudotojus](#op-listusers) |
| `GET` | `/api/admin/users/{id}` | [Gauti naudotojo duomenis](#op-getuser) |
| `PUT` | `/api/admin/users/{id}/role` | [Pakeisti naudotojo rolę](#op-changerole) |
| `POST` | `/api/admin/users/{id}/block` | [Užblokuoti naudotoją](#op-blockuser) |
| `POST` | `/api/admin/users/{id}/unblock` | [Atblokuoti naudotoją](#op-unblockuser) |
| `POST` | `/api/admin/users/{id}/revoke-sessions` | [Atšaukti visas naudotojo sesijas](#op-revokesessions) |

## Autentifikavimas · užklausos ir atsakymai

<a id="op-register"></a>

### Užregistruoti naudotoją

**POST** `/api/Auth/register` · Be JWT

El. paštas normalizuojamas. Slaptažodį turi sudaryti bent 8 simboliai. Naujai paskyrai suteikiama User rolė.

application/json  ·  RegisterDto  ·  Privalomi laukai – email, password.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Auth/register', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: 'ona@example.org',
      password: 'Pavyzdys-2026!',
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    session = await response.json()
    console.log(response.status, session.role, session.expiresAt)
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `201 Created` | Išduota žetonų pora ir nustatytas sesijos slapukas. |
| `400 Bad Request` | El. paštas užimtas arba duomenys netinkami. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**201 · antraštės**

```http
Set-Cookie: dainynas.refresh=pavyzdinis-atnaujinimo-zetonas; path=/api; samesite=strict; httponly
```

**201 · application/json**

```json
{
  "token": "pavyzdinis.jwt.zetonas",
  "refreshToken": "pavyzdinis-atnaujinimo-zetonas",
  "expiresAt": "2026-11-25T10:10:00Z",
  "refreshExpiresAt": "2026-12-02T10:00:00Z",
  "role": "User"
}
```

**400 · application/json**

```json
{
  "message": "User with this email already exists."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Email": [
      "The Email field is required."
    ]
  }
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-login"></a>

### Prisijungti

**POST** `/api/Auth/login` · Be JWT

Sėkmingai prisijungus token naudojamas kaip Bearer žetonas. Prieigos žetonas galioja 10 minučių, atnaujinimo žetonas – 7 dienas.

application/json  ·  LoginDto  ·  Privalomi laukai – email, password.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: 'ona@example.org',
      password: 'Pavyzdys-2026!',
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    session = await response.json()
    console.log(response.status, session.role, session.expiresAt)
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Išduota žetonų pora ir nustatytas sesijos slapukas. |
| `400 Bad Request` | Pateikti duomenys neatitinka schemos. |
| `401 Unauthorized` | Neteisingi prisijungimo duomenys arba paskyra užblokuota. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**200 · antraštės**

```http
Set-Cookie: dainynas.refresh=pavyzdinis-atnaujinimo-zetonas; path=/api; samesite=strict; httponly
```

**200 · application/json**

```json
{
  "token": "pavyzdinis.jwt.zetonas",
  "refreshToken": "pavyzdinis-atnaujinimo-zetonas",
  "expiresAt": "2026-11-25T10:10:00Z",
  "refreshExpiresAt": "2026-12-02T10:00:00Z",
  "role": "User"
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Email": [
      "The Email field is required."
    ]
  }
}
```

**401 · application/json**

```json
{
  "message": "Invalid email or password."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getme"></a>

### Gauti savo paskyros duomenis

**GET** `/api/Auth/me` · Prisijungęs naudotojas

Grąžinami JWT įrašyti naudotojo duomenys. ID yra eilutė.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Auth/me', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |

**200 · application/json**

```json
{
  "id": "7",
  "email": "ona@example.org",
  "role": "User"
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-checkadmin"></a>

### Patikrinti administratoriaus prieigą

**GET** `/api/Auth/admin` · Admin

Patikrina, ar galima naudotis administratoriaus funkcijomis. Reikalinga Admin rolė.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Auth/admin', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Prieiga suteikta. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |

**200 · application/json**

```json
{
  "message": "Admin access granted."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-refresh"></a>

### Atnaujinti žetonus

**POST** `/api/Auth/refresh` · Be JWT

Pateikite refreshToken iš paskutinio atsakymo. Sėkmingai atnaujinus sesiją, ankstesnė žetonų pora nebetinka.

application/json  ·  RefreshTokenDto  ·  Privalomas laukas – refreshToken.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      refreshToken: session.refreshToken,
    }),
  })

  if (!response.ok) {
    if (response.status === 401) session = null
    console.error(response.status, await response.text())
  } else {
    session = await response.json()
    console.log(response.status, session.role, session.expiresAt)
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Išduota žetonų pora ir nustatytas sesijos slapukas. |
| `400 Bad Request` | Pateikti duomenys neatitinka schemos. |
| `401 Unauthorized` | Atnaujinimo žetonas nebegalioja. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**200 · antraštės**

```http
Set-Cookie: dainynas.refresh=pavyzdinis-atnaujinimo-zetonas; path=/api; samesite=strict; httponly
```

**200 · application/json**

```json
{
  "token": "pavyzdinis.jwt.zetonas",
  "refreshToken": "pavyzdinis-atnaujinimo-zetonas",
  "expiresAt": "2026-11-25T10:10:00Z",
  "refreshExpiresAt": "2026-12-02T10:00:00Z",
  "role": "User"
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "RefreshToken": [
      "The RefreshToken field is required."
    ]
  }
}
```

**401 · application/json**

```json
{
  "message": "Invalid or expired refresh token."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-restore"></a>

### Atkurti sesiją iš slapuko

**POST** `/api/Auth/restore` · Sesijos slapukas, jei yra

Būtina antraštė X-Dainynas-Request su reikšme 1. Jei slapukas galioja, API pakeičia žetonų porą.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `X-Dainynas-Request` | Antraštėje | Taip | Privaloma sesijos atkūrimo žyma. | `1` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Auth/restore', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'X-Dainynas-Request': '1',
    },
  })

  if (!response.ok) {
    if (response.status === 401) session = null
    console.error(response.status, await response.text())
  } else if (response.status === 204) {
    session = null
    console.log(response.status, 'Nėra sesijos slapuko.')
  } else {
    session = await response.json()
    console.log(response.status, session.role, session.expiresAt)
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Išduota žetonų pora ir nustatytas sesijos slapukas. |
| `204 No Content` | Nėra sesijos slapuko. Atsakymo kūno nėra. |
| `400 Bad Request` | Trūksta X-Dainynas-Request antraštės arba jos reikšmė nėra 1. |
| `401 Unauthorized` | Atnaujinimo žetonas nebegalioja. |

**200 · antraštės**

```http
Set-Cookie: dainynas.refresh=pavyzdinis-atnaujinimo-zetonas; path=/api; samesite=strict; httponly
```

**200 · application/json**

```json
{
  "token": "pavyzdinis.jwt.zetonas",
  "refreshToken": "pavyzdinis-atnaujinimo-zetonas",
  "expiresAt": "2026-11-25T10:10:00Z",
  "refreshExpiresAt": "2026-12-02T10:00:00Z",
  "role": "User"
}
```

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**400 · application/problem+json**

```json
{
  "title": "Bad Request",
  "status": 400
}
```

**401 · application/json**

```json
{
  "message": "Invalid or expired refresh token."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-logout"></a>

### Atsijungti

**POST** `/api/Auth/logout` · Prisijungęs naudotojas

Atšaukiama dabartinė sesija ir pašalinamas slapukas. Kitos sesijos lieka aktyvios.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    session = null
    console.log(response.status, 'Sesija atšaukta.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Sesija atšaukta. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |

**204 · antraštės**

```http
Set-Cookie: dainynas.refresh=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/api; samesite=strict; httponly
```

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

[Grįžti į rodyklę](#rodykle)

---

## Pateikėjai · užklausos ir atsakymai

<a id="op-listperformers"></a>

### Rasti pateikėjus

**GET** `/api/Performers` · Vieša, JWT neprivalomas

Grąžinami tik paskelbti pateikėjai. Rezultatai rikiuojami pagal ID didėjimo tvarka.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `name` | Užklausoje | Ne | Pateikėjo vardo fragmentas. | `Ona` |
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers?name=Ona&page=1&pageSize=10')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Grąžintas viešo katalogo puslapis. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 7,
      "name": "Ona Beržienė",
      "birthYear": 1942,
      "residence": "Varėna",
      "photoUrl": null,
      "photoMediaId": "f247492b-1a6a-4f3d-bc55-989bb85de8fa",
      "publicationStatus": "Published",
      "links": {
        "self": {
          "href": "/api/performers/7",
          "method": "GET"
        },
        "songs": {
          "href": "/api/performers/7/songs",
          "method": "GET"
        },
        "profile": {
          "href": "/api/performers/7/profile",
          "method": "GET"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-mineperformers"></a>

### Gauti savo pateikėjų sąrašą

**GET** `/api/Performers/mine` · Prisijungęs naudotojas

Grąžinami prisijungusio naudotojo įrašai, įskaitant juodraščius ir laukiančius sprendimo.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/mine?page=1&pageSize=10', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 7,
      "name": "Ona Beržienė",
      "birthYear": 1942,
      "residence": "Varėna",
      "photoUrl": null,
      "photoMediaId": "f247492b-1a6a-4f3d-bc55-989bb85de8fa",
      "publicationStatus": "Draft",
      "links": {
        "self": {
          "href": "/api/performers/7",
          "method": "GET"
        },
        "songs": {
          "href": "/api/performers/7/songs",
          "method": "GET"
        },
        "profile": {
          "href": "/api/performers/7/profile",
          "method": "GET"
        },
        "update": {
          "href": "/api/performers/7",
          "method": "PUT"
        },
        "submit": {
          "href": "/api/performers/7/submit",
          "method": "POST"
        },
        "delete": {
          "href": "/api/performers/7",
          "method": "DELETE"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getperformer"></a>

### Gauti pateikėją

**GET** `/api/Performers/{id}` · Vieša, JWT neprivalomas

Viešas įrašas prieinamas visiems. Neviešą įrašą mato savininkas, moderatorius ir administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Pateikėjo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
{
  "id": 7,
  "name": "Ona Beržienė",
  "birthYear": 1942,
  "residence": "Varėna",
  "photoUrl": null,
  "photoMediaId": "f247492b-1a6a-4f3d-bc55-989bb85de8fa",
  "publicationStatus": "Published",
  "links": {
    "self": {
      "href": "/api/performers/7",
      "method": "GET"
    },
    "songs": {
      "href": "/api/performers/7/songs",
      "method": "GET"
    },
    "profile": {
      "href": "/api/performers/7/profile",
      "method": "GET"
    }
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-createperformer"></a>

### Sukurti pateikėjo juodraštį

**POST** `/api/Performers` · Prisijungęs naudotojas

Sukuriamas Draft būsenos įrašas. Nuotraukai naudokite photoMediaId arba photoUrl. Jei nuotraukos nėra, abu laukai gali būti null.

application/json  ·  CreatePerformerDto  ·  Privalomas laukas – name.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Ona Beržienė',
      birthYear: 1942,
      residence: 'Varėna',
      photoUrl: null,
      photoMediaId: 'f247492b-1a6a-4f3d-bc55-989bb85de8fa',
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `201 Created` | Įrašas sukurtas. Adresas pateikiamas Location antraštėje. |
| `400 Bad Request` | Netinkami pateikėjo duomenys arba nuotrauka. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**201 · antraštės**

```http
Location: http://localhost:8080/api/Performers/7
```

**201 · application/json**

```json
{
  "id": 7,
  "name": "Ona Beržienė",
  "birthYear": 1942,
  "residence": "Varėna",
  "photoUrl": null,
  "photoMediaId": "f247492b-1a6a-4f3d-bc55-989bb85de8fa",
  "publicationStatus": "Draft",
  "links": {
    "self": {
      "href": "/api/performers/7",
      "method": "GET"
    },
    "songs": {
      "href": "/api/performers/7/songs",
      "method": "GET"
    },
    "profile": {
      "href": "/api/performers/7/profile",
      "method": "GET"
    },
    "update": {
      "href": "/api/performers/7",
      "method": "PUT"
    },
    "submit": {
      "href": "/api/performers/7/submit",
      "method": "POST"
    },
    "delete": {
      "href": "/api/performers/7",
      "method": "DELETE"
    }
  }
}
```

**400 · application/json**

```json
{
  "message": "Pasirink savo įkeltą nuotrauką arba vieną išorinę nuorodą."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Name": [
      "The Name field is required."
    ]
  }
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-updateperformer"></a>

### Redaguoti pateikėją

**PUT** `/api/Performers/{id}` · Savininkas, Moderator arba Admin

Juodraštis keičiamas iš karto. Viešo įrašo pakeitimams sukuriama Update užklausa. Norėdami palikti įkeltą nuotrauką, perduokite esamą photoMediaId. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Pateikėjo ID. | `7` |

application/json  ·  UpdatePerformerDto  ·  Privalomas laukas – name.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Ona Beržienė',
      birthYear: 1942,
      residence: 'Merkinė',
      photoUrl: null,
      photoMediaId: 'f247492b-1a6a-4f3d-bc55-989bb85de8fa',
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else if (response.status === 204) {
    console.log(response.status, 'Juodraštis atnaujintas.')
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `202 Accepted` | Siūlomi pakeitimai perduoti moderuoti. Vieša versija dar nepasikeitė. |
| `204 No Content` | Juodraštis atnaujintas. Atsakymo kūno nėra. |
| `400 Bad Request` | Netinkami pateikėjo duomenys arba nuotrauka. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Įrašas laukia sprendimo, jau yra aktyvi užklausa arba netinkama būsena. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**202 · application/json**

```json
{
  "requestId": 41,
  "status": "Pending",
  "message": "Proposed changes are awaiting moderation."
}
```

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**400 · application/json**

```json
{
  "message": "Pasirink savo įkeltą nuotrauką arba vieną išorinę nuorodą."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Name": [
      "The Name field is required."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "A moderation request already exists."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-submitperformer"></a>

### Pateikti pateikėją publikuoti

**POST** `/api/Performers/{id}/submit` · Savininkas, Moderator arba Admin

Juodraščio būsena pasikeičia į Pending. Sukuriama Publish užklausa. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Pateikėjo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7/submit', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `202 Accepted` | Publikavimo užklausa įtraukta į eilę. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Tai nėra juodraštis arba jau yra aktyvi užklausa. |

**202 · application/json**

```json
{
  "requestId": 40,
  "status": "Pending",
  "message": "Performer submitted for publication."
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only drafts can be submitted."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-unpublishperformer"></a>

### Atšaukti pateikėjo publikavimą

**POST** `/api/Performers/{id}/unpublish` · Savininkas, Moderator arba Admin

Paskelbtas įrašas grąžinamas į Draft būseną. Negali likti viešų šio pateikėjo dainų. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Pateikėjo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7/unpublish', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Įrašas nebėra viešas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Įrašas nebėra viešas. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Įrašas neviešas arba yra neišspręstų priklausomybių. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only published performers can be unpublished."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-deleteperformer"></a>

### Pašalinti pateikėjo juodraštį

**DELETE** `/api/Performers/{id}` · Savininkas, Moderator arba Admin

Šalinti galima tik Draft būsenos įrašą. Pateikėjo negalima pašalinti, jei jis turi dainų arba moderavimo istoriją. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Pateikėjo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Juodraštis pašalintas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Juodraštis pašalintas. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Netinkama būsena, susiję įrašai arba moderavimo istorija. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only unpublished drafts can be deleted."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getperformerprofile"></a>

### Gauti pateikėjo profilį

**GET** `/api/Performers/{id}/profile` · Vieša, JWT neprivalomas

Į profilį įtraukiamos prieinamos dainos ir jų skaičius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Pateikėjo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7/profile')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
{
  "id": 7,
  "name": "Ona Beržienė",
  "birthYear": 1942,
  "residence": "Varėna",
  "photoUrl": null,
  "photoMediaId": "f247492b-1a6a-4f3d-bc55-989bb85de8fa",
  "publicationStatus": "Published",
  "links": {
    "self": {
      "href": "/api/performers/7/profile",
      "method": "GET"
    },
    "performer": {
      "href": "/api/performers/7",
      "method": "GET"
    },
    "songs": {
      "href": "/api/performers/7/songs",
      "method": "GET"
    }
  },
  "songCount": 1,
  "songs": [
    {
      "id": 15,
      "title": "Oi giria, giria",
      "recordingYear": 1984,
      "links": {
        "self": {
          "href": "/api/songs/15",
          "method": "GET"
        },
        "comments": {
          "href": "/api/performers/7/songs/15/comments",
          "method": "GET"
        }
      }
    }
  ]
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-listperformersongs"></a>

### Rasti pateikėjo dainas

**GET** `/api/Performers/{id}/songs` · Vieša, JWT neprivalomas

Atrenkamos prieinamos pasirinkto pateikėjo dainos. Galima ieškoti pagal pavadinimą.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Pateikėjo ID. | `7` |
| `title` | Užklausoje | Ne | Pavadinimo fragmentas. | `giria` |
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7/songs?title=giria&page=1&pageSize=10')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 15,
      "title": "Oi giria, giria",
      "lyrics": "Oi giria, giria, žalioji giria",
      "recordingYear": 1984,
      "recordingPlace": "Varėna",
      "externalArchiveUrl": null,
      "audioUrl": null,
      "audioMediaId": "66e54c88-04bd-405e-aeb6-27c23ca63b01",
      "performerId": 7,
      "publicationStatus": "Published",
      "performerName": "Ona Beržienė",
      "links": {
        "self": {
          "href": "/api/songs/15",
          "method": "GET"
        },
        "performer": {
          "href": "/api/performers/7",
          "method": "GET"
        },
        "comments": {
          "href": "/api/performers/7/songs/15/comments",
          "method": "GET"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-listperformersongcomments"></a>

### Gauti pateikėjo dainos komentarus

**GET** `/api/Performers/{performerId}/songs/{songId}/comments` · Vieša, JWT neprivalomas

Grąžinamas komentarų masyvas be puslapiavimo. Daina turi priklausyti pasirinktam pateikėjui.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `performerId` | Kelyje | Taip | Pateikėjo ID. | `7` |
| `songId` | Kelyje | Taip | Dainos ID. | `15` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Performers/7/songs/15/comments')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
[
  {
    "id": 9,
    "text": "Šią dainą girdėjau ir Merkinėje.",
    "authorName": "Rūta",
    "songId": 15,
    "createdAt": "2026-11-24T11:30:00Z",
    "links": {
      "self": {
        "href": "/api/comments/9",
        "method": "GET"
      },
      "song": {
        "href": "/api/songs/15",
        "method": "GET"
      }
    }
  }
]
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

## Dainos · užklausos ir atsakymai

<a id="op-listsongs"></a>

### Rasti dainas

**GET** `/api/Songs` · Vieša, JWT neprivalomas

Rodomos tik paskelbtos dainos, kurių pateikėjai taip pat paskelbti. Rezultatai rikiuojami pagal ID didėjimo tvarka.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `title` | Užklausoje | Ne | Pavadinimo fragmentas. | `giria` |
| `year` | Užklausoje | Ne | Dainos užrašymo metai. | `1984` |
| `performerId` | Užklausoje | Ne | Pateikėjo ID. | `7` |
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs?title=giria&year=1984&performerId=7&page=1&pageSize=10')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Grąžintas viešo katalogo puslapis. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 15,
      "title": "Oi giria, giria",
      "lyrics": "Oi giria, giria, žalioji giria",
      "recordingYear": 1984,
      "recordingPlace": "Varėna",
      "externalArchiveUrl": null,
      "audioUrl": null,
      "audioMediaId": "66e54c88-04bd-405e-aeb6-27c23ca63b01",
      "performerId": 7,
      "publicationStatus": "Published",
      "performerName": "Ona Beržienė",
      "links": {
        "self": {
          "href": "/api/songs/15",
          "method": "GET"
        },
        "performer": {
          "href": "/api/performers/7",
          "method": "GET"
        },
        "comments": {
          "href": "/api/performers/7/songs/15/comments",
          "method": "GET"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-minesongs"></a>

### Gauti savo dainų sąrašą

**GET** `/api/Songs/mine` · Prisijungęs naudotojas

Grąžinami prisijungusio naudotojo įrašai, įskaitant juodraščius ir laukiančius sprendimo.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs/mine?page=1&pageSize=10', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 15,
      "title": "Oi giria, giria",
      "lyrics": "Oi giria, giria, žalioji giria",
      "recordingYear": 1984,
      "recordingPlace": "Varėna",
      "externalArchiveUrl": null,
      "audioUrl": null,
      "audioMediaId": "66e54c88-04bd-405e-aeb6-27c23ca63b01",
      "performerId": 7,
      "publicationStatus": "Draft",
      "performerName": "Ona Beržienė",
      "links": {
        "self": {
          "href": "/api/songs/15",
          "method": "GET"
        },
        "performer": {
          "href": "/api/performers/7",
          "method": "GET"
        },
        "comments": {
          "href": "/api/performers/7/songs/15/comments",
          "method": "GET"
        },
        "update": {
          "href": "/api/songs/15",
          "method": "PUT"
        },
        "submit": {
          "href": "/api/songs/15/submit",
          "method": "POST"
        },
        "delete": {
          "href": "/api/songs/15",
          "method": "DELETE"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getsong"></a>

### Gauti dainą

**GET** `/api/Songs/{id}` · Vieša, JWT neprivalomas

Viešas įrašas prieinamas visiems. Neviešą įrašą mato savininkas, moderatorius ir administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Dainos ID. | `15` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs/15')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
{
  "id": 15,
  "title": "Oi giria, giria",
  "lyrics": "Oi giria, giria, žalioji giria",
  "recordingYear": 1984,
  "recordingPlace": "Varėna",
  "externalArchiveUrl": null,
  "audioUrl": null,
  "audioMediaId": "66e54c88-04bd-405e-aeb6-27c23ca63b01",
  "performerId": 7,
  "publicationStatus": "Published",
  "performerName": "Ona Beržienė",
  "links": {
    "self": {
      "href": "/api/songs/15",
      "method": "GET"
    },
    "performer": {
      "href": "/api/performers/7",
      "method": "GET"
    },
    "comments": {
      "href": "/api/performers/7/songs/15/comments",
      "method": "GET"
    }
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-createsong"></a>

### Sukurti dainos juodraštį

**POST** `/api/Songs` · Prisijungęs naudotojas

Sukuriamas Draft būsenos įrašas. Būtinas prieinamo pateikėjo ID. Garsui naudokite audioMediaId arba audioUrl.

application/json  ·  CreateSongDto  ·  Privalomi laukai – title, performerId.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Oi giria, giria',
      lyrics: 'Oi giria, giria, žalioji giria',
      recordingYear: 1984,
      recordingPlace: 'Varėna',
      externalArchiveUrl: null,
      audioUrl: null,
      audioMediaId: '66e54c88-04bd-405e-aeb6-27c23ca63b01',
      performerId: 7,
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `201 Created` | Įrašas sukurtas. Adresas pateikiamas Location antraštėje. |
| `400 Bad Request` | Netinkami duomenys, neegzistuojantis pateikėjas arba netinkamas garso failas. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `404 Not Found` | Pateikėjas neprieinamas. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**201 · antraštės**

```http
Location: http://localhost:8080/api/Songs/15
```

**201 · application/json**

```json
{
  "id": 15,
  "title": "Oi giria, giria",
  "lyrics": "Oi giria, giria, žalioji giria",
  "recordingYear": 1984,
  "recordingPlace": "Varėna",
  "externalArchiveUrl": null,
  "audioUrl": null,
  "audioMediaId": "66e54c88-04bd-405e-aeb6-27c23ca63b01",
  "performerId": 7,
  "publicationStatus": "Draft",
  "performerName": "Ona Beržienė",
  "links": {
    "self": {
      "href": "/api/songs/15",
      "method": "GET"
    },
    "performer": {
      "href": "/api/performers/7",
      "method": "GET"
    },
    "comments": {
      "href": "/api/performers/7/songs/15/comments",
      "method": "GET"
    },
    "update": {
      "href": "/api/songs/15",
      "method": "PUT"
    },
    "submit": {
      "href": "/api/songs/15/submit",
      "method": "POST"
    },
    "delete": {
      "href": "/api/songs/15",
      "method": "DELETE"
    }
  }
}
```

**400 · application/json**

```json
{
  "message": "Performer 7 does not exist."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Title": [
      "The Title field is required."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-updatesong"></a>

### Redaguoti dainą

**PUT** `/api/Songs/{id}` · Savininkas, Moderator arba Admin

Juodraštis keičiamas iš karto. Viešo įrašo pakeitimams sukuriama Update užklausa. Nenurodžius audioMediaId ir palikus audioUrl tuščią, senas failas išlieka. Jam pašalinti perduokite audioMediaId su null. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Dainos ID. | `15` |

application/json  ·  UpdateSongDto  ·  Privalomi laukai – title, performerId.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs/15', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Oi giria, giria',
      lyrics: 'Oi giria, giria, žalioji giria',
      recordingYear: 1985,
      recordingPlace: 'Varėna',
      externalArchiveUrl: null,
      audioUrl: null,
      audioMediaId: '66e54c88-04bd-405e-aeb6-27c23ca63b01',
      performerId: 7,
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else if (response.status === 204) {
    console.log(response.status, 'Juodraštis atnaujintas.')
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `202 Accepted` | Siūlomi pakeitimai perduoti moderuoti. Vieša versija dar nepasikeitė. |
| `204 No Content` | Juodraštis atnaujintas. Atsakymo kūno nėra. |
| `400 Bad Request` | Netinkami duomenys, neegzistuojantis pateikėjas arba netinkamas garso failas. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Įrašas laukia sprendimo, jau yra aktyvi užklausa arba netinkama būsena. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**202 · application/json**

```json
{
  "requestId": 43,
  "status": "Pending",
  "message": "Proposed changes are awaiting moderation."
}
```

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**400 · application/json**

```json
{
  "message": "Performer 7 does not exist."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Title": [
      "The Title field is required."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "A moderation request already exists."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-submitsong"></a>

### Pateikti dainą publikuoti

**POST** `/api/Songs/{id}/submit` · Savininkas, Moderator arba Admin

Juodraščio būsena pasikeičia į Pending. Sukuriama Publish užklausa. Pirmiausia reikia paskelbti pateikėją. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Dainos ID. | `15` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs/15/submit', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `202 Accepted` | Publikavimo užklausa įtraukta į eilę. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Netinkama būsena, susiję įrašai dar nevieši arba yra aktyvi užklausa. |

**202 · application/json**

```json
{
  "requestId": 42,
  "status": "Pending",
  "message": "Song submitted for publication."
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only drafts can be submitted."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-unpublishsong"></a>

### Atšaukti dainos publikavimą

**POST** `/api/Songs/{id}/unpublish` · Savininkas, Moderator arba Admin

Paskelbtas įrašas grąžinamas į Draft būseną. Daina negali būti įtraukta į viešą albumą. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Dainos ID. | `15` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs/15/unpublish', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Įrašas nebėra viešas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Įrašas nebėra viešas. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Įrašas neviešas arba yra neišspręstų priklausomybių. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only published songs can be unpublished."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-deletesong"></a>

### Pašalinti dainos juodraštį

**DELETE** `/api/Songs/{id}` · Savininkas, Moderator arba Admin

Šalinti galima tik Draft būsenos įrašą. Negali būti komentarų, ryšių su albumais ar moderavimo istorijos. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Dainos ID. | `15` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Songs/15', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Juodraštis pašalintas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Juodraštis pašalintas. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Netinkama būsena, susiję įrašai arba moderavimo istorija. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only unpublished drafts can be deleted."
}
```

[Grįžti į rodyklę](#rodykle)

---

## Albumai · užklausos ir atsakymai

<a id="op-listalbums"></a>

### Rasti albumus

**GET** `/api/Albums` · Vieša, JWT neprivalomas

Rodomi vieši albumai, kurių dainos ir jų pateikėjai paskelbti. Rezultatai rikiuojami pagal ID didėjimo tvarka.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `title` | Užklausoje | Ne | Pavadinimo fragmentas. | `Dzūkijos` |
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums?title=Dz%C5%ABkijos&page=1&pageSize=10')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Grąžintas viešo katalogo puslapis. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 3,
      "title": "Dzūkijos dainos",
      "description": "Varėnos krašto dainų rinktinė.",
      "publicationStatus": "Published",
      "songs": [
        {
          "id": 15,
          "title": "Oi giria, giria",
          "position": 1,
          "performerName": "Ona Beržienė",
          "recordingPlace": "Varėna",
          "links": {
            "song": {
              "href": "/api/songs/15",
              "method": "GET"
            }
          }
        }
      ],
      "links": {
        "self": {
          "href": "/api/albums/3",
          "method": "GET"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-minealbums"></a>

### Gauti savo albumų sąrašą

**GET** `/api/Albums/mine` · Prisijungęs naudotojas

Grąžinami prisijungusio naudotojo įrašai, įskaitant juodraščius ir laukiančius sprendimo.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/mine?page=1&pageSize=10', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 3,
      "title": "Dzūkijos dainos",
      "description": "Varėnos krašto dainų rinktinė.",
      "publicationStatus": "Draft",
      "songs": [
        {
          "id": 15,
          "title": "Oi giria, giria",
          "position": 1,
          "performerName": "Ona Beržienė",
          "recordingPlace": "Varėna",
          "links": {
            "song": {
              "href": "/api/songs/15",
              "method": "GET"
            }
          }
        }
      ],
      "links": {
        "self": {
          "href": "/api/albums/3",
          "method": "GET"
        },
        "update": {
          "href": "/api/albums/3",
          "method": "PUT"
        },
        "submit": {
          "href": "/api/albums/3/submit",
          "method": "POST"
        },
        "delete": {
          "href": "/api/albums/3",
          "method": "DELETE"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getalbum"></a>

### Gauti albumą

**GET** `/api/Albums/{id}` · Vieša, JWT neprivalomas

Viešas įrašas prieinamas visiems. Neviešą įrašą mato savininkas, moderatorius ir administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Albumo ID. | `3` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/3')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
{
  "id": 3,
  "title": "Dzūkijos dainos",
  "description": "Varėnos krašto dainų rinktinė.",
  "publicationStatus": "Published",
  "songs": [
    {
      "id": 15,
      "title": "Oi giria, giria",
      "position": 1,
      "performerName": "Ona Beržienė",
      "recordingPlace": "Varėna",
      "links": {
        "song": {
          "href": "/api/songs/15",
          "method": "GET"
        }
      }
    }
  ],
  "links": {
    "self": {
      "href": "/api/albums/3",
      "method": "GET"
    }
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-createalbum"></a>

### Sukurti albumo juodraštį

**POST** `/api/Albums` · Prisijungęs naudotojas

Sukuriamas Draft būsenos įrašas. Dainų ID negali kartotis. Sąrašo tvarka lemia dainų pozicijas, pradedant nuo 1.

application/json  ·  CreateAlbumDto  ·  Privalomas laukas – title.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Dzūkijos dainos',
      description: 'Varėnos krašto dainų rinktinė.',
      songIds: [15],
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `201 Created` | Įrašas sukurtas. Adresas pateikiamas Location antraštėje. |
| `400 Bad Request` | Netinkami albumo duomenys arba dainų sąrašas. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**201 · antraštės**

```http
Location: http://localhost:8080/api/Albums/3
```

**201 · application/json**

```json
{
  "id": 3,
  "title": "Dzūkijos dainos",
  "description": "Varėnos krašto dainų rinktinė.",
  "publicationStatus": "Draft",
  "songs": [
    {
      "id": 15,
      "title": "Oi giria, giria",
      "position": 1,
      "performerName": "Ona Beržienė",
      "recordingPlace": "Varėna",
      "links": {
        "song": {
          "href": "/api/songs/15",
          "method": "GET"
        }
      }
    }
  ],
  "links": {
    "self": {
      "href": "/api/albums/3",
      "method": "GET"
    },
    "update": {
      "href": "/api/albums/3",
      "method": "PUT"
    },
    "submit": {
      "href": "/api/albums/3/submit",
      "method": "POST"
    },
    "delete": {
      "href": "/api/albums/3",
      "method": "DELETE"
    }
  }
}
```

**400 · application/json**

```json
{
  "message": "Album contains duplicate song IDs."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Title": [
      "The Title field is required."
    ]
  }
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-updatealbum"></a>

### Redaguoti albumą

**PUT** `/api/Albums/{id}` · Savininkas, Moderator arba Admin

Juodraštis keičiamas iš karto. Viešo įrašo pakeitimams sukuriama Update užklausa. Perduokite visą songIds sąrašą. Praleidus šį lauką sąrašas ištuštėja. Viešam albumui tinka tik viešos dainos. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Albumo ID. | `3` |

application/json  ·  UpdateAlbumDto  ·  Privalomas laukas – title.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/3', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Dzūkijos dainos I',
      description: 'Varėnos krašto dainų rinktinė.',
      songIds: [15],
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else if (response.status === 204) {
    console.log(response.status, 'Juodraštis atnaujintas.')
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `202 Accepted` | Siūlomi pakeitimai perduoti moderuoti. Vieša versija dar nepasikeitė. |
| `204 No Content` | Juodraštis atnaujintas. Atsakymo kūno nėra. |
| `400 Bad Request` | Netinkami albumo duomenys arba dainų sąrašas. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Įrašas laukia sprendimo, jau yra aktyvi užklausa arba netinkama būsena. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**202 · application/json**

```json
{
  "requestId": 45,
  "status": "Pending",
  "message": "Album changes are awaiting moderation."
}
```

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**400 · application/json**

```json
{
  "message": "Album contains duplicate song IDs."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Title": [
      "The Title field is required."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "A moderation request already exists."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-submitalbum"></a>

### Pateikti albumą publikuoti

**POST** `/api/Albums/{id}/submit` · Savininkas, Moderator arba Admin

Juodraščio būsena pasikeičia į Pending. Sukuriama Publish užklausa. Visos albumo dainos ir jų pateikėjai turi būti paskelbti. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Albumo ID. | `3` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/3/submit', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `202 Accepted` | Publikavimo užklausa įtraukta į eilę. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Netinkama būsena, susiję įrašai dar nevieši arba yra aktyvi užklausa. |

**202 · application/json**

```json
{
  "requestId": 44,
  "status": "Pending",
  "message": "Album submitted for publication."
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only drafts can be submitted."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-unpublishalbum"></a>

### Atšaukti albumo publikavimą

**POST** `/api/Albums/{id}/unpublish` · Savininkas, Moderator arba Admin

Paskelbtas įrašas grąžinamas į Draft būseną. Prieš tai reikia išspręsti laukiančias užklausas. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Albumo ID. | `3` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/3/unpublish', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Įrašas nebėra viešas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Įrašas nebėra viešas. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Įrašas neviešas arba yra neišspręstų priklausomybių. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only published albums can be unpublished."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-deletealbum"></a>

### Pašalinti albumo juodraštį

**DELETE** `/api/Albums/{id}` · Savininkas, Moderator arba Admin

Šalinti galima tik Draft būsenos įrašą. Negalima šalinti albumo su moderavimo istorija. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Albumo ID. | `3` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/3', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Juodraštis pašalintas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Juodraštis pašalintas. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Netinkama būsena, susiję įrašai arba moderavimo istorija. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only unpublished drafts can be deleted."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-addalbumsong"></a>

### Pridėti dainą prie albumo

**PUT** `/api/Albums/{id}/songs/{songId}` · Savininkas, Moderator arba Admin

Daina pridedama juodraščio gale. Pakartojus užklausą dainos pozicija išlieka. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Albumo ID. | `3` |
| `songId` | Kelyje | Taip | Dainos ID. | `15` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/3/songs/15', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Grąžinta aktuali albumo sudėtis. |
| `400 Bad Request` | Netinkamas dainos ID arba daina neprieinama. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Tiesiogiai keisti galima tik juodraštį. |

**200 · application/json**

```json
{
  "id": 3,
  "title": "Dzūkijos dainos",
  "description": "Varėnos krašto dainų rinktinė.",
  "publicationStatus": "Draft",
  "songs": [
    {
      "id": 15,
      "title": "Oi giria, giria",
      "position": 1,
      "performerName": "Ona Beržienė",
      "recordingPlace": "Varėna",
      "links": {
        "song": {
          "href": "/api/songs/15",
          "method": "GET"
        }
      }
    }
  ],
  "links": {
    "self": {
      "href": "/api/albums/3",
      "method": "GET"
    },
    "update": {
      "href": "/api/albums/3",
      "method": "PUT"
    },
    "submit": {
      "href": "/api/albums/3/submit",
      "method": "POST"
    },
    "delete": {
      "href": "/api/albums/3",
      "method": "DELETE"
    }
  }
}
```

**400 · application/json**

```json
{
  "message": "Some referenced songs do not exist."
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only draft albums can be edited directly."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-removealbumsong"></a>

### Išimti dainą iš albumo

**DELETE** `/api/Albums/{id}/songs/{songId}` · Savininkas, Moderator arba Admin

Iš juodraščio pašalinamas ryšys su daina. Likusios pozicijos perskaičiuojamos. Pati daina nepašalinama. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Albumo ID. | `3` |
| `songId` | Kelyje | Taip | Dainos ID. | `15` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Albums/3/songs/15', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Grąžinta aktuali albumo sudėtis. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Tiesiogiai keisti galima tik juodraštį. |

**200 · application/json**

```json
{
  "id": 3,
  "title": "Dzūkijos dainos",
  "description": "Varėnos krašto dainų rinktinė.",
  "publicationStatus": "Draft",
  "songs": [],
  "links": {
    "self": {
      "href": "/api/albums/3",
      "method": "GET"
    },
    "update": {
      "href": "/api/albums/3",
      "method": "PUT"
    },
    "submit": {
      "href": "/api/albums/3/submit",
      "method": "POST"
    },
    "delete": {
      "href": "/api/albums/3",
      "method": "DELETE"
    }
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Only draft albums can be edited directly."
}
```

[Grįžti į rodyklę](#rodykle)

---

## Komentarai · užklausos ir atsakymai

<a id="op-listcomments"></a>

### Rasti komentarus

**GET** `/api/Comments` · Vieša, JWT neprivalomas

Atrenkami prieinamų dainų komentarai nuo naujausio. Galima derinti teksto, autoriaus ir dainos filtrus.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `text` | Užklausoje | Ne | Komentaro teksto fragmentas. | `Merkin` |
| `authorName` | Užklausoje | Ne | Autoriaus vardo fragmentas. | `Rūt` |
| `songId` | Užklausoje | Ne | Dainos ID. | `15` |
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Comments?text=Merkin&authorName=R%C5%ABt&songId=15&page=1&pageSize=10')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai arba dainos ID. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 9,
      "text": "Šią dainą girdėjau ir Merkinėje.",
      "authorName": "Rūta",
      "songId": 15,
      "createdAt": "2026-11-24T11:30:00Z",
      "links": {
        "self": {
          "href": "/api/comments/9",
          "method": "GET"
        },
        "song": {
          "href": "/api/songs/15",
          "method": "GET"
        }
      }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "SongId must be positive."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getcomment"></a>

### Gauti komentarą

**GET** `/api/Comments/{id}` · Vieša, JWT neprivalomas

Komentaras matomas, jei galima skaityti susijusią dainą.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Komentaro ID. | `9` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Comments/9')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
{
  "id": 9,
  "text": "Šią dainą girdėjau ir Merkinėje.",
  "authorName": "Rūta",
  "songId": 15,
  "createdAt": "2026-11-24T11:30:00Z",
  "links": {
    "self": {
      "href": "/api/comments/9",
      "method": "GET"
    },
    "song": {
      "href": "/api/songs/15",
      "method": "GET"
    }
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-createcomment"></a>

### Parašyti komentarą

**POST** `/api/Comments` · Prisijungęs naudotojas

Komentuojama prieinama daina. Teksto ilgis iki 2000 simbolių, autoriaus vardas neprivalomas.

application/json  ·  CreateCommentDto  ·  Privalomi laukai – text, songId.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Comments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: 'Šią dainą girdėjau ir Merkinėje.',
      authorName: 'Rūta',
      songId: 15,
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `201 Created` | Įrašas sukurtas. Adresas pateikiamas Location antraštėje. |
| `400 Bad Request` | Pateikti duomenys neatitinka schemos. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `404 Not Found` | Daina nerasta arba neprieinama. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**201 · antraštės**

```http
Location: http://localhost:8080/api/Comments/9
```

**201 · application/json**

```json
{
  "id": 9,
  "text": "Šią dainą girdėjau ir Merkinėje.",
  "authorName": "Rūta",
  "songId": 15,
  "createdAt": "2026-11-24T11:30:00Z",
  "links": {
    "self": {
      "href": "/api/comments/9",
      "method": "GET"
    },
    "song": {
      "href": "/api/songs/15",
      "method": "GET"
    },
    "update": {
      "href": "/api/comments/9",
      "method": "PUT"
    },
    "delete": {
      "href": "/api/comments/9",
      "method": "DELETE"
    }
  }
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Text": [
      "The Text field is required."
    ]
  }
}
```

**404 · application/json**

```json
{
  "message": "Song not found or not accessible."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-updatecomment"></a>

### Redaguoti komentarą

**PUT** `/api/Comments/{id}` · Savininkas, Moderator arba Admin

Nurodykite tą patį songId. Komentaro negalima perkelti kitai dainai. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Komentaro ID. | `9` |

application/json  ·  UpdateCommentDto  ·  Privalomi laukai – text, songId.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Comments/9', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: 'Šį variantą girdėjau Merkinėje.',
      authorName: 'Rūta',
      songId: 15,
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Komentaras atnaujintas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Komentaras atnaujintas. Atsakymo kūno nėra. |
| `400 Bad Request` | Netinkamas tekstas arba pakeistas dainos ID. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**400 · application/json**

```json
{
  "message": "A comment cannot be moved to another song."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Text": [
      "The Text field is required."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-deletecomment"></a>

### Pašalinti komentarą

**DELETE** `/api/Comments/{id}` · Savininkas, Moderator arba Admin

Pašalinamas pasirinktas komentaras. Veiksmą gali atlikti savininkas, moderatorius arba administratorius.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Komentaro ID. | `9` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/Comments/9', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Komentaras pašalintas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Komentaras pašalintas. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

## Pateikėjų nuotraukos · užklausos ir atsakymai

<a id="op-uploadphoto"></a>

### Įkelti pateikėjo nuotrauką

**POST** `/api/performer-photos` · Prisijungęs naudotojas

Laukas file. JPEG arba PNG, nuo 8 baitų iki 3 MiB. Gautą id perduokite kaip photoMediaId pateikėjo duomenyse.

multipart/form-data  ·  file (privalomas)

#### Užklausos pavyzdys

```javascript
{
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/jpeg,image/png'

  input.addEventListener('change', async () => {
    const file = input.files[0]
    if (!file) return

    input.remove()
    const body = new FormData()
    body.append('file', file)

    const response = await fetch('/api/performer-photos', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.token}`,
      },
      body,
    })

    if (!response.ok) {
      console.error(response.status, await response.text())
    } else {
      console.log(response.status, await response.json())
    }
  })

  document.body.prepend(input)
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `201 Created` | Įrašas sukurtas. Adresas pateikiamas Location antraštėje. |
| `400 Bad Request` | Nėra failo, netinkamas dydis arba turinys. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `413 Content Too Large` | Viršytas visos užklausos dydžio limitas. |
| `415 Unsupported Media Type` | Būtina multipart/form-data užklausa. |

**201 · antraštės**

```http
Location: http://localhost:8080/api/performer-photos/f247492b-1a6a-4f3d-bc55-989bb85de8fa
```

**201 · application/json**

```json
{
  "id": "f247492b-1a6a-4f3d-bc55-989bb85de8fa"
}
```

**400 · application/json**

```json
{
  "message": "Galima įkelti tik JPEG arba PNG nuotrauką."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "file": [
      "The file field is required."
    ]
  }
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getphoto"></a>

### Atsisiųsti pateikėjo nuotrauką

**GET** `/api/performer-photos/{id}` · Vieša, JWT neprivalomas

Viešai prieinami failai, susieti su paskelbtais įrašais. Privačius failus gali pasiekti įkėlėjas, susijusio įrašo savininkas ir moderavimo teises turintys naudotojai.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Nuotraukos ID. | `f247492b-1a6a-4f3d-bc55-989bb85de8fa` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/performer-photos/f247492b-1a6a-4f3d-bc55-989bb85de8fa')

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    const file = await response.blob()
    console.log(response.status, file.type, file.size)
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Grąžinami failo baitai. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · dvejetainis kūnas**

`image/jpeg` arba `image/png`

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

## Dainų garso įrašai · užklausos ir atsakymai

<a id="op-uploadaudio"></a>

### Įkelti dainos garso įrašą

**POST** `/api/song-audio` · Prisijungęs naudotojas

Laukas file. MP3, nuo 10 baitų iki 25 MiB. Gautą id perduokite kaip audioMediaId dainos duomenyse.

multipart/form-data  ·  file (privalomas)

#### Užklausos pavyzdys

```javascript
{
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'audio/mpeg'

  input.addEventListener('change', async () => {
    const file = input.files[0]
    if (!file) return

    input.remove()
    const body = new FormData()
    body.append('file', file)

    const response = await fetch('/api/song-audio', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.token}`,
      },
      body,
    })

    if (!response.ok) {
      console.error(response.status, await response.text())
    } else {
      console.log(response.status, await response.json())
    }
  })

  document.body.prepend(input)
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `201 Created` | Įrašas sukurtas. Adresas pateikiamas Location antraštėje. |
| `400 Bad Request` | Nėra failo, netinkamas dydis arba turinys. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `413 Content Too Large` | Viršytas visos užklausos dydžio limitas. |
| `415 Unsupported Media Type` | Būtina multipart/form-data užklausa. |

**201 · antraštės**

```http
Location: http://localhost:8080/api/song-audio/66e54c88-04bd-405e-aeb6-27c23ca63b01
```

**201 · application/json**

```json
{
  "id": "66e54c88-04bd-405e-aeb6-27c23ca63b01"
}
```

**400 · application/json**

```json
{
  "message": "Faile neatpažintas MP3 garso įrašas."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "file": [
      "The file field is required."
    ]
  }
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getaudio"></a>

### Atsisiųsti dainos garso įrašą

**GET** `/api/song-audio/{id}` · Vieša, JWT neprivalomas

Viešai prieinami failai, susieti su paskelbtais įrašais. Privačius failus gali pasiekti įkėlėjas, susijusio įrašo savininkas ir moderavimo teises turintys naudotojai. Be Range antraštės siunčiamas visas failas.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Garso failo ID. | `66e54c88-04bd-405e-aeb6-27c23ca63b01` |
| `Range` | Antraštėje | Ne | Prašomas baitų intervalas. | `bytes=0-1023` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/song-audio/66e54c88-04bd-405e-aeb6-27c23ca63b01', {
    headers: {
      'Range': 'bytes=0-1023',
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    const file = await response.blob()
    console.log(response.status, file.type, file.size)
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Grąžinami failo baitai. |
| `206 Partial Content` | Grąžinta prašoma MP3 dalis. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `416 Range Not Satisfiable` | Nurodytas baitų intervalas už failo ribų. |

**200 · dvejetainis kūnas**

`audio/mpeg`

**206 · antraštės**

```http
Content-Range: bytes 0-1023/5242880
```

**206 · dvejetainis kūnas**

`audio/mpeg`

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

## Moderavimas · užklausos ir atsakymai

<a id="op-listrequests"></a>

### Rasti moderavimo užklausas

**GET** `/api/moderation/requests` · Moderator arba Admin

Nenurodžius status grąžinamos visų būsenų užklausos nuo naujausios. Laukas review pateikiamas tik individualioje užklausoje. Reikalinga Moderator arba Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `status` | Užklausoje | Ne | Užklausos būsena. Galimos reikšmės – Pending, Approved, Rejected. | `Pending` |
| `entityType` | Užklausoje | Ne | Vertinamo įrašo tipas. Galimos reikšmės – Performer, Song, Album. | `Song` |
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/moderation/requests?status=Pending&entityType=Song&page=1&pageSize=10', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `400 Bad Request` | Netinkami puslapiavimo parametrai. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 42,
      "entityType": "Song",
      "entityId": 15,
      "entityName": "Oi giria, giria",
      "requestType": "Publish",
      "status": "Pending",
      "proposedData": null,
      "submittedByUserId": 7,
      "submittedAt": "2026-11-25T10:03:00Z",
      "reviewedByUserId": null,
      "reviewedAt": null,
      "rejectionReason": null
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid pagination parameters."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getrequest"></a>

### Peržiūrėti moderavimo užklausą

**GET** `/api/moderation/requests/{id}` · Moderator arba Admin

Publish atveju review.original turi vertinamo įrašo laukus. Update atveju review.proposed turi siūlomą versiją. Istorinei užklausai pirminė versija gali būti nežinoma. Reikalinga Moderator arba Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Moderavimo užklausos ID. | `42` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/moderation/requests/42', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · Pirmasis publikavimas**

```json
{
  "id": 42,
  "entityType": "Song",
  "entityId": 15,
  "entityName": "Oi giria, giria",
  "requestType": "Publish",
  "status": "Pending",
  "proposedData": null,
  "submittedByUserId": 7,
  "submittedAt": "2026-11-25T10:03:00Z",
  "reviewedByUserId": null,
  "reviewedAt": null,
  "rejectionReason": null,
  "review": {
    "original": [
      {
        "key": "title",
        "values": [
          "Oi giria, giria"
        ]
      },
      {
        "key": "performerId",
        "values": [
          "Ona Beržienė (#7)"
        ]
      },
      {
        "key": "recordingPlace",
        "values": [
          "Varėna"
        ]
      },
      {
        "key": "recordingYear",
        "values": [
          "1984"
        ]
      },
      {
        "key": "lyrics",
        "values": [
          "Oi giria, giria, žalioji giria"
        ]
      },
      {
        "key": "externalArchiveUrl",
        "values": []
      },
      {
        "key": "audioUrl",
        "values": []
      },
      {
        "key": "audioMediaId",
        "values": [
          "66e54c88-04bd-405e-aeb6-27c23ca63b01"
        ]
      }
    ],
    "proposed": null,
    "historicalFallback": false
  }
}
```

**200 · Siūloma pakeisti užrašymo metus**

```json
{
  "id": 43,
  "entityType": "Song",
  "entityId": 15,
  "entityName": "Oi giria, giria",
  "requestType": "Update",
  "status": "Pending",
  "proposedData": {
    "title": "Oi giria, giria",
    "lyrics": "Oi giria, giria, žalioji giria",
    "recordingYear": 1985,
    "recordingPlace": "Varėna",
    "externalArchiveUrl": null,
    "audioUrl": null,
    "audioMediaId": "66e54c88-04bd-405e-aeb6-27c23ca63b01",
    "performerId": 7
  },
  "submittedByUserId": 7,
  "submittedAt": "2026-11-25T10:03:00Z",
  "reviewedByUserId": null,
  "reviewedAt": null,
  "rejectionReason": null,
  "review": {
    "original": [
      {
        "key": "title",
        "values": [
          "Oi giria, giria"
        ]
      },
      {
        "key": "performerId",
        "values": [
          "Ona Beržienė (#7)"
        ]
      },
      {
        "key": "recordingPlace",
        "values": [
          "Varėna"
        ]
      },
      {
        "key": "recordingYear",
        "values": [
          "1984"
        ]
      },
      {
        "key": "lyrics",
        "values": [
          "Oi giria, giria, žalioji giria"
        ]
      },
      {
        "key": "externalArchiveUrl",
        "values": []
      },
      {
        "key": "audioUrl",
        "values": []
      },
      {
        "key": "audioMediaId",
        "values": [
          "66e54c88-04bd-405e-aeb6-27c23ca63b01"
        ]
      }
    ],
    "proposed": [
      {
        "key": "title",
        "values": [
          "Oi giria, giria"
        ]
      },
      {
        "key": "performerId",
        "values": [
          "Ona Beržienė (#7)"
        ]
      },
      {
        "key": "recordingPlace",
        "values": [
          "Varėna"
        ]
      },
      {
        "key": "recordingYear",
        "values": [
          "1985"
        ]
      },
      {
        "key": "lyrics",
        "values": [
          "Oi giria, giria, žalioji giria"
        ]
      },
      {
        "key": "externalArchiveUrl",
        "values": []
      },
      {
        "key": "audioUrl",
        "values": []
      },
      {
        "key": "audioMediaId",
        "values": [
          "66e54c88-04bd-405e-aeb6-27c23ca63b01"
        ]
      }
    ],
    "historicalFallback": false
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-approverequest"></a>

### Patvirtinti užklausą

**POST** `/api/moderation/requests/{id}/approve` · Moderator arba Admin

Publish paskelbia įrašą, Update pritaiko siūlomus pakeitimus. Išsaugomas sprendimo laikas ir vertintos versijos. Reikalinga Moderator arba Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Moderavimo užklausos ID. | `42` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/moderation/requests/42/approve', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Užklausos būsena pakeista į Approved.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Užklausos būsena pakeista į Approved. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Užklausa jau išnagrinėta arba pakeitimo negalima pritaikyti. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Song performer is not published."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-rejectrequest"></a>

### Atmesti užklausą

**POST** `/api/moderation/requests/{id}/reject` · Moderator arba Admin

Priežastį turi sudaryti 5–1000 simbolių. Atmetus Publish grąžinama Draft būsena. Atmetus Update viešas įrašas nesikeičia. Reikalinga Moderator arba Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Moderavimo užklausos ID. | `42` |

application/json  ·  RejectModerationDto  ·  Privalomas laukas – reason.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/moderation/requests/42/reject', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reason: 'Prašome patikslinti dainos užrašymo metus.',
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Išsaugota būsena Rejected, priežastis ir sprendimo laikas.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Išsaugota būsena Rejected, priežastis ir sprendimo laikas. Atsakymo kūno nėra. |
| `400 Bad Request` | Netinkama priežastis arba nepalaikoma užklausos rūšis. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Užklausa jau išnagrinėta. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**400 · application/json**

```json
{
  "message": "Unsupported request type."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Reason": [
      "The Reason field is required."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Request has already been reviewed."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

## Naudotojų administravimas · užklausos ir atsakymai

<a id="op-listusers"></a>

### Rasti naudotojus

**GET** `/api/admin/users` · Admin

Galima filtruoti pagal el. paštą, rolę ir blokavimo būseną. Grąžinamas aktyvių sesijų skaičius. Reikalinga Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `email` | Užklausoje | Ne | El. pašto fragmentas. | `ona` |
| `role` | Užklausoje | Ne | Tiksli naudotojo rolė. Galimos reikšmės – User, Moderator, Admin. | `User` |
| `isBlocked` | Užklausoje | Ne | Ar paskyra užblokuota. | `false` |
| `page` | Užklausoje | Ne | Puslapio numeris nuo 1. | `1` |
| `pageSize` | Užklausoje | Ne | Įrašų skaičius puslapyje nuo 1 iki 100. | `10` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/admin/users?email=ona&role=User&isBlocked=false&page=1&pageSize=10', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `400 Bad Request` | Klaidinga rolė arba puslapiavimo parametrai. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |

**200 · application/json**

```json
{
  "items": [
    {
      "id": 7,
      "email": "ona@example.org",
      "role": "User",
      "isBlocked": false,
      "activeSessions": 1
    }
  ],
  "page": 1,
  "pageSize": 10,
  "totalItems": 1,
  "totalPages": 1
}
```

**400 · application/json**

```json
{
  "message": "Invalid role."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "page": [
      "The value 'abc' is not valid for page."
    ]
  }
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-getuser"></a>

### Gauti naudotojo duomenis

**GET** `/api/admin/users/{id}` · Admin

Grąžinama rolė, blokavimo būsena ir aktyvių sesijų skaičius. Reikalinga Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Naudotojo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/admin/users/7', {
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, await response.json())
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `200 OK` | Užklausa įvykdyta. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**200 · application/json**

```json
{
  "id": 7,
  "email": "ona@example.org",
  "role": "User",
  "isBlocked": false,
  "activeSessions": 1
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-changerole"></a>

### Pakeisti naudotojo rolę

**PUT** `/api/admin/users/{id}/role` · Admin

Galimos rolės – User, Moderator ir Admin. Pakeitus rolę atšaukiamos senos sesijos. Savo paskyrai šis veiksmas draudžiamas. Reikalinga Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Naudotojo ID. | `7` |

application/json  ·  ChangeUserRoleDto  ·  Privalomas laukas – role.

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/admin/users/7/role', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      role: 'Moderator',
    }),
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Rolė nustatyta.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Rolė nustatyta. Atsakymo kūno nėra. |
| `400 Bad Request` | Neleistina rolė. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių arba bandote keisti savo paskyrą. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Konfliktas keičiant paskyrą arba neliktų aktyvaus administratoriaus. |
| `415 Unsupported Media Type` | Netinkamas užklausos turinio tipas. Siųskite JSON. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**400 · application/json**

```json
{
  "message": "Invalid role."
}
```

**400 · application/problem+json**

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Role": [
      "The Role field is required."
    ]
  }
}
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Concurrent user update. Please retry."
}
```

**415 · application/problem+json**

```json
{
  "title": "Unsupported Media Type",
  "status": 415
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-blockuser"></a>

### Užblokuoti naudotoją

**POST** `/api/admin/users/{id}/block` · Admin

Paskyra blokuojama, o jos sesijos atšaukiamos. Savo paskyrai šis veiksmas draudžiamas. Reikalinga Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Naudotojo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/admin/users/7/block', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Paskyra užblokuota.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Paskyra užblokuota. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių arba bandote keisti savo paskyrą. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Konfliktas keičiant paskyrą arba neliktų aktyvaus administratoriaus. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Concurrent user update. Please retry."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-unblockuser"></a>

### Atblokuoti naudotoją

**POST** `/api/admin/users/{id}/unblock` · Admin

Ankstesnės sesijos neatkuriamos. Naudotojas turi prisijungti iš naujo. Savo paskyrai šis veiksmas draudžiamas. Reikalinga Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Naudotojo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/admin/users/7/unblock', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Paskyra atblokuota.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Paskyra atblokuota. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių arba bandote keisti savo paskyrą. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |
| `409 Conflict` | Vienu metu keičiama ta pati paskyra. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

**409 · application/json**

```json
{
  "message": "Concurrent user update. Please retry."
}
```

[Grįžti į rodyklę](#rodykle)

---

<a id="op-revokesessions"></a>

### Atšaukti visas naudotojo sesijas

**POST** `/api/admin/users/{id}/revoke-sessions` · Admin

Galima atšaukti ir savo sesijas. Paskyra išlieka aktyvi, jei nebuvo užblokuota. Reikalinga Admin rolė.

| Parametras | Vieta | Privalomas | Paskirtis | Pavyzdys |
|---|---|---|---|---|
| `id` | Kelyje | Taip | Naudotojo ID. | `7` |

#### Užklausos pavyzdys

```javascript
{
  const response = await fetch('/api/admin/users/7/revoke-sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
    },
  })

  if (!response.ok) {
    console.error(response.status, await response.text())
  } else {
    console.log(response.status, 'Sesijos atšauktos.')
  }
}
```

#### Galimi rezultatai

| HTTP būsena | Reikšmė |
|---|---|
| `204 No Content` | Sesijos atšauktos. Atsakymo kūno nėra. |
| `401 Unauthorized` | Trūksta galiojančio JWT arba sesija nebeaktyvi. |
| `403 Forbidden` | Nepakanka teisių šiam veiksmui. |
| `404 Not Found` | Įrašo nėra arba jis nepasiekiamas. |

**204 · tuščias atsakymas**

```http
HTTP/1.1 204 No Content
```

**404 · application/problem+json**

```json
{
  "title": "Not Found",
  "status": 404
}
```

[Grįžti į rodyklę](#rodykle)

---

