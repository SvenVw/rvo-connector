# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.5.0] - 2026-12-18

### Added

- BMS (I&R): Added support for retrieving animal registrations from RVO DierenWS webservice.
- Client: Added `raadplegenDieren(options)` method to list registered animals.
- Client: Added `raadplegenDierDetails(options)` method to fetch extensive details (e.g. pedigree, flags/sanctions, movements, and tags) for an individual animal.
- Configuration: Added `bmsDierenUrl` and `bmsDierenAbaUrl` overrides to `RvoClientConfig`.
- Builders: Added SOAP builders `buildRaadplegenDierenRequest` and `buildRaadplegenDierDetailsRequest`, with request fields in `dieren_v3_0.xsd` order.
- Authentication: With ABA, DierenWS calls send the credentials as HTTP Basic auth, as required by Berichtenboek I&R 3.0.7 §2.3.2.
- Transformers: Added XML-to-JSON transformers for DierenWS responses with automatic list normalization and XML flattening. `xsi:nil` elements become `null`.
- Types: Typed JSON responses (`RaadplegenDierenJsonResponse`, `RaadplegenDierDetailsJsonResponse`); `outputFormat: "json"` returns them directly.
- `RvoVerwerkingsresultaatError`: thrown for `outputFormat: "json"` when the I&R `verwerkingsresultaat` contains a blocking error (`soortFoutIndicator` F).
- `RvoSoapFaultError.hint`: explanation of the likely causes for known faults such as `EDI009` (previously part of the message).
- BMS (I&R): Added the ReferentieWS code lists: `raadplegenHaarkleuren`, `raadplegenLanden`, `raadplegenDiersoorten` and `raadplegenDomeinen({ selDomeincode })`, with typed JSON output, builders and `bmsReferentieUrl` / `bmsReferentieAbaUrl` overrides.
- DierenWS: `enrichResponse` labels diersoort, geslacht, haarkleur, land code and reden einde codes with the current ReferentieWS code lists. They are loaded in parallel with the first enriched call and cached per client; if loading fails or a list comes back empty, the built-in diersoort and geslacht labels are used, a warning is logged and the lists are not requested again for 5 minutes.
- DierenWS: `enrichResponse` only maps `ind*` fields to booleans when the value is `J` or `N`. The echoed `indExportwaardigheid` (e.g. `EXP`) no longer gets `descriptiveValues.indExportwaardigheid: null`.
- BMS (I&R): Added `rdplnHoudersWaarvoorGemachtigd(options)` (MachtigingenWS, "Raadplegen Houders waarvoor Gemachtigd"). It lists the houders that authorised you and finds the relatienummer of the houder of a UBN (`selHouderIdAlternatief` + `selHouderIdAlternatiefType: "UBN"`), which DierenWS needs as `selRelatienummerHouder`. Includes typed JSON output, the builder `buildRdplnHoudersWaarvoorGemachtigdRequest` and `bmsMachtigingenUrl` / `bmsMachtigingenAbaUrl` overrides.
- BMS (I&R): Added `rdplgnMEUBNWaarvoorGemachtigd(options)` (MachtigingenWS, "Raadplegen Meldingeenheden (waarvoor Gemachtigd)"). It finds the UBNs you are authorised for by KvK number (`selHouderIdAlternatiefType: "KVK"`), relatienummer, UBN, address or diersoort, each with the relatienummer of its houder and its diersoorten. Includes typed JSON output (all lists as arrays) and the builder `buildRdplgnMEUBNWaarvoorGemachtigdRequest`; `selDierSoort` accepts an array of codes.
- Examples: The DierenWS examples look up the UBNs of a KvK number when no UBN is entered, look up the houder of the UBN when no relatienummer is entered, and ask for the diersoort (`selDierSoort`), which `raadplegenDieren` needs without a levensnummer.
- Examples: Added `examples/request-referentie-aba.ts`, which saves the ReferentieWS code lists as pretty-printed JSON and raw XML and shows `indStal` (domain `IRD_IND_STAL`, values `1`-`3`) per diersoort.
- Authentication (TVS): I&R services use their own eHerkenning ServiceUUID (`urn:nl-eid-gdi:1.0:ServiceUUID:197a0939-b16b-4cdd-91fc-aa065eeab303`, used in acceptance and production), the TVS hosts `acc2-svcs.minez.nl` / `svcs.minez.nl` (`/bms_v3_0/services/<Service>`), the scope `RVO-WS.IenR.Raadplegen` for DierenWS and ReferentieWS, and `RVO-WS.IenR.Machtigingen` for MachtigingenWS. ABA keeps the `dbrbms` hosts.
- Examples: Added interactive `examples/request-dieren-tvs.ts` and `examples/request-dieren-aba.ts` (uses the `IENR_ABA_USERNAME` / `IENR_ABA_PASSWORD` environment variables).

