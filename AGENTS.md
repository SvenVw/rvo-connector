# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this is

`@nmi-agro/rvo-connector`: a TypeScript library (ESM only, Node >= 24) that wraps RVO's SOAP webservices (EDI-Crop and BMS/I&R DierenWS). It supports ABA (username/password, WS-Security) and TVS (OAuth2/eHerkenning with a PKIoverheid-signed JWT client assertion) authentication. Published to npm from GitHub releases (`.github/workflows/npm-publish.yml`).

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
```

`tests/index.test.ts` throws in `beforeAll` unless `ABA_USERNAME`, `ABA_PASSWORD`, `CLIENT_ID`, `CLIENT_NAME`, `REDIRECT_URI` and `PKIO_PRIVATE_KEY` are set (via `.env`, loaded with `dotenv/config`). `fetch` and `jsonwebtoken` are mocked, so dummy values work, as in CI. CI runs typecheck, lint (`--deny-warnings`, so any warning fails the build), test and build, then SonarCloud.

## Architecture

Every service call follows the same pipeline: **builder → `executeSoapRequest` → optional transformer**.

- `src/client.ts`: `RvoClient`. Holds the per-environment `ENDPOINTS` (acceptance/production), the eHerkenning scope URNs and the `SERVICE_SCOPES` map (`RvoService` → OAuth scope). Each public method is named after the RVO operation, builds the SOAP XML, and passes it to the private `executeSoapRequest`. That method adds the Bearer token (TVS), applies the timeout (`requestTimeoutMs`, default in `src/utils/constants.ts`), and parses with xml2js (`explicitArray: false`, namespace prefixes stripped). `outputFormat` decides the result: `"xml"` returns the raw text, `"geojson"`/`"json"` run the transformer, and nothing returns the parsed xml2js object. EDI-Crop and DierenWS use different endpoints; DierenWS methods pass a custom URL.
- `src/auth/tvs.ts`: `TvsAuth`: builds the authorize URL and exchanges the code for a token with an RS256 JWT client assertion. `pkioPrivateKey` must be PEM content, not a file path (examples read files themselves).
- `src/soap/builder.ts`: SOAP request builders. EDI-Crop services share `buildSoapEnvelope` (ExchangedDocument with issuer/sender = `clientName`, message type codes such as `CRPRQBP`, default period current year → +2 years). DierenWS (`dieren_v3_0` namespace) has its own envelope. ABA adds a WS-Security `UsernameToken` header in the envelope, not an HTTP header. All interpolated values go through `escapeXml`.
- `src/transformers/`: one file per service. They locate the response with `findSoapBodyContent`, flatten xml2js artifacts (`{ _: value, $: attrs }`) and normalise single-item vs array. EDI-Crop transformers produce GeoJSON FeatureCollections; DierenWS transformers produce cleaned JSON. `shared.ts` holds the common field-property and quality-indicator logic. `enrichResponse` adds a `descriptiveValues` object (code labels and J/N → boolean).
- `src/utils/geometry.ts`: GML posList → GeoJSON, reprojecting RD New (EPSG:28992) to WGS84 with proj4.
- `src/utils/codelists.json`: RVO code → label tables used by enrichment (`getLabel`).
- `src/types.ts`: all public config/option/response types. `src/index.ts` controls the public exports.

Adding a service usually touches: `RvoService` + `SERVICE_SCOPES` (and `ENDPOINTS` if new host) in `client.ts`, a builder, a transformer, types, `index.ts` exports, tests under `tests/soap/` and `tests/transformers/`, an example, README and CHANGELOG.

## Conventions

- Public API mirrors RVO naming (Dutch): methods use the exact RVO operation name (`opvragenBedrijfspercelen`, `raadplegenDieren`), parameters follow the RVO XSD/berichtenboek names. Internal helpers and comments are in English.
- TSDoc on all public classes, methods and interfaces (`@param`, `@returns`, and the RVO service it maps to); docs are generated with TypeDoc.
- Tests are unit tests with mock XML or mocked `fetch`. Real RVO calls need PKIoverheid certificates and a whitelisted IP, so they are never part of the test suite.
- CHANGELOG follows Keep a Changelog; new work goes under the top `UNRELEASED` section.
- Gitignored local folders: `rvo-webservice-docs/` (official RVO berichtenboeken, WSDLs and XSDs: the reference for message structure), `temp/` (example output, may contain real farm data), `docs/` (TypeDoc output), `.env`.
- CONTRIBUTING asks contributors to sign off commits (DCO, `git commit -s`).
