# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this is

`@nmi-agro/rvo-connector`: a TypeScript library (ESM only, Node >= 24) that wraps RVO's SOAP webservices (EDI-Crop and the BMS/I&R DierenWS, ReferentieWS and MachtigingenWS). It supports ABA (username/password: a WS-Security `UsernameToken` for EDI-Crop, HTTP Basic auth for I&R) and TVS (OAuth2/eHerkenning with a PKIoverheid-signed JWT client assertion) authentication. Published to npm from GitHub releases (`.github/workflows/npm-publish.yml`).

## Commands

Package manager is pnpm (v11 in CI).

```bash
pnpm build            # tsdown bundle -> dist/
pnpm typecheck        # runs TypeScript 7 (the `typescript-7` alias), not the `typescript` devDependency
pnpm test             # vitest --run --coverage (all tests)
pnpm vitest run tests/transformers/dieren.test.ts   # single test file
pnpm vitest run -t "should clean xml2js"            # single test by name
pnpm lint             # oxlint --type-aware  (lint:fix to autofix)
pnpm format           # oxfmt (no semicolons, spaces)
npx tsx examples/request-dieren-tvs.ts              # example scripts; need a real .env, whitelisted IP and RVO access
npx tsx --use-system-ca examples/request-dieren-aba.ts   # I&R acceptance, see below
```

`tests/index.test.ts` throws in `beforeAll` unless `ABA_USERNAME`, `ABA_PASSWORD`, `CLIENT_ID`, `CLIENT_NAME`, `REDIRECT_URI` and `PKIO_PRIVATE_KEY` are set (via `.env`, loaded with `dotenv/config`). `fetch` and `jsonwebtoken` are mocked, so dummy values work, as in CI. CI runs typecheck, lint (`--deny-warnings`, so any warning fails the build), test and build, then SonarCloud.

Type-aware linting runs on tsrs (a Rust port of TypeScript 7.1, still a beta, pinned to an exact version); oxlint picks it up because the `tsrs` package is installed instead of `oxlint-tsgolint`. Do not add `oxlint-tsgolint` back next to it.

`pnpm typecheck` only covers `src/` (`tsconfig.json` includes `src`); tests run through vitest without type checking and examples are not checked at all. Check examples and tests with a separate tsconfig when you change public types.