### Changed

- Authentication: `getAuthorizationUrl` throws when `services` mixes EDI-Crop and I&R services. Each uses its own eHerkenning ServiceUUID, so they need separate logins.
- Error messages are now RVO's original (Dutch) messages, prefixed with RVO's error code, e.g. `EDI009: Toegang geweigerd. U bent niet gemachtigd om deze actie uit te voeren.` instead of `RVO denied access (EDI009): "..."`. The EDI009 explanation moved to `RvoSoapFaultError.hint`. Faults without an EDI code now have the bare `faultString` as message instead of `RVO returned a SOAP fault: "..."`. Code that matches on the old message text should check `ediCode` instead, or `faultCode` and `faultString` for faults without an EDI code.

## [2.4.2] - 2026-12-08

### Fixed

- Endpoints: EDI-Crop requests now go to the new RVO hosts. RVO moved the EDI-Crop webservices to new URLs and switched the old ones off after 1 December 2026; since then every request to the old hosts failed with `fetch failed` (`ECONNRESET`). The paths are unchanged.
  - `production`: `webapplicaties.agro.nl` → `edicrop-s.rvo.nl`
  - `acceptance`: `edicrop-acc.agro.nl` → `edicrop-s-acc.rvo.nl`

  You can still set another host with `ediCropUrl` / `ediCropAbaUrl`.

## [2.4.1] - 2026-12-03

### Fixed

- GLB: The field quality indicators (`QualityIndicatorType`) in the GeoJSON output of `opvragenRegelingspercelenGLB` are now processed like those of the other services: xml2js text nodes are flattened, the GML geometry becomes a GeoJSON `geometry`, and `enrichResponse` adds labels. They were returned unprocessed before.
- Types: The GLB types now match the property names RVO returns: `GLBFieldid`, `Fielddesignator`, `QualityIndicatorType`, `GLBTask.TaskID`, `GLBOperation.OperationID` and `GLBOperation.TreatmentZone`, `GLBTreatmentzone.TreatmentZoneID`, `TreatmentZoneIDVersion` and `geometry` (was `Border`). Numeric fields are typed `string | number`, like `MestFieldProperties`, and `Voorteelt` / `Nateelt` can be a single object (new `GLBVoorteelt` and `GLBNateelt` interfaces). Code that used the old names did not compile against the actual output: those properties were always `undefined`.

### Changed

- Dependencies: Updated `proj4` to 2.23.0. The RD New → WGS84 conversion gives the same coordinates, because the RD New definition sets its datum shift (`+towgs84`) explicitly.

### Security

- Development dependencies: Updated `vite` (via `vitest`) to 8.4.1 and `markdown-it` (via `typedoc`) to 14.3.3 for GHSA-587h-7wmj-h5pm, GHSA-gfr2-rv44-r23c and related advisories. These are not part of the published package.

## [2.4.0] - 2026-10-08

### Added

- `RvoSoapFaultError`: SOAP faults returned by RVO are now thrown as a typed error exposing `ediCode`, `ediDescription`, `faultCode`, `faultString`, `httpStatus` and `rawResponse`. Faults are detected regardless of the HTTP status.
- `EDI009` (Toegang geweigerd) faults get an explanatory message. When `farmId` was sent, it points out that farmers querying their own farm should omit `farmId`.

