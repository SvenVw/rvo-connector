# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this is

`@nmi-agro/rvo-connector`: a TypeScript library (ESM only, Node >= 24) that wraps RVO's EDI-Crop SOAP webservices. It supports ABA (username/password in a WS-Security `UsernameToken`) and TVS (OAuth2/eHerkenning with a PKIoverheid-signed JWT client assertion) authentication. Published to npm from GitHub releases (`.github/workflows/npm-publish.yml`).

## Commands

Package manager is pnpm (v11 in CI).

```bash
pnpm build            # tsdown bundle -> dist/
pnpm typecheck        # runs TypeScript 7 (the `typescript-7` alias), not the `typescript` devDependency
pnpm test             # vitest --run --coverage (all tests)
pnpm vitest run tests/transformers/bedrijfspercelen.test.ts   # single test file
pnpm vitest run -t "should transform a single GLB field"      # single test by name
pnpm lint             # oxlint --type-aware  (lint:fix to autofix)
pnpm format           # oxfmt (no semicolons, spaces)
npx tsx examples/request-bedrijfspercelen-tvs.ts              # example scripts; need a real .env, whitelisted IP and RVO access
```

`tests/index.test.ts` throws in `beforeAll` unless `ABA_USERNAME`, `ABA_PASSWORD`, `CLIENT_ID`, `CLIENT_NAME`, `REDIRECT_URI` and `PKIO_PRIVATE_KEY` are set (via `.env`, loaded with `dotenv/config`). `fetch` and `jsonwebtoken` are mocked, so dummy values work, as in CI. CI runs typecheck, lint (`--deny-warnings`, so any warning fails the build), test and build, then SonarCloud.

Type-aware linting runs on tsrs (a Rust port of TypeScript 7.1, still a beta, pinned to an exact version); oxlint picks it up because the `tsrs` package is installed instead of `oxlint-tsgolint`. Do not add `oxlint-tsgolint` back next to it.

`pnpm typecheck` only covers `src/` (`tsconfig.json` includes `src`); tests run through vitest without type checking and examples are not checked at all. Check examples and tests with a separate tsconfig when you change public types.

## Architecture

Every service call follows the same pipeline: **builder → `executeSoapRequest` → optional transformer**.

- `src/client.ts`: `RvoClient`. Holds the per-environment `ENDPOINTS` (acceptance/production), the eHerkenning scope URNs and the `SERVICE_SCOPES` map (`RvoService` → OAuth scope). Each public method is named after the RVO operation, builds the SOAP XML, and passes it to the private `executeSoapRequest`. That method adds the Bearer token (TVS), applies the timeout (`requestTimeoutMs`, default in `src/utils/constants.ts`), logs the XML when `logXml` is set (ABA password redacted), throws `RvoSoapFaultError` on a SOAP fault, and parses with xml2js (`explicitArray: false`, namespace prefixes stripped). `outputFormat` decides the result: `"xml"` returns the raw text, `"geojson"` runs the transformer, and nothing returns the parsed xml2js object.
- `src/auth/tvs.ts`: `TvsAuth`: builds the authorize URL and exchanges the code for a token with an RS256 JWT client assertion. `pkioPrivateKey` must be PEM content, not a file path (examples read files themselves).
- `src/soap/builder.ts`: SOAP request builders. EDI-Crop services share `buildSoapEnvelope` (ExchangedDocument with issuer/sender = `clientName`, message type codes such as `CRPRQBP`, default period current year → +2 years). ABA adds a WS-Security `UsernameToken` header in the envelope, not an HTTP header. All interpolated values go through `escapeXml`.
- `src/transformers/`: one file per service. They locate the response with `findSoapBodyContent`, flatten xml2js artifacts (`{ _: value, $: attrs }`) and normalise single-item vs array, and produce GeoJSON FeatureCollections. `shared.ts` holds the common field-property and quality-indicator logic. `enrichResponse` adds a `descriptiveValues` object (code labels and J/N → boolean).
- `src/utils/geometry.ts`: GML posList → GeoJSON, reprojecting RD New (EPSG:28992) to WGS84 with proj4.
- `src/errors.ts`: `RvoSoapFaultError` for SOAP faults, with the EDI-Crop code (e.g. `EDI009`).
- `src/utils/codelists.json`: RVO code → label tables used by enrichment (`getLabel`).
- `src/types.ts`: all public config/option/response types. Property names follow what RVO actually returns, including its inconsistent casing (`GLBFieldid`, `MESTFieldid`, `TreatmentZoneID`); values from XML are strings, so numeric fields are typed `string | number`. `src/index.ts` controls the public exports.

Adding a service usually touches: `RvoService` + `SERVICE_SCOPES` (and `ENDPOINTS` if new host) in `client.ts`, a builder, a transformer, types, `index.ts` exports, tests under `tests/soap/` and `tests/transformers/`, an example, README and CHANGELOG.

## Conventions

- Public API mirrors RVO naming (Dutch): methods use the exact RVO operation name (`opvragenBedrijfspercelen`, `opvragenRegelingspercelenMest`), parameters follow the RVO XSD/berichtenboek names. Internal helpers and comments are in English.
- No `any` and explicit return types in new or changed code (use `unknown` with type guards). Older EDI-Crop code still contains `any`; only clean it up when asked.
- TSDoc on all public classes, methods and interfaces (`@param`, `@returns`, and the RVO service it maps to); docs are generated with TypeDoc.
- Tests are unit tests with mock XML or mocked `fetch`. Real RVO calls need real credentials (a PKIoverheid certificate for TVS) and RVO access, so they are never part of the test suite; put one-off live checks in a scratch script, not in `tests/`. Mock data should use the element names RVO actually sends.
- CHANGELOG follows Keep a Changelog; new work goes under the top section, headed `## [x.y.z] - UNRELEASED` with the next version.
- Gitignored local folders: `rvo-webservice-docs/` (official RVO berichtenboeken, WSDLs and XSDs: the reference for message structure), `temp/` (example output, may contain real farm data), `docs/` (TypeDoc output), `.env`.
- CONTRIBUTING asks contributors to sign off commits (DCO, `git commit -s`).