I&R (DierenWS) uses its own ABA account: `IENR_ABA_USERNAME` / `IENR_ABA_PASSWORD` in `.env` (used by `examples/request-dieren-aba.ts`). The I&R acceptance server (`dbrbms-acc.agro.nl`) does not send its intermediate TLS certificate, so Node.js fails with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` unless it runs with `--use-system-ca` (works on Windows) or `NODE_EXTRA_CA_CERTS`. With tsx the flag must come before the script name (after it, it is passed to the script); `npx tsx --use-system-ca ...` works in bash and PowerShell, `NODE_OPTIONS=... npx tsx` only in bash. The I&R examples print this tip when they hit the error. Never work around it with `NODE_TLS_REJECT_UNAUTHORIZED=0`. Production sends the full chain.

## Architecture

Every service call follows the same pipeline: **builder → `executeSoapRequest` → optional transformer**.

- `src/client.ts`: `RvoClient`. Holds the per-environment `ENDPOINTS` (acceptance/production), the eHerkenning ServiceUUID URNs per service group (`EHERKENNING_SCOPES`, EDI-Crop or I&R), the `SERVICE_SCOPES` map (`RvoService` → OAuth scope) and `SERVICE_GROUPS` (`RvoService` → group); `getAuthorizationUrl` throws when the requested services span both groups. Each public method is named after the RVO operation, builds the SOAP XML, and passes it to the private `executeSoapRequest`. That method adds the Bearer token (TVS) or, for the I&R services (DierenWS, ReferentieWS, MachtigingenWS) with ABA, an HTTP Basic `Authorization` header; applies the timeout (`requestTimeoutMs`, default in `src/utils/constants.ts`); logs the XML when `logXml` is set (ABA password redacted); throws `RvoSoapFaultError` on a SOAP fault; and parses with xml2js (`explicitArray: false`, namespace prefixes stripped). `outputFormat` decides the result: `"xml"` returns the raw text, `"geojson"`/`"json"` run the transformer, and nothing returns the parsed xml2js object. EDI-Crop and I&R use different hosts: DierenWS, ReferentieWS and MachtigingenWS methods pass a `SoapEndpoint` from `getBmsDierenEndpoint()` / `getBmsReferentieEndpoint()` / `getBmsMachtigingenEndpoint()` (URL + `basicAuth`). With `outputFormat: "json"` and `enrichResponse`, the DierenWS methods load the ReferentieWS code lists in parallel (`getIenrCodelists`, cached per client; on failure falls back to `codelists.json` and remembers the failure for `IENR_CODELISTS_RETRY_MS` (5 min) to spare RVO) and pass them to the transformer. The I&R methods have overloads, so `outputFormat: "json"` returns the typed JSON response and `"xml"` a `string`.
- `src/auth/tvs.ts`: `TvsAuth`: builds the authorize URL and exchanges the code for a token with an RS256 JWT client assertion. `pkioPrivateKey` must be PEM content, not a file path (examples read files themselves).
- `src/soap/builder.ts`: SOAP request builders. EDI-Crop services share `buildSoapEnvelope` (ExchangedDocument with issuer/sender = `clientName`, message type codes such as `CRPRQBP`, default period current year → +2 years). For EDI-Crop, ABA adds a WS-Security `UsernameToken` header in the envelope. DierenWS (`dieren_v3_0`) and MachtigingenWS (`machtigingen_v3_0`) use `buildIenrRequest` with their namespace: no credentials in the envelope (I&R requires HTTP Basic auth, Berichtenboek I&R §2.3.2, confirmed on acceptance), and the request fields are written from a list in the order of the XSD `sequence` (an array value, such as `selDierSoort` of `rdplgnMEUBNWaarvoorGemachtigd`, becomes one element per item). The I&R param types are derived from the public options (`Omit<RaadplegenDierenOptions, ...>`), so option and element names cannot drift apart. All interpolated values go through `escapeXml`.
- `src/transformers/`: one file per service. They locate the response element (EDI-Crop via `findSoapBodyContent`, DierenWS via its own typed `findResponse`), flatten xml2js artifacts (`{ _: value, $: attrs }`) and normalise single-item vs array. EDI-Crop transformers produce GeoJSON FeatureCollections; DierenWS transformers (`dieren.ts`) produce typed, cleaned JSON: `xsi:nil` elements become `null`, all 0..N lists are arrays, and a `verwerkingsresultaat` with `succesIndicator` N and `soortFoutIndicator` F throws `RvoVerwerkingsresultaatError` (warnings stay in the response). `referentie.ts` (ReferentieWS) and `machtigingen.ts` (MachtigingenWS, also throws on a blocking `verwerkingsresultaat`) reuse those helpers; `toCodeLabels` turns a list into the code → label map used for enrichment. Real I&R responses put the `verwerkingsresultaat` fields in their own namespaces (`<ns1:foutcode xmlns:ns1=...>`), so expect `{ _, $ }` nodes there. `shared.ts` holds the common field-property and quality-indicator logic. `enrichResponse` adds a `descriptiveValues` object (code labels and J/N → boolean).
- `src/utils/geometry.ts`: GML posList → GeoJSON, reprojecting RD New (EPSG:28992) to WGS84 with proj4.
- `src/errors.ts`: `RvoSoapFaultError` (SOAP faults, with EDI-Crop codes such as `EDI009`) and `RvoVerwerkingsresultaatError` (blocking I&R errors such as `IRD-00213`). Both use RVO's original message as `message`; explanations of our own (English) go in `RvoSoapFaultError.hint`, built from `RvoSoapFaultContext`.
- `src/utils/codelists.json`: RVO code → label tables used by enrichment (`getLabel`). `Diersoort` and `DierGeslacht` come from I&R ReferentieWS (`raadplegenDiersoorten`, `raadplegenDomeinen` with `IRD_IND_GESLACHT`), not from the berichtenboek.
- `src/types.ts`: all public config/option/response types. EDI-Crop property names follow what RVO actually returns, including its inconsistent casing (`GLBFieldid`, `MESTFieldid`, `TreatmentZoneID`); values from XML are strings, so numeric fields are typed `string | number`. `src/index.ts` controls the public exports.

Adding a service usually touches: `RvoService` + `SERVICE_SCOPES` + `SERVICE_GROUPS` (and `ENDPOINTS` if new host) in `client.ts`, a builder, a transformer, types, `index.ts` exports, tests under `tests/soap/` and `tests/transformers/`, an example, README and CHANGELOG.

## Conventions

- Public API mirrors RVO naming (Dutch): methods use the exact RVO operation name (`opvragenBedrijfspercelen`, `raadplegenDieren`), parameters follow the RVO XSD/berichtenboek names. When the berichtenboek PDF and the XSD disagree (e.g. `selPeildatum` vs `selPeilDatum`, `dierAliasLandcode` vs `dierLandcodeAlias`), the XSD wins for names and order. For values, follow what RVO returns: XSD type names promise less than they say (`jaNeeIndicatorType` is only "1 character"), e.g. `indStal` holds `IRD_IND_STAL` codes `1`-`3` and `indExportwaardigheid` an `IRD_TYPE_MELDING` code. Check the berichtenboek's domain column; `enrichResponse` only maps `J`/`N` values to booleans. Internal helpers and comments are in English.
- Errors carry RVO's original (Dutch) messages unchanged, prefixed with RVO's error code (e.g. `IRD-00213: U bent niet gemachtigd door deze houder`); do not translate or rephrase them.
- No `any` and explicit return types in new or changed code (use `unknown` with type guards). Older EDI-Crop code still contains `any`; only clean it up when asked.
- The endpoint addresses in the WSDLs under `rvo-webservice-docs/` are outdated for I&R: acceptance ABA is `https://dbrbms-acc.agro.nl/ienrservice_air1/services/<Service>`. Production ABA (`https://dbrbms.agro.nl/ienrservice/services/<Service>`) was found by probing; RVO does not document it. TVS uses other hosts: `https://acc2-svcs.minez.nl/bms_v3_0/services/<Service>` (acceptance) and `https://svcs.minez.nl/bms_v3_0/services/<Service>` (production); RVO whitelists the IP addresses that may call them, so they refuse other callers. TVS scopes: `RVO-WS.IenR.Raadplegen` for DierenWS and ReferentieWS, `RVO-WS.IenR.Machtigingen` for MachtigingenWS. I&R has its own eHerkenning ServiceUUID (`197a0939-…`): the production value, assumed to be the same for acceptance until proven otherwise. So EDI-Crop and I&R need separate logins.
- TSDoc on all public classes, methods and interfaces (`@param`, `@returns`, and the RVO service it maps to); docs are generated with TypeDoc.
- Tests are unit tests with mock XML or mocked `fetch`. Real RVO calls need real credentials (a PKIoverheid certificate for TVS) and RVO access, so they are never part of the test suite; put one-off live checks in a scratch script, not in `tests/`. Mock data should use the element names RVO actually sends.
- CHANGELOG follows Keep a Changelog; new work goes under the top section, headed `## [x.y.z] - UNRELEASED` with the next version.
- Gitignored local folders: `rvo-webservice-docs/` (official RVO berichtenboeken, WSDLs and XSDs: the reference for message structure), `temp/` (example output, may contain real farm data), `docs/` (TypeDoc output), `.env`.
- CONTRIBUTING asks contributors to sign off commits (DCO, `git commit -s`).