### Changed

- Clarified in the README, TypeDoc and example scripts that `farmId` (sent as `ThirdPartyFarmID`) is only for advisors/intermediaries with a machtiging querying another farm, and must be omitted when querying your own farm.
- SOAP fault responses no longer throw the generic `Request failed: <status> - <body>` error. Code matching on that message should check for `RvoSoapFaultError` instead.

## [2.3.0] - 2026-10-05

### Added

- `logXml` client option (`'none' | 'request' | 'response' | 'both'`) to log the SOAP XML sent to and received from RVO via `console.debug`. The ABA password is redacted in the logged request.

### Security

- Patch for CVE-2026-53571
- Patch for CVE-2026-84373
- Patch for CVE-2026-53632

## [2.2.5] - 2026-08-14

### Changed

- Tooling: Migrated build, typecheck, and linting infrastructure to TypeScript 7.

### Security

- Patch for CVE-2026-13149
- Patch for CVE-2026-59887
- Patch for CVE-2026-73646
- Patch for CVE-2026-69153

## [2.2.4] - 2026-05-26

### Security

- Configuration: Set explicit config values for pnpm to mitigate supply chain attacks
- Patch for CVE-2026-35209
- Patch for CVE-2026-45149
- Patch for CVE-2026-39363
- Patch for CVE-2026-39364
- Patch for CVE-2026-39365

## [2.2.3] - 2026-04-01

### Fixed

- Configuration: Updated production URLs for TVS and EdiCrop services to the correct production environment endpoints.

## [2.2.2] - 2026-04-01

### Added

- Types: Added new `MestFieldProperties` and `MestCropDetails` interfaces, and extended `QualityIndicator`, `CropFieldProperties`, and `GLBFieldProperties` with additional optional properties.

### Changed

- Requirements: Raised minimum Node.js version from `>=18` to `>=24`. Node.js 18–23 have reached end-of-life.
- Dependencies: Removed the `uuid` dependency. UUID generation now uses the built-in `crypto.randomUUID()`.
- Dependencies: Removed the `qs` dependency. URL query string and form-data encoding now use the built-in `URLSearchParams`.
- Refactoring: Simplified network request timeout logic using `AbortSignal.timeout()`, replacing manual `setTimeout`/`AbortController` patterns.
- TypeScript: Updated `lib` compiler option from `es2023` to `es2024`, matching Node.js 24 / V8 13.x capabilities.
- Types: `RegelingspercelenMestGeoJSONResponse` is now typed as `FeatureCollection<Geometry, MestFieldProperties>` instead of `FeatureCollection<Geometry, Record<string, any>>`.

### Security

- Patch for CVE-2026-33671
- Patch for CVE-2026-33750
- Patch for CVE-2026-33672
- Patch for CVE-2026-33532

## [2.2.1] - 2026-03-19

### Added

- Multi-Service Scopes: Updated `getAuthorizationUrl` to support requesting multiple service scopes in a single OAuth 2.0 flow via the new `services` property in `AuthUrlOptions`.

### Fixed

- Authentication: Resolved 401 Unauthorized errors when using a single token to call multiple services with different scope requirements (e.g., Bedrijfspercelen and Regelingspercelen) #15.

### Changed

- Examples: Updated all TVS-related examples and documentation to use the new `services` property for generating authorization URLs.

### Deprecated

- Configuration: Deprecated the single `service` property in `AuthUrlOptions` in favor of the more flexible `services` array.

## [2.2.0] - 2026-03-09

### Added

- Service Support: Implemented the `OpvragenRegelingspercelenGLB` service (nGLB), providing access to BISS and ECO regulation fields as defined in RVO documentation version 2.0.
- Enrichment: Added `enrichResponse` support for the GLB service, which automatically maps RVO codes to human-readable labels in the GeoJSON output.
- Example: Added `examples/request-regelingspercelen-glb-tvs.ts` to demonstrate usage of the new GLB service.

