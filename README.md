# @nmi-agro/rvo-connector

![GitHub License](https://img.shields.io/github/license/SvenVw/rvo-connector) [![npm version](https://badge.fury.io/js/@nmi-agro%2Frvo-connector.svg)](https://badge.fury.io/js/@nmi-agro%2Frvo-connector) [![CI](https://github.com/SvenVw/rvo-connector/actions/workflows/ci.yml/badge.svg)](https://github.com/SvenVw/rvo-connector/actions/workflows/ci.yml) ![GitHub top language](https://img.shields.io/github/languages/top/SvenVw/rvo-connector) [![Ask DeepWiki](https://img.shields.io/badge/Ask-DeepWiki-1f6feb)](https://deepwiki.com/SvenVw/rvo-connector)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=SvenVw_rvo-connector&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=SvenVw_rvo-connector) [![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=SvenVw_rvo-connector&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=SvenVw_rvo-connector) [![Coverage](https://sonarcloud.io/api/project_badges/measure?project=SvenVw_rvo-connector&metric=coverage)](https://sonarcloud.io/summary/new_code?id=SvenVw_rvo-connector) [![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=SvenVw_rvo-connector&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=SvenVw_rvo-connector) [![Reliability Rating](https://sonarcloud.io/api/project_badges/measure?project=SvenVw_rvo-connector&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=SvenVw_rvo-connector)

A TypeScript client library for connecting to RVO (Rijksdienst voor Ondernemend Nederland) webservices to exchange agricultural data. This package simplifies the process of making API calls for services like `OpvragenBedrijfspercelen` using either ABA (username/password) or TVS (OAuth2/eHerkenning) authentication.

## Disclaimer

This package is **not officially supported by RVO**. It is developed and maintained by the [**Nutriënten Management Instituut (NMI)**](https://www.nmi-agro.nl) to facilitate easier integration with RVO webservices for the agricultural sector.

## Prerequisites

Before using this package, ensure you have completed the following steps with RVO:

1. **Account & Connection**: Contact RVO to register your organization and request access to the webservices (e.g., EDI-Crop).
2. **PKIoverheid Certificate**: You must possess a valid PKIoverheid (PKIO) certificate for authentication, especially when using the TVS (eHerkenning) flow or signing requests.
3. **Official Documentation**: For detailed specifications, business rules, and connection procedures, refer to the official RVO documentation:
   - [RVO Webservices Documentation](https://www.rvo.nl/onderwerpen/webservices)
4. **IP Whitelisting**: Connections to RVO webservices are typically restricted to whitelisted IP addresses. Ensure your public IP address (or the IP address of your server/hosting environment) is registered and whitelisted with RVO. This means that testing and production environments must use whitelisted IPs to establish a connection.

## Features

- **Authentication Support**:
  - **ABA**: Direct username/password authentication.
  - **TVS (OAuth2)**: Full support for eHerkenning flows, including generating authorization URLs and exchanging codes for tokens.
- **Service Support**:
  - `OpvragenBedrijfspercelen`: Retrieve registered `Bedrijfspercelen`.
  - `OpvragenRegelingspercelenMest`: Retrieve `Regelingspercelen Mest`.
  - `OpvragenRegelingspercelenGLB`: Retrieve `Regelingspercelen nGLB` (BISS/ECO).
  - `raadplegenDieren`: Retrieve registered animal list (BMS/I&R DierenWS).
  - `raadplegenDierDetails`: Retrieve extensive details for an individual animal (BMS/I&R DierenWS).
  - `raadplegenHaarkleuren`, `raadplegenLanden`, `raadplegenDiersoorten`, `raadplegenDomeinen`: Retrieve the I&R code lists (BMS/I&R ReferentieWS).
  - `rdplnHoudersWaarvoorGemachtigd`: Retrieve the houders (farmers) that authorised you, e.g. to find the relatienummer of the houder of a UBN (BMS/I&R MachtigingenWS).
  - `rdplgnMEUBNWaarvoorGemachtigd`: Retrieve the meldingeenheden (UBNs) you are authorised for, e.g. to find the UBNs of a KvK number with their houder and diersoorten (BMS/I&R MachtigingenWS).
- **Environment Handling**: Built-in support for `acceptance` and `production` environments with automatic endpoint selection.
- **Type Safety**: Written in TypeScript with full type definitions.
- **SOAP Integration**: Automates XML request building and response parsing for RVO's SOAP services.
- **GeoJSON Output**: Optionally convert responses to standardized GeoJSON format (WGS84) for easy mapping and spatial analysis.

## Authentication Methods: ABA vs. TVS

This library supports two authentication methods for connecting to RVO webservices: `ABA` and `TVS`. Each method serves a different primary use case, and understanding these differences is key to choosing the right one for your application.

### ABA

- **What it is**: A legacy authentication method using a simple **username and password**.
- **Primary Use Case**: ABA is best suited for **automated, non-interactive (server-to-server)** data exchange. This is ideal for background processes where your application needs to retrieve data on behalf of a farmer who has pre-authorized your service.
- **Authorization**: To use ABA, the farmer must first grant your organization a specific authorization (_machtiging_) for the required services directly within the **Mijn RVO portal**. Without this manual, one-time setup by the farmer, your application cannot access their data.

### TVS

- **What it is**: The modern, secure authentication standard based on **eHerkenning** and the **OAuth2.0** protocol, secured with PKIoverheid certificates.
- **Primary Use Case**: TVS is more suitable for **interactive applications** where the farmer is present and logs in to initiate a data exchange.
- **Authorization**: The key advantage of TVS is that it simplifies authorization. By logging in with their eHerkenning credentials, the farmer provides **on-the-spot consent** for your application to access their data for that session. This removes the need for them to pre-arrange a _machtiging_ in a separate portal, making the user experience smoother.

### Farmer vs. advisor: when to pass `farmId`

The `farmId` option is sent to RVO as `ThirdPartyFarmID`. It is **only** meant for requesting data of a _different_ farm than the company the authenticated account (eHerkenning / ABA) belongs to.

| Scenario    | Who logs in                                               | Whose data is requested                                     | `farmId`                                      |
| ----------- | --------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------- |
| **Farmer**  | The farmer, with eHerkenning linked to their own KvK      | Their own farm                                              | **Omit**. RVO derives the farm from the login |
| **Advisor** | The advisor, with eHerkenning linked to the advisor's KvK | A client's farm, for which the advisor holds a _machtiging_ | **Provide** the KvK of the client's farm      |

If a farmer passes their own KvK as `farmId`, RVO rejects the request with `EDI009 – Toegang geweigerd`. See [Troubleshooting](#troubleshooting).

## Installation

```bash
npm install @nmi-agro/rvo-connector
# or
pnpm add @nmi-agro/rvo-connector
# or
yarn add @nmi-agro/rvo-connector
```

## Usage

### 1. Initialization

First, instantiate the `RvoClient`. You must provide the `environment`. The `clientName` will be used for both the Issuer and Sender in SOAP requests. If using `TVS` mode (default), provide the `clientId` within the `tvs` configuration.

```typescript
import { RvoClient } from "@nmi-agro/rvo-connector"

const client = new RvoClient({
  // 'acceptance' (default) or 'production'
  environment: "acceptance",

  // Name of your organization (used in SOAP Issuer/Sender)
  clientName: "YOUR_CLIENT_NAME",

  // Configure Authentication Modes
  authMode: "TVS", // 'TVS' (default) or 'ABA'

  // TVS Configuration (if using TVS)
  tvs: {
    clientId: "YOUR_CLIENT_ID", // e.g. OIN or KVK
    redirectUri: "https://your-app.com/callback",
    pkioPrivateKey: "YOUR_PKIO_PRIVATE_KEY_CONTENT",
  },

  // ABA Configuration (if using ABA)
  aba: {
    username: "YOUR_ABA_USERNAME",
    password: "YOUR_ABA_PASSWORD",
  },
})
```

### 2. Authentication (TVS Only)

For TVS (eHerkenning), you need to handle the OAuth2 flow.

#### Step A: Get the Authorization URL

Redirect the user to the URL generated by `getAuthorizationUrl`. This method automatically constructs the correct scope based on the environment and the requested service.

```typescript
// Optional: Pass a 'state' for CSRF protection
const authUrl = client.getAuthorizationUrl({
  state: "unique-state-string",
  services: ["opvragenBedrijfspercelen"], // or multiple: ["opvragenBedrijfspercelen", "opvragenRegelingspercelenMest"]
})

console.log("Redirect user to:", authUrl)
```

EDI-Crop and I&R use different eHerkenning services, so one login covers either EDI-Crop or I&R. `getAuthorizationUrl` throws when `services` mixes them; log in separately for each, e.g. `services: ["raadplegenDieren", "raadplegenDomeinen", "rdplgnMEUBNWaarvoorGemachtigd"]` for I&R.

#### Step B: Exchange Code for Token

After the user logs in with eHerkenning, they are redirected back to your application with a `code`. Exchange this for an access token.

```typescript
const code = "code-from-redirect-query-param"

try {
  const tokenResponse = await client.exchangeAuthCode(code)
  console.log("Access Token:", tokenResponse.access_token)

  // The client automatically sets the access token internally,
  // but you can also manage it manually:
  // client.setAccessToken(tokenResponse.access_token);
} catch (error) {
  console.error("Authentication failed:", error)
}
```

### 3. Fetching Data

Fetch data from RVO services. The client handles the SOAP envelope, security headers, and XML parsing.

#### OpvragenBedrijfspercelen

Retrieve registered `Bedrijfspercelen`.

```typescript
try {
  // Example 1: Farmer requesting their own farm, raw XML response (default)
  const result = await client.opvragenBedrijfspercelen({
    periodBeginDate: "2024-01-01",
    periodEndDate: "2025-01-01",
  })
  console.log("Raw XML Data:", result)

  // Example 2: Get as GeoJSON (reprojected to WGS84)
  const geoJsonResult = await client.opvragenBedrijfspercelen({
    outputFormat: "geojson",
    // Optional: when true, adds a descriptiveValues object with labels and booleans (only for GeoJSON)
    enrichResponse: true,
  })
  console.log("GeoJSON Data:", geoJsonResult)

  // Example 3: Advisor requesting a client's farm (requires a machtiging at RVO)
  const clientResult = await client.opvragenBedrijfspercelen({
    farmId: "KVK_NUMBER_OF_CLIENT_FARM",
    outputFormat: "geojson",
  })
  console.log("Client farm GeoJSON Data:", clientResult)
} catch (error) {
  console.error("Error fetching Bedrijfspercelen:", error)
}
```

#### OpvragenRegelingspercelenMest

Retrieve `Regelingspercelen Mest`. This service supports filtering by mutation date and handling mandated representatives.

```typescript
try {
  const mestResult = await client.opvragenRegelingspercelenMest({
    // Optional: only when requesting another farm on behalf of a client (advisor)
    // farmId: "KVK_NUMBER_OF_CLIENT_FARM",
    outputFormat: "geojson",
    // Optional: when true, adds a descriptiveValues object with labels and booleans (only for GeoJSON)
    enrichResponse: true,
    // Optional: Only fetch fields mutated after a certain date
    mutationStartDate: "2024-01-01 00:00:00",
    // Optional: If calling on behalf of another party via PKIO
    mandatedRepresentative: "AUTHORIZED_KVK",
  })
  console.log("Regelingspercelen Mest GeoJSON Data:", mestResult)
} catch (error) {
  console.error("Error fetching Regelingspercelen Mest:", error)
}
```

#### OpvragenRegelingspercelenGLB

Retrieve `Regelingspercelen nGLB` (BISS/ECO). This service includes detailed information about GLB schemes, tasks, and treatment zones.

```typescript
try {
  const glbResult = await client.opvragenRegelingspercelenGLB({
    // Optional: only when requesting another farm on behalf of a client (advisor)
    // farmId: "KVK_NUMBER_OF_CLIENT_FARM",
    outputFormat: "geojson",
    enrichResponse: true,
    // Optional: fetch fields for a specific period
    periodBeginDate: "2024-01-01",
    periodEndDate: "2025-01-01",
  })
  console.log("Regelingspercelen GLB GeoJSON Data:", glbResult)
} catch (error) {
  console.error("Error fetching Regelingspercelen GLB:", error)
}
```

#### DierenWS (Animal Registrations)

Retrieve registered animal lists and detailed records on individual animals (e.g. pedigree, flags, health status, and verblijfplaatsen) via BMS/I&R.

```typescript
try {
  // 1. List animals using raadplegenDieren
  const listResult = await client.raadplegenDieren({
    selRelatienummerHouder: "RELATIENUMMER_HOUDER", // the farmer responsible for the UBN, not your own
    selMeldingeenheid: "UBN_NUMBER",
    selDierSoort: "1", // rund; required unless selDierLevensnummer is given
    outputFormat: "json", // returns clean Javascript array structure
    enrichResponse: true, // adds descriptiveValues, e.g. { dierHaarkleur: "Zwartbont", dierLandcode: "NEDERLAND" }
  })
  console.log("Registered Animals:", listResult.dieren)

  // 2. Fetch extensive details for a single animal
  const detailsResult = await client.raadplegenDierDetails({
    selRelatienummerHouder: "RELATIENUMMER_HOUDER",
    selMeldingeenheid: "UBN_NUMBER",
    selDierLevensnummer: "123456789012",
    selDierLandcode: "NL",
    indVerblijfplaatsen: "J", // Include historical stays
    indVlaggen: "J", // Include flags/sanctions
    indNakomelingen: "J", // Include children
    indMerken: "J", // Include ear tags / chip details
    outputFormat: "json",
  })
  console.log("Animal Extensive Details:", detailsResult.dierDetails)
} catch (error) {
  // RvoVerwerkingsresultaatError: RVO reported a blocking error (succesIndicator N, soortFoutIndicator F)
  console.error("Error fetching animal data:", error)
}
```

Notes for DierenWS:

- `selRelatienummerHouder` is the relatienummer of the houder (farmer) responsible for `selMeldingeenheid`, not your own relatienummer as gemachtigde. You must be that houder or hold a machtiging from it. If you only know the UBN, look the houder up with `rdplnHoudersWaarvoorGemachtigd` (see MachtigingenWS below). Typical errors: `IRD-00269` (the relatienummer is not a houder with a UBN), `IRD-00213` (no machtiging from this houder) and `IRD-00367` (`raadplegenDieren` without `selDierSoort`).
- Dates use the I&R format `DD-MM-YYYY` (e.g. `selPeilDatum: "01-01-2026"`).
- With `outputFormat: "json"`, a blocking error in the `verwerkingsresultaat` is thrown as `RvoVerwerkingsresultaatError`. Warnings stay in `verwerkingsresultaat` of the response.
- I&R uses a separate ABA account. With ABA, DierenWS calls send the credentials as HTTP Basic auth (Berichtenboek I&R §2.3.2) instead of the WS-Security `UsernameToken` used for EDI-Crop.
- `enrichResponse: true` (with `outputFormat: "json"`) labels diersoort, geslacht, haarkleur, land code and reden einde codes with the current I&R code lists from ReferentieWS, and maps J/N indicators to booleans. Not every `ind*` field is J/N: `indExportwaardigheid`, for example, holds a code such as `EXP`. Such values stay as RVO sent them, without a descriptive value. The lists are requested in parallel with the first enriched call (about 250 ms extra on acceptance) and cached for the lifetime of the client. If they cannot be loaded, or a list comes back empty, the built-in diersoort and geslacht labels are used, a warning is logged and the lists are not requested again for 5 minutes, so a lasting failure (e.g. no access to ReferentieWS) does not repeat the requests on every call.
- `raadplegenDierDetails` without `selRelatienummerHouder` (public data only) needs `indNakomelingen: "N"`; an empty value counts as `"J"`, which requires a houder.
- `raadplegenDierDetails` with `indNakomelingen: "J"` also needs `indVerblijfplaatsen` or `indVlaggen` set to `"J"` (or left empty). With both set to `"N"`, RVO answers `IRD-01368: Het moederdier valt op de datum niet onder verzorging van de houder`, even for a cow that is on the UBN. This is not in the berichtenboek; we saw it on acceptance.
- The I&R acceptance server (`dbrbms-acc.agro.nl`) does not send its intermediate TLS certificate, so Node.js rejects it with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. Run Node.js with `--use-system-ca` (when the OS trust store can complete the chain, as on Windows) or add the DigiCert intermediate via `NODE_EXTRA_CA_CERTS`. With tsx, put the flag before the script name, e.g. `npx tsx --use-system-ca examples/request-dieren-aba.ts`; after the script name it goes to the script, not to Node.js. Production sends the full chain.

#### ReferentieWS (I&R code lists)

The code lists that DierenWS refers to ("Raadplegen Haarkleuren", "Raadplegen Landen", ...) can also be retrieved directly:

```typescript
const { haarkleur } = await client.raadplegenHaarkleuren({ outputFormat: "json" })
const { land } = await client.raadplegenLanden({ outputFormat: "json" })
const { diersoorten } = await client.raadplegenDiersoorten({ outputFormat: "json" })
// Any IRD_ domain from Berichtenboek I&R chapter 10, e.g. the reasons an animal left (reden einde)
const { domein } = await client.raadplegenDomeinen({
  selDomeincode: "IRD_CODE_REDEN_EINDE_DIR",
  outputFormat: "json",
})
```

ReferentieWS uses the same account and authentication as DierenWS; no machtiging is needed.

`indStal` in `raadplegenDiersoorten` is not a J/N indicator, although the XSD types it `jaNeeIndicatorType` (which only limits it to one character). It holds a code from domain `IRD_IND_STAL`, as the berichtenboek says, and is returned as RVO sends it: `"1"` stal and stalkenmerken, `"2"` only the gebouwcode (required), `"3"` only the gebouwcode (optional). Get the current labels with `raadplegenDomeinen({ selDomeincode: "IRD_IND_STAL" })`. With TVS, ReferentieWS uses the scope `RVO-WS.IenR.Raadplegen`, as DierenWS does.

#### MachtigingenWS (houders that authorised you)

DierenWS needs the relatienummer of the houder of a UBN. Look it up from the UBN (or a KvK number) with "Raadplegen Houders waarvoor Gemachtigd":

```typescript
const { houdergegevens } = await client.rdplnHoudersWaarvoorGemachtigd({
  selHouderIdAlternatief: "UBN_NUMBER",
  selHouderIdAlternatiefType: "UBN", // or "KVK"
  outputFormat: "json",
})
const relatienummerHouder = houdergegevens[0]?.relatienummerHouder

const dieren = await client.raadplegenDieren({
  selRelatienummerHouder: relatienummerHouder ?? "",
  selMeldingeenheid: "UBN_NUMBER",
  selDierSoort: "1",
  outputFormat: "json",
})
```

- Without selection criteria, it returns all houders that authorised you, each with their `machtigingen` (`typeMachtiging` from domain `IRD_TYPE_MTG`: `M` meldingen, `O` (oor)merken, `I` informatieproducten, `G` gegevenslevering).
- A UBN or houder that did not authorise you gives `RvoVerwerkingsresultaatError` `IRD-00213: U bent niet gemachtigd door deze houder`.
- The response contains the name and address of each houder. For sole traders that is personal data, so only keep what you need.
- It uses the same account as DierenWS. With TVS it needs the scope `RVO-WS.IenR.Machtigingen`, which `getAuthorizationUrl` requests when `services` contains a MachtigingenWS method.

If you only know the KvK number (or postcode and huisnummer) of a farm, find its UBNs with "Raadplegen Meldingeenheden (waarvoor Gemachtigd)". Each meldingeenheid comes with the relatienummer of its houder and the diersoorten kept there, which is all DierenWS needs:

```typescript
const { meldingeenheidgegevens } = await client.rdplgnMEUBNWaarvoorGemachtigd({
  selHouderIdAlternatief: "KVK_NUMBER",
  selHouderIdAlternatiefType: "KVK",
  outputFormat: "json",
})

for (const me of meldingeenheidgegevens) {
  // Skip UBNs that have ended
  if (!me.MEnummer || !me.relatienummerHouder || me.datumEindeME) continue
  for (const { dierSoort, datumEinde } of me.diersoortgegevens) {
    if (!dierSoort || datumEinde) continue
    const { dieren } = await client.raadplegenDieren({
      selRelatienummerHouder: me.relatienummerHouder,
      selMeldingeenheid: me.MEnummer,
      selDierSoort: dierSoort,
      outputFormat: "json",
    })
    console.log(me.MEnummer, dierSoort, dieren.length)
  }
}
```

- A houder can have several UBNs, so expect more than one meldingeenheid per KvK number. Ended UBNs (`datumEindeME`) and diersoorten (`datumEinde`) can be in the list too.
- Other criteria: `selRelatienummerHouder`, `selMeldingeenheid`, `selPostcodePlaatscodeME` + `selPostcodeLettercodeME` + `selHuisnummerME`, `selPlaatsnaamME`, `selDierSoort` (a code or an array of codes) and `selPeildatum`. Set `indStalGegevens`, `indBeheerderGegevens`, `indDeelnemerGegevens` or `indPubliekeTaak` to `"J"` to include those details. All lists (`diersoortgegevens`, `stalgegevens` with `stalkenmerken`, `beheerdergegevens`, `betrokkenHouderGegevens`) are always arrays.
- The UBN field is `MEnummer`, as in the XSD and in what RVO returns; the berichtenboek writes `MENummer`.
- A KvK number that RVO does not link to a UBN you are authorised for gives `RvoVerwerkingsresultaatError` `IRM-00144`, a houder that did not authorise you `IRD-00213`.
- The response contains names, addresses and coordinates. For sole traders that is personal data, so only keep what you need.

### ABA Authentication

If using ABA, simply configure the `aba` options and set `authMode: 'ABA'`. For EDI-Crop the client automatically includes the `UsernameToken` in the SOAP header; for DierenWS (I&R) it sends the credentials as HTTP Basic auth. No manual token exchange is required.

```typescript
const abaClient = new RvoClient({
  authMode: "ABA",
  environment: "production",
  clientName: "YOUR_CLIENT_NAME",
  aba: {
    username: "user",
    password: "password"
  }
});

// Ready to call immediately
await abaClient.opvragenBedrijfspercelen({ ... });
```

## Examples

This project includes example scripts to demonstrate how to connect to RVO services using both ABA and TVS authentication.

### Running Examples

1. Ensure you have configured your `.env` file as described in the "Development & Testing" section.
2. Run the example scripts using `tsx`:

   **ABA Authentication (Username/Password):**

   ```bash
   npx tsx examples/request-bedrijfspercelen-aba.ts
   ```

   **TVS Authentication (eHerkenning/OAuth2):**

   ```bash
   npx tsx examples/request-bedrijfspercelen-tvs.ts
   ```

   **TVS Authentication (Regelingspercelen Mest):**

   ```bash
   npx tsx examples/request-regelingspercelen-mest-tvs.ts
   ```

   **TVS Authentication (Regelingspercelen GLB):**

   ```bash
   npx tsx examples/request-regelingspercelen-glb-tvs.ts
   ```

   **ABA Authentication (DierenWS - Animal Registrations):** uses `IENR_ABA_USERNAME` / `IENR_ABA_PASSWORD`.

   ```bash
   npx tsx --use-system-ca examples/request-dieren-aba.ts
   ```

   **ABA Authentication (ReferentieWS - I&R code lists):** uses `IENR_ABA_USERNAME` / `IENR_ABA_PASSWORD`, no machtiging needed.

   ```bash
   npx tsx --use-system-ca examples/request-referentie-aba.ts
   ```

   **TVS Authentication (DierenWS - Animal Registrations):**

   ```bash
   npx tsx --use-system-ca examples/request-dieren-tvs.ts
   ```

   _Note: `--use-system-ca` is only needed for the I&R acceptance server (see the DierenWS notes above). These scripts save the service response (JSON or raw XML) to the gitignored `temp/` directory._

## Configuration Options

| Option       | Type                                          | Description                                                                                                                          |
| ------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `authMode`   | `'TVS' \| 'ABA'`                              | Authentication method. Defaults to `'TVS'`.                                                                                          |
| `clientId`   | `string`                                      | **Deprecated** (use `tvs.clientId` instead). Your organization's Client ID (e.g., OIN or KvK). Only kept for backward compatibility. |
| `clientName` | `string`                                      | **Required**. Your organization's name, used for Issuer and Sender in SOAP.                                                          |
| `tvs`        | `RvoAuthTvsConfig`                            | Required if `authMode` is `'TVS'`.                                                                                                   |
| `aba`        | `RvoAuthAbaConfig`                            | Required if `authMode` is `'ABA'`.                                                                                                   |
| `logXml`     | `'none' \| 'request' \| 'response' \| 'both'` | Logs the SOAP XML sent to and/or received from RVO via `console.debug`. The ABA password is redacted. Defaults to `'none'`.          |

### Method Options: `opvragenBedrijfspercelen`

| Option            | Type                 | Description                                                                                                                            |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `farmId`          | `string`             | Optional. Only for advisors/intermediaries with a machtiging: KvK of the farm to query on behalf of. Omit when querying your own farm. |
| `periodBeginDate` | `string`             | Start date (YYYY-MM-DD).                                                                                                               |
| `periodEndDate`   | `string`             | End date (YYYY-MM-DD).                                                                                                                 |
| `outputFormat`    | `'xml' \| 'geojson'` | Defaults to `'xml'`. Set to `'geojson'` for FeatureCollection output (always WGS84 / EPSG:4326).                                       |
| `enrichResponse`  | `boolean`            | Optional. Adds `descriptiveValues` with boolean mappings and human-readable labels. **Only available for `geojson` output format.**    |

### Method Options: `opvragenRegelingspercelenGLB`

Same options as `opvragenRegelingspercelenMest`.

### Method Options: `opvragenRegelingspercelenMest`

| Option                   | Type                 | Description                                                                                                                            |
| ------------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `farmId`                 | `string`             | Optional. Only for advisors/intermediaries with a machtiging: KvK of the farm to query on behalf of. Omit when querying your own farm. |
| `periodBeginDate`        | `string`             | Start date (YYYY-MM-DD).                                                                                                               |
| `periodEndDate`          | `string`             | End date (YYYY-MM-DD).                                                                                                                 |
| `mutationStartDate`      | `string`             | Optional. Only fetch fields mutated after this date (YYYY-MM-DD HH:mm:ss).                                                             |
| `mandatedRepresentative` | `string`             | Optional. KVK of the mandated party (used with PKIO).                                                                                  |
| `outputFormat`           | `'xml' \| 'geojson'` | Defaults to `'xml'`. Set to `'geojson'` for FeatureCollection output (always WGS84 / EPSG:4326).                                       |
| `enrichResponse`         | `boolean`            | Optional. Adds `descriptiveValues` with boolean mappings and human-readable labels. **Only available for `geojson` output format.**    |

## Troubleshooting

### SOAP faults (`RvoSoapFaultError`)

When RVO responds with a SOAP fault, the client throws an `RvoSoapFaultError`. Its message is RVO's original (Dutch) description, prefixed with the EDI-Crop code, e.g. `EDI009: Toegang geweigerd. U bent niet gemachtigd om deze actie uit te voeren.` It exposes `ediCode`, `ediDescription`, `faultCode`, `faultString`, `httpStatus`, `rawResponse` and, for known codes such as `EDI009`, a `hint` (in English) with the likely causes.

I&R (DierenWS) errors reported in the `verwerkingsresultaat` are thrown as `RvoVerwerkingsresultaatError` in the same way, e.g. `IRD-00213: U bent niet gemachtigd door deze houder`.

```typescript
import { RvoSoapFaultError } from "@nmi-agro/rvo-connector"

try {
  await client.opvragenBedrijfspercelen()
} catch (error) {
  if (error instanceof RvoSoapFaultError && error.ediCode === "EDI009") {
    // Access denied, see below
    console.error(error.message, error.hint)
  }
}
```

### `EDI009 – Toegang geweigerd. U bent niet gemachtigd om deze actie uit te voeren.`

RVO denied access. Common causes:

- **`farmId` was passed while querying your own farm.** Farmers should omit `farmId`. See [Farmer vs. advisor](#farmer-vs-advisor-when-to-pass-farmid).
- **No (valid) machtiging.** The advisor has no machtiging at RVO for the given farm and service.
- **Missing scope.** The service was not included in `services` when calling `getAuthorizationUrl` (TVS).

## Development & Testing

To run the tests locally, you need to configure your environment variables.

1. Copy the example environment file:

   ```bash
   cp .env.example .env
   ```

2. Fill in the `.env` file with your credentials:

   ```dotenv
   # Authentication Settings (Required for running tests)
   ABA_USERNAME=your_aba_username
   ABA_PASSWORD=your_aba_password
   CLIENT_ID=your_client_id
   CLIENT_NAME=your_client_name
   REDIRECT_URI=https://your-app.com/callback
   PKIO_PRIVATE_KEY=your_pkio_private_key_content
   ```

   - `ABA_USERNAME`: Username for ABA authentication.
   - `ABA_PASSWORD`: Password for ABA authentication.
   - `CLIENT_ID`: Your Client ID / OIN.
   - `CLIENT_NAME`: Your Client Name (for SOAP Issuer/Sender).
   - `REDIRECT_URI`: The redirect URI registered for your eHerkenning service.
   - `PKIO_PRIVATE_KEY`: The private key from your **PKIoverheid certificate** (PKIo-certificaat). Must be the raw key string (PEM format).

3. Run the tests:

   ```bash
   pnpm test
   ```

## License

MIT