### Changed

- Examples: Updated all example scripts to save service responses to a gitignored `temp/` directory instead of logging to the console, improving usability for large datasets and preventing accidental commits.

## [2.1.1] - 2026-03-05

### Changed

- CI: Added a "Run Build" step to the GitHub Actions workflow to verify build and bundling integrity on every PR and push.

### Fixed

- Build: Resolved an issue where `@types/geojson` was unintentionally bundled by `tsdown`, causing a build error.

## [2.1.0] - 2026-03-05

### Added

- Service Support: Implemented the `OpvragenRegelingspercelenMest` service, including a dedicated GeoJSON transformer with support for quality indicators and nested crop data (Voorteelt/Nateelt).
- Enrichment: Added `enrichResponse` option to both Bedrijfspercelen and Regelingspercelen MEST services. This adds a `descriptiveValues` object to the GeoJSON output with human-readable labels for RVO codes and boolean mappings for indicators.
- Example: Added `examples/request-regelingspercelen-mest-tvs.ts` to demonstrate usage of the new service using TVS authentication.

### Deprecated

- Configuration: Deprecated `clientId` in the root of `RvoClientConfig`. Use `tvs.clientId` instead. Backward compatibility is maintained in this version, but the root property will be removed in the next major version.

### Changed

- Refactoring: Consolidated SOAP request execution logic and geometry conversion functions (GML to GeoJSON) into shared internal utilities to reduce code duplication and improve maintainability.
- Documentation: Updated the README with comprehensive documentation and usage examples for the `OpvragenRegelingspercelenMest` method.

## [2.0.2] - 2026-03-03

### Security

- Patch for CVE-2026-27606
- Patch for CVE-2026-26996
- Patch for CVE-2026-27903
- Patch for CVE-2026-27904

## [2.0.1] - 2026-02-18

### Security

- Patch for CVE-2026-2327
- Patch for CVE-2026-2391

## [2.0.0] - 2026-01-12

### Added

- CI Workflow: Added GitHub Actions for automated unit testing and type checking on every push and pull request
- Timeout Support: Added `requestTimeoutMs` configuration to `RvoClientConfig` to prevent indefinite hanging on network requests (defaults to 30 seconds). This applies to both OAuth 2.0 token exchange and SOAP service calls.
- Code Quality: Integrated SonarCloud for automated code analysis, security scanning, and test coverage reporting.
- Documentation: Added SonarQube quality badges to the README.

### Changed

- Code Quality: Improved code to pass SonarQube quality tests.

### Security

- **[BREAKING CHANGE]** Removed implicit file reading for `pkioPrivateKey` to prevent potential LFI and file existence oracle vulnerabilities. The key must now be provided as a string. Users previously passing a file path must now read the file content themselves before passing it to the config.
- Fixed XML Injection vulnerability in SOAP request builder by escaping user inputs.
- Removed access token logging in `examples/request-bedrijfspercelen-tvs.ts` to prevent sensitive information leakage.

## [1.0.1] - 2026-01-05

### Security

- Patch for CVE-2025-15284

## [1.0.0] - 2025-12-16

### Added

- First stable release
- Security policy
- Contribution guidelines
- Code of Conduct

### Security

- Patch for CVE-2025-65945

## [0.1.0] - 2025-12-01

### Added

- Initial release of `@nmi-agro/rvo-connector`.
- Basic client for RVO EDI-Crop webservices with ABA and TVS (eHerkenning) authentication.
- Support for `OpvragenBedrijfspercelen` service.
- Conversion of `OpvragenBedrijfspercelen` response to GeoJSON (WGS84) with GML parsing and coordinate transformation.
- Validation for PKIO Private Key format.
- Example scripts for ABA and TVS authentication.
- Detailed TSDoc documentation for public API.
- GitHub Actions workflow for npm package publishing on release.
- Comprehensive unit tests for GML to GeoJSON transformation and core client functionality.
