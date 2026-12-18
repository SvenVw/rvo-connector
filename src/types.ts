import type { FeatureCollection, Geometry } from "geojson"

/**
 * Configuration for TVS (OAuth 2.0 / eHerkenning) authentication.
 */
export interface RvoAuthTvsConfig {
  /** Client ID (e.g., from RVO portal). Typically your OIN or similar identifier. */
  clientId: string
  /** Redirect URI registered with RVO for the OAuth 2.0 callback. */
  redirectUri: string
  /**
   * Private key from the PKIoverheid certificate.
   * This must be the raw key content (PEM string). File paths are no longer supported for security reasons.
   * Used to sign the client assertion JWT.
   */
  pkioPrivateKey: string
  /** Optional override for the OAuth2 Authorize Endpoint. */
  authorizeEndpoint?: string
  /** Optional override for the OAuth2 Token Endpoint. */
  tokenEndpoint?: string
}

/**
 * Configuration for ABA (username/password) authentication.
 * Used primarily for legacy or specific service connections.
 */
export interface RvoAuthAbaConfig {
  /** The username for ABA authentication (often your OIN or organization ID). */
  username: string
  /** The password for ABA authentication. */
  password: string
}

/**
 * Main configuration options for the `RvoClient`.
 */
export interface RvoClientConfig {
  /**
   * Preferred authentication method.
   * - `'TVS'`: Uses OAuth 2.0 with eHerkenning (recommended for most modern services).
   * - `'ABA'`: Uses legacy Username/Password WS-Security.
   * @default 'TVS'
   */
  authMode?: "ABA" | "TVS"
  /**
   * Environment to connect to.
   * - `'acceptance'`: RVO Acceptance/Pre-production environment.
   * - `'production'`: RVO Production environment.
   * @default 'acceptance'
   */
  environment?: "production" | "acceptance"

  /**
   * ID of the Client (e.g., your organization's OIN or KVK number).
   * This is typically the OIN used for eHerkenning.
   *
   * @deprecated Use `tvs.clientId` instead. This root property will be removed in the next major version.
   */
  clientId?: string

  /**
   * Name of the Client (e.g., your organization's name).
   * This name is used to identify both the Issuer and Sender in the SOAP request envelope.
   */
  clientName: string

  /**
   * Configuration specific to TVS authentication.
   * Required if `authMode` is 'TVS'.
   */
  tvs?: RvoAuthTvsConfig
  /**
   * Configuration specific to ABA authentication.
   * Required if `authMode` is 'ABA'.
   */
  aba?: RvoAuthAbaConfig

  /**
   * Optional override for the EdiCrop webservice URL (TVS mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  ediCropUrl?: string
  /**
   * Optional override for the EdiCrop webservice URL (ABA mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  ediCropAbaUrl?: string
  /**
   * Optional override for the BMS DierenWS webservice URL (TVS mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  bmsDierenUrl?: string
  /**
   * Optional override for the BMS DierenWS webservice URL (ABA mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  bmsDierenAbaUrl?: string
  /**
   * Optional override for the BMS ReferentieWS webservice URL (TVS mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  bmsReferentieUrl?: string
  /**
   * Optional override for the BMS ReferentieWS webservice URL (ABA mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  bmsReferentieAbaUrl?: string
  /**
   * Optional override for the BMS MachtigingenWS webservice URL (TVS mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  bmsMachtigingenUrl?: string
  /**
   * Optional override for the BMS MachtigingenWS webservice URL (ABA mode).
   * If omitted, the default URL for the selected environment is used.
   * Use an `https://` URL: every request carries the credentials (token or username and password).
   */
  bmsMachtigingenAbaUrl?: string

  /**
   * Timeout in milliseconds for API requests (e.g., SOAP calls).
   * Set to 0 to disable timeout.
   * @default DEFAULT_REQUEST_TIMEOUT_MS (30000ms)
   */
  requestTimeoutMs?: number

  /**
   * Logs the SOAP XML sent to and/or received from RVO via `console.debug`.
   * The ABA password in the request XML is redacted in the log.
   * Note: logged XML may contain personal or farm data.
   * @default "none"
   */
  logXml?: "none" | "request" | "response" | "both"
}

/**
 * Options for the `opvragenBedrijfspercelen` (GetCropFields) service.
 */
export interface BedrijfspercelenOptions {
  /**
   * KvK number of the farm to query **on behalf of** (sent as `ThirdPartyFarmID`).
   *
   * Only provide this when the authenticated account (eHerkenning / ABA) requests data
   * for a *different* company than the one it belongs to, i.e. an advisor or
   * intermediary that holds a valid machtiging at RVO for this farm.
   *
   * Leave this `undefined` when a farmer requests data of their own farm. RVO derives
   * the farm from the authenticated identity. Sending your own KvK here results in
   * an `EDI009 – Toegang geweigerd` fault (see {@link RvoSoapFaultError}).
   */
  farmId?: string
  /**
   * Start date of the period to retrieve data for (YYYY-MM-DD).
   * @default 'Current Year-01-01'
   */
  periodBeginDate?: string
  /**
   * End date of the period to retrieve data for (YYYY-MM-DD).
   * @default 'Current Year+2-01-01'
   */
  periodEndDate?: string
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw JavaScript object parsed from the SOAP XML.
   * - `'geojson'`: Converts the response to a GeoJSON FeatureCollection (always projected to WGS84 / EPSG:4326).
   * @default 'xml'
   */
  outputFormat?: "xml" | "geojson"
  /**
   * If true, enriches the response by adding a `descriptiveValues` object
   * containing boolean mappings for "J"/"N" indicators and human-readable
   * labels for RVO codes (e.g. Grondsoort, GebruiksTitel).
   * @default false
   */
  enrichResponse?: boolean
}

/**
 * Properties of a Quality Indicator (KI).
 * Derived from `QualityIndicatorType` in RVO documentation.
 */
export interface QualityIndicator {
  /** Code of the indicator (e.g., KI004). Codelist: CL413. */
  IndicatorCode:
    | "KI001"
    | "KI002"
    | "KI003"
    | "KI004"
    | "KI005"
    | "KI2210"
    | "KI2030"
    | "KI2051"
    | "KI21020"
    | "KI111001"
  /** Severity of the indicator (i.e., FATAAL, FOUT, WAARSCHUWING, FOUT). Codelist: CL415. */
  SeverityCode: "FATAAL" | "FOUT" | "WAARSCHUWING" | "INFO"
  /** Description of the indicator. */
  Description: string
  /** GeoJSON geometry associated with the indicator (if any). Transformed from GML. */
  geometry?: Geometry
  /** Cause of the update/mutation (e.g., 'A' for Active/New, 'D' for Delete). Only present in mutation contexts. */
  QualityIndicatorCause?: string
  /** Cause of the update/mutation (MEST context). */
  MESTFieldQICause?: string
  /** Cause of the update/mutation (GLB context). */
  GLBFieldQICause?: string
  /** Cause of the update/mutation (Treatmentzone context). */
  ActivityCause?: string
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Properties of a Crop Field (Bedrijfsperceel).
 * These properties are extracted from the XML response and simplified.
 * Derived from `CropField` in RVO documentation.
 */
export interface CropFieldProperties {
  /** Unique identification of the parcel (e.g., RVO27378529CFD...). */
  CropFieldID: string
  /** Unique identification of the parcel known by a third party (optional). */
  ThirdPartyCropFieldID?: string
  /** Version number of the CropField (changes when properties change). */
  CropFieldVersion: string
  /** User-assigned name/designator for the field. */
  CropFieldDesignator: string
  /** Start date of the field's validity (YYYY-MM-DDTHH:mm:ss). */
  BeginDate: string
  /** End date of the field's validity (YYYY-MM-DDTHH:mm:ss). */
  EndDate?: string
  /** Country code (ISO 2 letter), usually 'NL'. */
  Country: string
  /** Crop Type Code (e.g., 247). Codelist: CL263 or CL411. */
  CropTypeCode: string | number
  /** Variety Code (optional). Codelist: CL232. */
  VarietyCode?: string | number
  /** Production Purpose Code (optional). Codelist: CL251. */
  CropProductionPurposeCode?: string | number
  /** Field Use Code (optional). Codelist: CL888. */
  FieldUseCode?: string | number
  /** Regulatory Soil Type Code (optional). Codelist: CL405. */
  RegulatorySoiltypeCode?: string | number
  /** Use Title Code (e.g., '01' for Eigen gebruik). Codelist: CL412. */
  UseTitleCode:
    | "01"
    | "02"
    | "03"
    | "04"
    | "07"
    | "09"
    | "10"
    | "11"
    | "12"
    | "13"
    | "14"
    | "61"
    | "62"
    | "63"
  /** Cause of the update/mutation (e.g., 'A', 'D'). Only present in mutation contexts. */
  CropFieldCause?: string
  /** List of quality indicators/warnings associated with this field. */
  QualityIndicatorType?: QualityIndicator[] | QualityIndicator
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Generic interface for the parsed XML response from Bedrijfspercelen service.
 * The structure depends on the SOAP response and how it was parsed by xml2js.
 */
export interface BedrijfspercelenXmlResponse {
  /** Dynamic keys representing the XML structure. */
  [key: string]: unknown
}

/**
 * GeoJSON output for Bedrijfspercelen.
 * A FeatureCollection where each feature represents a CropField.
 */
export type BedrijfspercelenGeoJSONResponse = FeatureCollection<Geometry, CropFieldProperties>

/**
 * Union type for the response of `opvragenBedrijfspercelen`.
 */
export type BedrijfspercelenResponse = BedrijfspercelenXmlResponse | BedrijfspercelenGeoJSONResponse

/**
 * Options for the `opvragenRegelingspercelenMest` service.
 */
export interface RegelingspercelenMestOptions {
  /**
   * KvK number of the farm to query **on behalf of** (sent as `ThirdPartyFarmID`).
   *
   * Only provide this when the authenticated account (eHerkenning / ABA) requests data
   * for a *different* company than the one it belongs to, i.e. an advisor or
   * intermediary that holds a valid machtiging at RVO for this farm.
   *
   * Leave this `undefined` when a farmer requests data of their own farm. RVO derives
   * the farm from the authenticated identity. Sending your own KvK here results in
   * an `EDI009 – Toegang geweigerd` fault (see {@link RvoSoapFaultError}).
   */
  farmId?: string
  /**
   * Start date of the period to retrieve data for (YYYY-MM-DD).
   */
  periodBeginDate?: string
  /**
   * End date of the period to retrieve data for (YYYY-MM-DD).
   */
  periodEndDate?: string
  /**
   * Mutation start date (YYYY-MM-DD [HH:mm:ss]).
   * If time is omitted, midnight (00:00:00) is used.
   * If provided, only fields mutated after this date are retrieved.
   */
  mutationStartDate?: string
  /**
   * KVK number (8 digits) of the mandated representative.
   */
  mandatedRepresentative?: string
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw JavaScript object parsed from the SOAP XML.
   * - `'geojson'`: Converts the response to a GeoJSON FeatureCollection.
   * @default 'xml'
   */
  outputFormat?: "xml" | "geojson"
  /**
   * If true, enriches the response by adding a `descriptiveValues` object
   * containing boolean mappings for "J"/"N" indicators and human-readable
   * labels for RVO codes (e.g. Grondsoort, GebruiksTitel).
   * @default false
   */
  enrichResponse?: boolean
}

/**
 * Details for previous (Voorteelt) or catch (Nateelt) crops in MEST context.
 */
export interface MestCropDetails {
  Grondbedekking: string
  Oppervlakte: string | number
  Inzaaidatum?: string
  descriptiveValues?: Record<string, any> | null
}

/**
 * Properties of a MEST Field (Regelingsperceel MEST).
 * Derived from `MESTField` in RVO documentation.
 */
export interface MestFieldProperties {
  /** Unique identification of the parcel (e.g. AGRONL...). */
  MESTFieldid: string
  /** Version number of the MEST field. */
  MESTFieldVersion: string
  /** Start date of the field's validity (YYYY-MM-DDTHH:mm:ss). */
  BeginDate: string
  /** End date of the field's validity (YYYY-MM-DDTHH:mm:ss). */
  EndDate?: string
  /** Date of the statement. */
  OpgaveDatum?: string
  /** User-assigned name/designator for the field. */
  Fielddesignator?: string
  /** Calculated area in hectares (4 decimals). */
  CalculatedArea?: string | number
  /** Proposed area in hectares. */
  VoorgesteldeOppervlakte?: string | number
  /** Declared area in hectares. */
  OpgegevenOppervlakte?: string | number
  /** Crop Type Code. Codelist: CL263 or CL411. */
  Grondbedekking?: string | number
  /** Use Title Code. Codelist: CL412. */
  GebruiksTitel?: string
  /** Regulatory Soil Type Code. Codelist: CL405. */
  Grondsoort?: string
  /** Natural land type code. */
  TypeGrond?: string
  /** Indicator for buffer strips. */
  IndBufferstrook?: "J" | "N"
  /** Surface area of buffer strips. */
  BufferstrookOppervlakte?: string | number
  /** Sampling date. */
  BemonsteringDatum?: string
  /** Sampling protocol code. */
  BemonsteringProtocol?: string
  /** Indicator for phosphate differentiation. */
  IndFosfaatdifferentiatie?: "J" | "N"
  /** PCA CL2 value. */
  PCACL2Waarde?: string | number
  /** Pal value from 2021 onwards. */
  PalWaardeVanaf2021?: string | number
  /** Indicator for catch crop (nateelt) as manure requirement. */
  IndNateeltMest?: string
  /** Cause of the update/mutation. */
  MESTFieldCause?: string
  /** Previous crop (Voorteelt) details. */
  Voorteelt?: MestCropDetails[] | MestCropDetails
  /** Catch crop (Nateelt) details. */
  Nateelt?: MestCropDetails[] | MestCropDetails
  /** Quality indicators for this field. */
  QualityIndicatorType?: QualityIndicator[] | QualityIndicator
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Generic interface for the parsed XML response from RegelingspercelenMest service.
 */
export interface RegelingspercelenMestXmlResponse {
  [key: string]: unknown
}

/**
 * GeoJSON output for RegelingspercelenMest.
 * A FeatureCollection where each feature represents a MestField.
 */
export type RegelingspercelenMestGeoJSONResponse = FeatureCollection<Geometry, MestFieldProperties>

/**
 * Union type for the response of `opvragenRegelingspercelenMest`.
 */
export type RegelingspercelenMestResponse =
  | RegelingspercelenMestXmlResponse
  | RegelingspercelenMestGeoJSONResponse

/**
 * Options for the `opvragenRegelingspercelenGLB` service.
 */
export interface RegelingspercelenGLBOptions {
  /**
   * KvK number of the farm to query **on behalf of** (sent as `ThirdPartyFarmID`).
   *
   * Only provide this when the authenticated account (eHerkenning / ABA) requests data
   * for a *different* company than the one it belongs to, i.e. an advisor or
   * intermediary that holds a valid machtiging at RVO for this farm.
   *
   * Leave this `undefined` when a farmer requests data of their own farm. RVO derives
   * the farm from the authenticated identity. Sending your own KvK here results in
   * an `EDI009 – Toegang geweigerd` fault (see {@link RvoSoapFaultError}).
   */
  farmId?: string
  /**
   * Start date of the period to retrieve data for (YYYY-MM-DD).
   */
  periodBeginDate?: string
  /**
   * End date of the period to retrieve data for (YYYY-MM-DD).
   */
  periodEndDate?: string
  /**
   * Mutation start date (YYYY-MM-DD [HH:mm:ss]).
   * If time is omitted, midnight (00:00:00) is used.
   * If provided, only fields mutated after this date are retrieved.
   */
  mutationStartDate?: string
  /**
   * KVK number (8 digits) of the mandated representative.
   */
  mandatedRepresentative?: string
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw JavaScript object parsed from the SOAP XML.
   * - `'geojson'`: Converts the response to a GeoJSON FeatureCollection.
   * @default 'xml'
   */
  outputFormat?: "xml" | "geojson"
  /**
   * If true, enriches the response by adding a `descriptiveValues` object
   * containing boolean mappings for "J"/"N" indicators and human-readable
   * labels for RVO codes.
   * @default false
   */
  enrichResponse?: boolean
}

/**
 * Properties of a GLB Field (Regelingsperceel nGLB).
 * Derived from `GLBField` in RVO documentation.
 */
export interface GLBFieldProperties {
  /** Unique identification of the parcel (e.g., AGRONL...). */
  GLBFieldid: string
  /** Version number of the GLB field. */
  GLBFieldVersion: string
  /** Start date of the field's validity (YYYY-MM-DDTHH:mm:ss). */
  BeginDate: string
  /** End date of the field's validity (YYYY-MM-DDTHH:mm:ss). */
  EndDate?: string
  /** User-assigned name/designator for the field. */
  Fielddesignator?: string
  /** Calculated area in hectares (4 decimals). */
  CalculatedArea?: string | number
  /** Proposed area in hectares. */
  VoorgesteldeOppervlakte?: string | number
  /** Declared area in hectares. */
  OpgegevenOppervlakte?: string | number
  /** Theoretical maximum subsidizable area. */
  SubsOppervlakteMax?: string | number
  /** ECO region/area code. */
  RegioGebiedsEcoCode?: string
  /** Ground cover code. Codelist: CL263. */
  Grondbedekking?: string
  /** Variety of the ground cover. */
  Grondbedekkingras?: string
  /** Use title code (e.g., '01' for Eigendom). Codelist: CL412. */
  GebruiksTitel?: string
  /** Biological production method code. */
  BiologischeProductiewijze?: string
  /** Agroforestry cultivation method code. */
  AgroforestryTeelmethode?: string
  /** Indicator for BISS scheme. */
  IndBiss?: "J" | "N"
  /** Indicator for ECO scheme. */
  IndEco?: "J" | "N"
  /** Indicator for Ecologically Sensitive Grassland. */
  IndEKGB?: "J" | "N"
  /** Indicator for ANLb overlap. */
  IndANLB?: "J" | "N"
  /** Indicator for Non-Productive Ground (NPG). */
  IndNpg?: "J" | "N"
  /** Indicator for Fallow land. */
  IndBraak?: "J" | "N"
  /** Indicator for significant hindrance. */
  IndNoemenswaardigeHinder?: "J" | "N"
  /** Indicator option for NPG. */
  IndNPGOptie?: string
  /** Indicator for managed ditch edge. */
  IndBeheerdeRand?: "J" | "N"
  /** Indicator for catch crop as manure requirement. */
  IndNateeltMest?: "J" | "N"
  /** Indicator for catch crop as NPG requirement. */
  IndNPGNateelt?: "J" | "N"
  /** Indicator for Coastal Plain Peat (GLMC2). */
  IndKustvlakteveen?: "J" | "N"
  /** Soil type code. */
  Grondsoort?: string
  /** Number of suggested trees. */
  BomenVoorgesteld?: string | number
  /** Number of trees for ECO scheme. */
  BomenOpgegevenEco?: string | number
  /** Number of trees for NPG scheme. */
  BomenOpgegevenNpg?: string | number
  /** Quantity of seed/planting material (kg/ha). */
  ZaaipootgoedHoeveelheid?: string | number
  /** Indicator for Broad Weather Insurance (BWV). */
  BredeWeersverzekering?: "J" | "N"
  /** Name/Code of the insurer. */
  VerzekeraarBwv?: string
  /** Indicator for buffer strips. */
  IndBufferstrook?: "J" | "N"
  /** Surface area of buffer strips. */
  BufferstrookOppervlakte?: string | number
  /** Indicator for previous crop (voorteelt). */
  IndVoorteelt?: "J" | "N"
  /** Indicator for catch crop (nateelt). */
  IndNateelt?: "J" | "N"
  /** Crop protection used for main crop. */
  GewasbeschermingHoofdteelt?: string
  /** Previous crop (Voorteelt) details. */
  Voorteelt?: GLBVoorteelt[] | GLBVoorteelt
  /** Catch crop (Nateelt) details. */
  Nateelt?: GLBNateelt[] | GLBNateelt
  /** Quality indicators for this field. */
  QualityIndicatorType?: QualityIndicator[] | QualityIndicator
  /** Tasks/Operations performed on this field. */
  Task?: GLBTask[] | GLBTask
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Previous crop (Voorteelt) of a GLB field.
 */
export interface GLBVoorteelt {
  /** Crop type code. Codelist: CL263. */
  Grondbedekking: string
  /** Area in hectares. */
  Oppervlakte: string | number
  /** Crop protection used for the previous crop. */
  GewasbeschermingVoorteelt?: string
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Catch crop (Nateelt) of a GLB field.
 */
export interface GLBNateelt {
  /** Crop type code. Codelist: CL263. */
  Grondbedekking: string
  /** Area in hectares. */
  Oppervlakte: string | number
  /** Sowing date code. */
  Inzaaidatum?: string
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Task performed on a GLB field.
 */
export interface GLBTask {
  TaskID: string
  Operation: GLBOperation[] | GLBOperation
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Operation within a GLB task.
 */
export interface GLBOperation {
  OperationID: string
  TreatmentZone: GLBTreatmentzone[] | GLBTreatmentzone
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Treatment zone for a GLB operation.
 */
export interface GLBTreatmentzone {
  TreatmentZoneID: string
  TreatmentZoneIDVersion: string
  ActivityCode: string
  DatumStart?: string
  DatumGerealiseerd?: string
  BeginDate: string
  EndDate?: string
  Area: string | number
  /** GeoJSON geometry of the treatment zone. Transformed from the GML `Border`. */
  geometry?: Geometry
  DeviationReason?: string
  ActivityCause?: string
  QualityIndicator?: QualityIndicator[] | QualityIndicator
  /** Descriptive labels for codes and indicators. Only present if `enrichResponse` is true. */
  descriptiveValues?: Record<string, any> | null
}

/**
 * Generic interface for the parsed XML response from RegelingspercelenGLB service.
 */
export interface RegelingspercelenGLBXmlResponse {
  [key: string]: unknown
}

/**
 * GeoJSON output for RegelingspercelenGLB.
 * A FeatureCollection where each feature represents a GLBField.
 */
export type RegelingspercelenGLBGeoJSONResponse = FeatureCollection<Geometry, GLBFieldProperties>

/**
 * Union type for the response of `opvragenRegelingspercelenGLB`.
 */
export type RegelingspercelenGLBResponse =
  | RegelingspercelenGLBXmlResponse
  | RegelingspercelenGLBGeoJSONResponse

/**
 * Response from the RVO OAuth 2.0 Token Endpoint.
 */
export interface RvoTokenResponse {
  /**
   * The OAuth 2.0 access token.
   * This token must be included in the Authorization header of SOAP requests.
   */
  access_token: string
  /**
   * The token type (usually "Bearer").
   */
  token_type: string
  /**
   * Token expiration time in seconds.
   */
  expires_in: number
  /**
   * The refresh token (if provided by RVO).
   * Note: Not all flows or environments provide a refresh token.
   */
  refresh_token?: string
  /**
   * Scopes actually granted by the token.
   */
  scope?: string
  /**
   * Additional properties from the token response.
   */
  [key: string]: unknown
}

// --- BMS / I&R DierenWS ---

/**
 * A "J" (ja) / "N" (nee) indicator as used by the I&R webservices (domain `IRD_IND_JA_NEE`).
 */
export type IenrJaNee = "J" | "N"

/**
 * Options for the `raadplegenDieren` SOAP service (BMS/I&R DierenWS, "Raadplegen Dieren").
 *
 * Field names follow `dieren_v3_0.xsd`. All dates use the I&R format `DD-MM-YYYY`.
 * See Berichtenboek I&R 3.0.7, chapter 6, for the full selection criteria.
 */
export interface RaadplegenDierenOptions {
  /**
   * Diersoort code (see "Raadplegen Diersoorten"), e.g. `"1"` for rund.
   * Required unless `selDierLevensnummer` or `selDierOorspronkelijkeID` is given (otherwise RVO
   * returns IRD-00367).
   */
  selDierSoort?: string
  /** (Alias) land code or ISO number code of the animal, e.g. `"NL"` or `"528"`. */
  selDierLandcode?: string
  /**
   * Levensnummer of the animal (max. 15 characters). May contain the land code on the left,
   * e.g. `"NL12345789012"`. Cannot be combined with `selDierWerknummer`/`selDierWerknummerHoog`.
   */
  selDierLevensnummer?: string
  /**
   * Relatienummer of the houder (farmer) responsible for `selMeldingeenheid` (required). Not your
   * own relatienummer as gemachtigde: the user must be this houder or hold a machtiging from it.
   * Otherwise RVO returns IRD-00269 (not a houder with a UBN) or IRD-00213 (no machtiging).
   */
  selRelatienummerHouder: string
  /** Meldingeenheid (UBN) to query (required). */
  selMeldingeenheid: string
  /** Original (foreign) identification of the animal. Only `selDierSoort` is used next to it. */
  selDierOorspronkelijkeID?: string
  /**
   * Start of the period (`DD-MM-YYYY`) in which the animal is (or was) present on the
   * meldingeenheid. Defaults to the system date at RVO.
   */
  selPeilDatum?: string
  /** End of the period (`DD-MM-YYYY`). Defaults to the system date at RVO. */
  selPeilDatumHoog?: string
  /** Lower bound of the werknummer range. */
  selDierWerknummer?: string
  /** Upper bound of the werknummer range. */
  selDierWerknummerHoog?: string
  /** Land code of the mother. Required with `selMoederLevensnummer`. */
  selMoederLandcode?: string
  /** Levensnummer of the mother. Only for diersoort rund. */
  selMoederLevensnummer?: string
  /** Lower bound of the birth date range (`DD-MM-YYYY`). */
  selGeboorteDatumLaag?: string
  /** Upper bound of the birth date range (`DD-MM-YYYY`). */
  selGeboorteDatumHoog?: string
  /** Sex of the animal (domain `IRD_IND_GESLACHT`), e.g. `"V"` or `"M"`. */
  selDierGeslacht?: string
  /** Only return animals with a flag of this vlagsoort (see "Raadplegen Vlagsoorten"). */
  selVlagsoortCodeReden?: string
  /** `"J"` skips animals with the flag given in `selVlagsoortCodeReden`. */
  indDierMetVlagOverslaan?: IenrJaNee
  /**
   * Request remarks on export/food chain suitability (rund, schaap, geit):
   * `"EXP"`, `"AAN"`, `"AFV"` or `"SLA"`.
   */
  indExportwaardigheid?: string
  /** Filter on an exportwaardigheid remark code; wildcards (`*`) allowed, `"S"`/`"F"` limit to slacht/fok. */
  selCodeExportwaardigheid?: string
  /** Maximum number of animals to return. RVO stops and returns a warning when more are found. */
  aantal?: number
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw SOAP XML response as a string.
   * - `'json'`: Returns a cleaned {@link RaadplegenDierenJsonResponse}.
   * - omitted: Returns the parsed xml2js object.
   */
  outputFormat?: "xml" | "json"
  /**
   * If true (only with `outputFormat: 'json'`), adds a `descriptiveValues` object with labels
   * for diersoort, geslacht, haarkleur, land code and reden einde codes, and booleans for J/N
   * indicators.
   *
   * The labels come from the current I&R ReferentieWS code lists, requested in parallel with
   * the main request and cached for the lifetime of the client. If they cannot be loaded, the
   * built-in diersoort and geslacht labels are used and a warning is logged; the next attempt
   * follows after 5 minutes. `ind*` fields only get a boolean when the value is `J` or `N`.
   * @default false
   */
  enrichResponse?: boolean
}

/**
 * Options for the `raadplegenDierDetails` SOAP service
 * (BMS/I&R DierenWS, "Raadplegen Dier- en merkdetails").
 *
 * At least one of `selDierLevensnummer`, `selDierWerknummer` or
 * `selNummerGezondheidscertificaat` is required. Non-public data is only returned when
 * `selRelatienummerHouder` is a (former) houder of the animal for which the user is authorised.
 *
 * Empty `indVerblijfplaatsen`, `indVlaggen` and `indNakomelingen` count as `"J"`. Without
 * `selRelatienummerHouder`, set `indNakomelingen: "N"`, otherwise RVO returns IRD-01546.
 * `indNakomelingen: "J"` also needs `indVerblijfplaatsen` or `indVlaggen` set to `"J"` (or
 * empty): with both `"N"`, RVO answers IRD-01368 ("Het moederdier valt op de datum niet onder
 * verzorging van de houder"), even for a cow that is on the UBN (seen on acceptance, not
 * documented). See Berichtenboek I&R 3.0.7, chapter 6.
 */
export interface RaadplegenDierDetailsOptions {
  /**
   * Relatienummer of the houder (farmer), not your own relatienummer as gemachtigde. Required to
   * receive non-public data and with `selMeldingeenheid` (then the houder responsible for it).
   * See {@link RaadplegenDierenOptions.selRelatienummerHouder} for the errors.
   */
  selRelatienummerHouder?: string
  /** Meldingeenheid (UBN). Required with `selDierWerknummer` or `selNummerGezondheidscertificaat`. */
  selMeldingeenheid?: string
  /** (Alias) land code or ISO number code of the animal, e.g. `"NL"` or `"528"`. */
  selDierLandcode?: string
  /** Levensnummer of the animal (max. 15 characters, may start with the land code). */
  selDierLevensnummer?: string
  /** Werknummer of the animal on `selMeldingeenheid`. */
  selDierWerknummer?: string
  /** Diersoort code (see "Raadplegen Diersoorten"). */
  selDierSoort?: string
  /** Number of a gezondheidscertificaat (import/export, BOVEX). */
  selNummerGezondheidscertificaat?: string
  /** `"J"` includes the verblijfplaatsen (default `J` when empty). */
  indVerblijfplaatsen?: IenrJaNee
  /** `"J"` includes foreign stays (default `N`). */
  indBuitenlandseVerblijven?: IenrJaNee
  /** `"J"` includes flags (vlaggen) (default `J` when empty). */
  indVlaggen?: IenrJaNee
  /**
   * `"J"` includes offspring (nakomelingen) (default `J` when empty; requires
   * `selRelatienummerHouder`). Also set `indVerblijfplaatsen` or `indVlaggen` to `"J"`: with
   * both `"N"`, RVO answers IRD-01368.
   */
  indNakomelingen?: IenrJaNee
  /** `"J"` includes passport data (default `N`). */
  indPaspoorten?: IenrJaNee
  /** `"J"` includes all marks (merken) incl. replaced and alias marks (default `N`). */
  indMerken?: IenrJaNee
  /** `"J"` includes registrations and instances (default `N`). */
  indRegistratiesEnInstanties?: IenrJaNee
  /** Not used anymore by RVO since berichtenboek 2.7.0 (always treated as `"N"`). */
  indAndereDatabases?: IenrJaNee
  /** Request exportwaardigheid remarks: `"EXP"`, `"AAN"`, `"AFV"` or `"SLA"`. */
  indExportwaardigheid?: string
  /** Filter on an exportwaardigheid remark code; wildcards (`*`) allowed. */
  selCodeExportwaardigheid?: string
  /** Maximum number of animals to return when the selection is not unique. */
  aantal?: number
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw SOAP XML response as a string.
   * - `'json'`: Returns a cleaned {@link RaadplegenDierDetailsJsonResponse}.
   * - omitted: Returns the parsed xml2js object.
   */
  outputFormat?: "xml" | "json"
  /**
   * If true (only with `outputFormat: 'json'`), adds a `descriptiveValues` object with labels
   * for diersoort, geslacht, haarkleur, land code and reden einde codes, and booleans for J/N
   * indicators.
   *
   * The labels come from the current I&R ReferentieWS code lists, requested in parallel with
   * the main request and cached for the lifetime of the client. If they cannot be loaded, the
   * built-in diersoort and geslacht labels are used and a warning is logged; the next attempt
   * follows after 5 minutes. `ind*` fields only get a boolean when the value is `J` or `N`.
   * @default false
   */
  enrichResponse?: boolean
}

/**
 * A text value in a cleaned DierenWS response. Elements sent as `xsi:nil="true"` become `null`.
 */
export type IenrValue = string | null

/**
 * Human-readable values added by `enrichResponse`: labels for code fields and
 * booleans for J/N indicators, keyed by the original field name.
 */
export type IenrDescriptiveValues = Record<string, string | boolean | null>

/** Fields shared by all cleaned DierenWS records. */
export interface IenrRecord {
  /** Only present if `enrichResponse` is true and a field could be described. */
  descriptiveValues?: IenrDescriptiveValues
  /** Fields not described in `dieren_v3_0.xsd` are kept as returned. */
  [field: string]: unknown
}

/** Additional check result in a `verwerkingsresultaat` (Berichtenboek I&R §11.2). */
export interface IenrControleResultaat extends IenrRecord {
  foutcode?: IenrValue
  foutmelding?: IenrValue
  soortFoutIndicator?: IenrValue
}

/** Remark in a `verwerkingsresultaat` (Berichtenboek I&R §11.2). */
export interface IenrOpmerking extends IenrRecord {
  soortOpmerking?: IenrValue
  codeOpmerking?: IenrValue
  tekstOpmerking?: IenrValue
}

/**
 * Processing result returned with every I&R response (Berichtenboek I&R §11.2).
 * `succesIndicator` is `"J"` or `"N"`; `soortFoutIndicator` `"F"` is a blocking error,
 * `"W"` a warning.
 */
export interface IenrVerwerkingsresultaat extends IenrRecord {
  foutcode?: IenrValue
  foutmelding?: IenrValue
  soortFoutIndicator?: IenrValue
  succesIndicator?: IenrValue
  overigeControleResultaten: IenrControleResultaat[]
  opmerkingen: IenrOpmerking[]
}

/** Exportwaardigheid remark of an animal. */
export interface IenrOpmerkingExportwaardigheid extends IenrRecord {
  codeExportwaardigheid?: IenrValue
  maatregelCode?: IenrValue
}

/** An animal in the `raadplegenDieren` response (`dierenType` in `dieren_v3_0.xsd`). */
export interface IenrDier extends IenrRecord {
  dierLandcode?: IenrValue
  dierLevensnummer?: IenrValue
  dierWerknummer?: IenrValue
  moederLandcode?: IenrValue
  moederLevensnummer?: IenrValue
  dierSoort?: IenrValue
  /** Birth date (`DD-MM-YYYY`). */
  geboorteDatum?: IenrValue
  dierHaarkleur?: IenrValue
  dierGeslacht?: IenrValue
  naam?: IenrValue
  aantalEnkelExportwaardigheid?: IenrValue
  aantalDubbelExportwaardigheid?: IenrValue
  dierLandcodeAlias?: IenrValue
  dierLevensnummerAlias?: IenrValue
  dierWerknummerAlias?: IenrValue
  /** Stay on the queried meldingeenheid (dates `DD-MM-YYYY`). */
  dierVerblijfplaats?: (IenrRecord & { datumIngang?: IenrValue; datumEinde?: IenrValue }) | null
  opmerkingenExportwaardigheid: IenrOpmerkingExportwaardigheid[]
}

/**
 * Cleaned JSON response of `raadplegenDieren` (`outputFormat: 'json'`).
 * Contains the echoed selection fields, the `verwerkingsresultaat` and the list of animals.
 */
export interface RaadplegenDierenJsonResponse extends IenrRecord {
  requestID?: IenrValue
  verwerkingsresultaat?: IenrVerwerkingsresultaat
  dieren: IenrDier[]
}

/** Animal details (`dierDetailsType` in `dieren_v3_0.xsd`). Dates are `DD-MM-YYYY`. */
export interface IenrDierDetails extends IenrRecord {
  dierLandcode?: IenrValue
  dierLevensnummer?: IenrValue
  dierWerknummer?: IenrValue
  dierSoort?: IenrValue
  dierCategorie?: IenrValue
  geboorteDatum?: IenrValue
  importDatum?: IenrValue
  merkDatumAanbrenging?: IenrValue
  dierHaarkleur?: IenrValue
  dierGeslacht?: IenrValue
  dierOorspronkelijkeIdentificatie?: IenrValue
  dierHerkomstLandcode?: IenrValue
  dierOorsprongLandcode?: IenrValue
  dierKalfdatum?: IenrValue
  dierPremiestatus?: IenrValue
  dierEinddatum?: IenrValue
  dierRedenEinde?: IenrValue
  moederLandcode?: IenrValue
  moederLevensnummer?: IenrValue
  moederWerknummer?: IenrValue
  moederGeboorteDatum?: IenrValue
  moederGeslacht?: IenrValue
  moederHaarkleur?: IenrValue
  aantalEnkelExportwaardigheid?: IenrValue
  aantalDubbelExportwaardigheid?: IenrValue
  brondatabase?: IenrValue
  dierAliasLandcode?: IenrValue
  dierAliasLevensnummer?: IenrValue
  dierAliasWerknummer?: IenrValue
  dierTijdelijkLandcode?: IenrValue
  dierTijdelijkLevensnummer?: IenrValue
  dierTijdelijkWerknummer?: IenrValue
  dierVervangenLandcode?: IenrValue
  dierVervangenLevensnummer?: IenrValue
  dierVervangenWerknummer?: IenrValue
  datumLaatsteMutatieDierkenmerken?: IenrValue
  paspoortIdIRD?: IenrValue
}

/** A stay (verblijfplaats) of the animal on a meldingeenheid. */
export interface IenrDierVerblijfplaats extends IenrRecord {
  meldingeenheid?: IenrValue
  typeBedrijfsvestiging?: IenrValue
  productiedoel?: IenrValue
  aanvoerDatumME?: IenrValue
  afvoerDatumME?: IenrValue
  registratienummerInrichting?: IenrValue
  adresOmsME?: IenrValue
  postcodeOmsME?: IenrValue
  woonplaatsME?: IenrValue
  telefoonME?: IenrValue
  contactGegevensOverig?: IenrValue
  naam?: IenrValue
}

/** A stay of the animal abroad. */
export interface IenrDierBuitenlandsVerblijf extends IenrRecord {
  buitenlandVerblijfDatumIngang?: IenrValue
  buitenlandcodePaspoort?: IenrValue
  buitenlandBedrijfsidentificatie?: IenrValue
}

/** A flag (vlag) on the animal. */
export interface IenrDierVlag extends IenrRecord {
  vlagsoort?: IenrValue
  maatregelCode?: IenrValue
  maatregel?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
}

/** Offspring (nakomeling) of the animal. */
export interface IenrDierNakomeling extends IenrRecord {
  dierLandcode?: IenrValue
  dierLevensnummer?: IenrValue
  dierWerknummer?: IenrValue
  dierSoort?: IenrValue
  geboorteDatum?: IenrValue
  dierGeslacht?: IenrValue
  dierHaarkleur?: IenrValue
  meldingeenheidGeboorte?: IenrValue
  aantalDoodGeboren?: IenrValue
}

/** A passport order parameter. */
export interface IenrPaspoortGegeven extends IenrRecord {
  orderParameterCode?: IenrValue
  orderParameterOmschrijving?: IenrValue
  orderParameterWaarde?: IenrValue
}

/** A mark (merk) of the animal, incl. replaced and alias marks. */
export interface IenrMerkGegeven extends IenrRecord {
  codeMerknummersysteem?: IenrValue
  dierLandcode?: IenrValue
  dierLevensnummer?: IenrValue
  merkDatumAanleidingAanbrenging?: IenrValue
  merkDatumAanbrenging?: IenrValue
  dierAliasLandcode?: IenrValue
  dierAliasLevensnummer?: IenrValue
  merkVervangingslijn?: IenrValue
  merkInGebruik?: IenrValue
  redenBlokkade?: IenrValue
}

/** A registration or instance (portal) involved with the animal. */
export interface IenrRegistratieEnInstantie extends IenrRecord {
  gebeurtenisDatum?: IenrValue
  berichtDatum?: IenrValue
  berichttype?: IenrValue
  meldingeenheidInstantie?: IenrValue
  typeBedrijfsvestiging?: IenrValue
  registratienummerInrichting?: IenrValue
  adresOmsME?: IenrValue
  postcodeOmsME?: IenrValue
  woonplaatsME?: IenrValue
  telefoonME?: IenrValue
  contactGegevensOverig?: IenrValue
  naam?: IenrValue
}

/** The detail lists returned for an animal. All lists are always arrays (possibly empty). */
export interface IenrDierDetailLijsten {
  dierDetailsVerblijfplaatsen: IenrDierVerblijfplaats[]
  dierBuitenlandseVerblijven: IenrDierBuitenlandsVerblijf[]
  dierVlaggen: IenrDierVlag[]
  dierNakomelingen: IenrDierNakomeling[]
  opmerkingenExportwaardigheid: IenrOpmerkingExportwaardigheid[]
  paspoortGegevens: IenrPaspoortGegeven[]
  merkGegevens: IenrMerkGegeven[]
  registratiesEnInstanties: IenrRegistratieEnInstantie[]
}

/** Another animal found by a non-unique `raadplegenDierDetails` selection. */
export interface IenrOverigDier extends IenrRecord, IenrDierDetailLijsten {
  dierDetails?: IenrDierDetails
}

/**
 * Cleaned JSON response of `raadplegenDierDetails` (`outputFormat: 'json'`).
 * When more than one animal matches, the others are listed in `overigeDieren`.
 */
export interface RaadplegenDierDetailsJsonResponse extends IenrRecord, IenrDierDetailLijsten {
  requestID?: IenrValue
  verwerkingsresultaat?: IenrVerwerkingsresultaat
  dierDetails?: IenrDierDetails
  overigeDieren: IenrOverigDier[]
}

/**
 * Parsed xml2js object of a DierenWS response (returned when `outputFormat` is omitted).
 */
export interface IenrXmlResponse {
  /** Dynamic keys representing the XML structure. */
  [key: string]: unknown
}

/**
 * Response of `raadplegenDieren`: the raw XML string (`'xml'`), the parsed xml2js object
 * (no `outputFormat`) or the cleaned JSON (`'json'`).
 */
export type RaadplegenDierenResponse = string | IenrXmlResponse | RaadplegenDierenJsonResponse

/**
 * Response of `raadplegenDierDetails`: the raw XML string (`'xml'`), the parsed xml2js object
 * (no `outputFormat`) or the cleaned JSON (`'json'`).
 */
export type RaadplegenDierDetailsResponse =
  | string
  | IenrXmlResponse
  | RaadplegenDierDetailsJsonResponse

// --- BMS / I&R ReferentieWS ---

/**
 * Output options of the ReferentieWS services (BMS/I&R ReferentieWS, "Raadplegen <referentietabel>").
 */
export interface IenrReferentieOptions {
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw SOAP XML response as a string.
   * - `'json'`: Returns the cleaned JSON response, with the list always as an array.
   * - omitted: Returns the parsed xml2js object.
   */
  outputFormat?: "xml" | "json"
}

/** Options for the `raadplegenDomeinen` SOAP service (BMS/I&R ReferentieWS, "Raadplegen Domeinen"). */
export interface RaadplegenDomeinenOptions extends IenrReferentieOptions {
  /**
   * The domain to query, e.g. `"IRD_IND_GESLACHT"` or `"IRD_CODE_REDEN_EINDE_DIR"`.
   * See Berichtenboek I&R 3.0.7, chapter 10, for the list of `IRD_` domains.
   */
  selDomeincode: string
}

/** A haarkleur (coat colour) code (`haarkleurenType` in `referentie_v3_0.xsd`). Dates are `DD-MM-YYYY`. */
export interface IenrHaarkleur extends IenrRecord {
  code?: IenrValue
  omschrijving?: IenrValue
  /** Diersoort the colour applies to, e.g. `"1"` (rund) or `"7"` (paardachtigen). */
  dierSoort?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
}

/** A land (`landenType` in `referentie_v3_0.xsd`). Dates are `DD-MM-YYYY`. */
export interface IenrLand extends IenrRecord {
  code?: IenrValue
  naam?: IenrValue
  /** Land code this code is an alias of, e.g. `"EL"` for `"GR"`. */
  aliasVoorLandcode?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
}

/** A productiedoel registrable for a diersoort. Dates are `DD-MM-YYYY`. */
export interface IenrDiersoortProductiedoel extends IenrRecord {
  productiedoel?: IenrValue
  typeBedrijfsVestiging?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
}

/** A diersoort (`diersoortenType` in `referentie_v3_0.xsd`). Dates are `DD-MM-YYYY`. */
export interface IenrDiersoort extends IenrRecord {
  code?: IenrValue
  naam?: IenrValue
  codeMerknummersysteem?: IenrValue
  codeGroepsdiersoort?: IenrValue
  codeGroepsdiersoortLocatiebeheer?: IenrValue
  /** `"J"` if the diersoort is meldbaar. */
  indMelding?: IenrValue
  indProductiedoelMeervoudig?: IenrValue
  indGegevenslevering?: IenrValue
  indBeheerder?: IenrValue
  /**
   * How stallen are registered for this diersoort: a code from domain `IRD_IND_STAL`, not J/N
   * (the XSD types it `jaNeeIndicatorType`, which only limits it to one character).
   * Values returned by RVO: `"1"` stal and stalkenmerken, `"2"` only the gebouwcode (required),
   * `"3"` only the gebouwcode (optional). Use `raadplegenDomeinen({ selDomeincode: "IRD_IND_STAL" })`
   * for the current labels.
   */
  indStal?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
  diersoortProductiedoel: IenrDiersoortProductiedoel[]
  /** Meldbare child diersoorten of this (parent) diersoort. */
  childDiersoortenMeldbaar: (IenrRecord & { diersoort?: IenrValue })[]
}

/** A code of a domain (`domeinType` in `referentie_v3_0.xsd`). Dates are `DD-MM-YYYY`. */
export interface IenrDomein extends IenrRecord {
  code?: IenrValue
  omschrijving?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
  dierSoort?: IenrValue
  aliasVoorLandcode?: IenrValue
}

/** Cleaned JSON response of `raadplegenHaarkleuren` (`outputFormat: 'json'`). */
export interface RaadplegenHaarkleurenJsonResponse extends IenrRecord {
  requestID?: IenrValue
  haarkleur: IenrHaarkleur[]
}

/** Cleaned JSON response of `raadplegenLanden` (`outputFormat: 'json'`). */
export interface RaadplegenLandenJsonResponse extends IenrRecord {
  requestID?: IenrValue
  land: IenrLand[]
}

/** Cleaned JSON response of `raadplegenDiersoorten` (`outputFormat: 'json'`). */
export interface RaadplegenDiersoortenJsonResponse extends IenrRecord {
  requestID?: IenrValue
  diersoorten: IenrDiersoort[]
}

/** Cleaned JSON response of `raadplegenDomeinen` (`outputFormat: 'json'`). */
export interface RaadplegenDomeinenJsonResponse extends IenrRecord {
  requestID?: IenrValue
  selDomeincode?: IenrValue
  domein: IenrDomein[]
}

/**
 * Response of a ReferentieWS service: the raw XML string (`'xml'`), the parsed xml2js object
 * (no `outputFormat`) or the cleaned JSON (`'json'`).
 */
export type IenrReferentieResponse<TJson> = string | IenrXmlResponse | TJson

// --- BMS / I&R MachtigingenWS ---

/**
 * Options for the `rdplnHoudersWaarvoorGemachtigd` SOAP service
 * (BMS/I&R MachtigingenWS, "Raadplegen Houders waarvoor Gemachtigd").
 *
 * Returns the houders (farmers) that authorised the user. Without selection criteria, all of
 * them are returned. Use `selHouderIdAlternatief` with `selHouderIdAlternatiefType: "UBN"` to
 * find the relatienummer of the houder of a UBN, as needed for `selRelatienummerHouder` in
 * DierenWS. See Berichtenboek I&R 3.0.7, chapter 7.
 */
export interface RdplnHoudersWaarvoorGemachtigdOptions {
  /** Name of the houder (max. 70 characters). */
  selNaamHouder?: string
  /** Plaatsnaam of the houder. */
  selPlaatsnaamHouder?: string
  /** Digits of the postcode of the houder, e.g. `"6708"`. */
  selPostcodePlaatscodeHouder?: string
  /** Letters of the postcode of the houder, e.g. `"PW"`. */
  selPostcodeLettercodeHouder?: string
  /** Huisnummer of the houder. */
  selHuisnummerHouder?: string
  /** Relatienummer of the houder. */
  selRelatienummerHouder?: string
  /** A UBN or KvK number instead of the relatienummer; set `selHouderIdAlternatiefType` with it. */
  selHouderIdAlternatief?: string
  /** What `selHouderIdAlternatief` holds: `"UBN"` or `"KVK"`. */
  selHouderIdAlternatiefType?: "UBN" | "KVK"
  /** Maximum number of houders to return. RVO stops and returns a warning when more are found. */
  aantal?: number
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw SOAP XML response as a string.
   * - `'json'`: Returns a cleaned {@link RdplnHoudersWaarvoorGemachtigdJsonResponse}.
   * - omitted: Returns the parsed xml2js object.
   */
  outputFormat?: "xml" | "json"
}

/** Agreement (overeenkomst) a machtiging is based on. Dates are `DD-MM-YYYY`. */
export interface IenrOvereenkomst extends IenrRecord {
  code?: IenrValue
  korteOmschrijving?: IenrValue
  beginDatum?: IenrValue
  eindDatum?: IenrValue
}

/** A machtiging of a houder. Dates are `DD-MM-YYYY`. */
export interface IenrMachtiging extends IenrRecord {
  /**
   * Type of machtiging (domain `IRD_TYPE_MTG`): `"M"` meldingen, `"O"` (oor)merken,
   * `"I"` aanvragen informatieproducten, `"G"` toestemming gegevenslevering.
   */
  typeMachtiging?: IenrValue
  beginDatum?: IenrValue
  eindDatum?: IenrValue
  overeenkomst?: IenrOvereenkomst | null
}

/**
 * A houder for which the user is authorised (`houdergegevensType` in `machtigingen_v3_0.xsd`).
 * Contains the name and address of the houder: personal data for sole traders, so only keep
 * what you need.
 */
export interface IenrHoudergegevens extends IenrRecord {
  /** Relatienummer of the houder, to use as `selRelatienummerHouder` in DierenWS. */
  relatienummerHouder?: IenrValue
  naam?: IenrValue
  adresOms?: IenrValue
  postcodeOms?: IenrValue
  plaatsnaam?: IenrValue
  kvknummerHouder?: IenrValue
  machtigingen: IenrMachtiging[]
}

/** Cleaned JSON response of `rdplnHoudersWaarvoorGemachtigd` (`outputFormat: 'json'`). */
export interface RdplnHoudersWaarvoorGemachtigdJsonResponse extends IenrRecord {
  requestID?: IenrValue
  verwerkingsresultaat?: IenrVerwerkingsresultaat
  /** The houders found; empty if none match. */
  houdergegevens: IenrHoudergegevens[]
}

/**
 * Response of `rdplnHoudersWaarvoorGemachtigd`: the raw XML string (`'xml'`), the parsed xml2js
 * object (no `outputFormat`) or the cleaned JSON (`'json'`).
 */
export type RdplnHoudersWaarvoorGemachtigdResponse =
  | string
  | IenrXmlResponse
  | RdplnHoudersWaarvoorGemachtigdJsonResponse

/**
 * Options for the `rdplgnMEUBNWaarvoorGemachtigd` SOAP service
 * (BMS/I&R MachtigingenWS, "Raadplegen Meldingeenheden (waarvoor Gemachtigd)").
 *
 * Returns meldingeenheden (UBNs) with their houder and diersoorten. Use it to find the UBNs,
 * relatienummer and diersoorten of a houder from a KvK number, as DierenWS needs them:
 * `{ selHouderIdAlternatief: kvk, selHouderIdAlternatiefType: "KVK" }`.
 *
 * Non-public data (houder, stal and beheerder data) is only returned for the houder itself and
 * gemachtigden. Other users can only search on one location (a UBN, or postcode/huisnummer) and
 * get the public data. Other searches give an error that the user is not authorised.
 * See Berichtenboek I&R 3.0.7, chapter 7.
 */
export interface RdplgnMEUBNWaarvoorGemachtigdOptions {
  /** Relatienummer of the houder. */
  selRelatienummerHouder?: string
  /** A KvK number, UBN or another registration number instead of the relatienummer; set `selHouderIdAlternatiefType` with it. */
  selHouderIdAlternatief?: string
  /**
   * What `selHouderIdAlternatief` holds: `"KVK"`, `"UBN"` or a code from domain
   * `IRM_TYPE_REGISTRATIENUMMER_VBD`, e.g. `"DIG"` (diergeneeskunderegister).
   */
  selHouderIdAlternatiefType?: string
  /** Name of the houder. Not supported by RVO (Berichtenboek I&R 3.0.7). */
  selNaamHouder?: string
  /** Meldingeenheid (UBN). */
  selMeldingeenheid?: string
  /** Digits of the postcode of the meldingeenheid, e.g. `"6708"`. Requires `selHuisnummerME` for one location. */
  selPostcodePlaatscodeME?: string
  /** Letters of the postcode of the meldingeenheid, e.g. `"PW"`. */
  selPostcodeLettercodeME?: string
  /** Huisnummer of the meldingeenheid. */
  selHuisnummerME?: string
  /** Plaatsnaam of the meldingeenheid; a wildcard is added from 6 characters. */
  selPlaatsnaamME?: string
  /** Type of bedrijfsvestiging (domain `IRM_TYPE_BEDRIJFSVESTIGING_BVG`); `"PA"` searches the chipperregister. */
  selTypeBedrijfsvestiging?: string
  /** Only meldingeenheden with (one of) these diersoorten, e.g. `"1"` or `["1", "3"]`. */
  selDierSoort?: string | string[]
  /** Start of the period (`DD-MM-YYYY`) for the diersoorten, stal and beheerder data. Defaults to the system date. */
  selPeildatum?: string
  /** End of the period (`DD-MM-YYYY`). Defaults to the system date. */
  selPeildatumHoog?: string
  /** `"J"` includes the stalgegevens. */
  indStalGegevens?: IenrJaNee
  /** `"J"` includes the beheerdergegevens. */
  indBeheerderGegevens?: IenrJaNee
  /** `"J"` includes the betrokken houders (deelnemers), for the chipperregister. */
  indDeelnemerGegevens?: IenrJaNee
  /** `"J"` for organisations with a public task. */
  indPubliekeTaak?: IenrJaNee
  /** Maximum number of meldingeenheden to return. RVO stops and returns a warning when more are found. */
  aantal?: number
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw SOAP XML response as a string.
   * - `'json'`: Returns a cleaned {@link RdplgnMEUBNWaarvoorGemachtigdJsonResponse}.
   * - omitted: Returns the parsed xml2js object.
   */
  outputFormat?: "xml" | "json"
}

/** A diersoort registered on a meldingeenheid. Dates are `DD-MM-YYYY`. */
export interface IenrDiersoortgegevens extends IenrRecord {
  meldingeenheidProductiedoelId?: IenrValue
  /** Diersoort code, to use as `selDierSoort` in DierenWS. */
  dierSoort?: IenrValue
  productiedoel?: IenrValue
  registratienummerInrichting?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
}

/** Stalkenmerken of a stal. Dates are `DD-MM-YYYY`. */
export interface IenrStalkenmerk extends IenrRecord {
  stalkenmerkenId?: IenrValue
  stalnummer?: IenrValue
  meldingeenheidProductiedoelId?: IenrValue
  houderijvorm?: IenrValue
  bijzonderhedenHouderijvorm?: IenrValue
  maximaalToegestaneCapaciteitAantal?: IenrValue
  maximaalToegestaneCapaciteitCategorie?: IenrValue
  oppervlakteOpgegeven?: IenrValue
  toelichtingOppervlakteOpgegeven?: IenrValue
  oppervlakteGeconstateerd?: IenrValue
  toelichtingOppervlakteGeconstateerd?: IenrValue
  datumVerbouwing?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
}

/** A stal of a meldingeenheid (with `indStalGegevens: "J"`). Dates are `DD-MM-YYYY`. */
export interface IenrStalgegevens extends IenrRecord {
  stalId?: IenrValue
  pandIdBAG?: IenrValue
  stalBouwjaar?: IenrValue
  datumEinde?: IenrValue
  stalkenmerken: IenrStalkenmerk[]
}

/** Address of a beheerder (`adresType` in `machtigingen_v3_0.xsd`). */
export interface IenrAdres extends IenrRecord {
  straatnaam?: IenrValue
  huisnummer?: IenrValue
  huisnummerToevoeging?: IenrValue
  plaatsnaam?: IenrValue
  landcode?: IenrValue
  postcodeBuitenlands?: IenrValue
  postcode?: (IenrRecord & { plaatsCode?: IenrValue; lettercode?: IenrValue }) | null
}

/** A beheerder of a meldingeenheid (with `indBeheerderGegevens: "J"`). Dates are `DD-MM-YYYY`. */
export interface IenrBeheerdergegevens extends IenrRecord {
  beheerderId?: IenrValue
  relatienummerBeheerder?: IenrValue
  naam?: IenrValue
  adres?: IenrAdres | null
  geboortedatum?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
}

/** A betrokken houder (deelnemer), e.g. a chipper on a praktijkadres. Dates are `DD-MM-YYYY`. */
export interface IenrBetrokkenHouder extends IenrRecord {
  betrokkenheidId?: IenrValue
  typeBetrokkenheid?: IenrValue
  registratienummer?: IenrValue
  typeRegistratienummer?: IenrValue
  datumIngang?: IenrValue
  datumEinde?: IenrValue
  relatienummerHouder?: IenrValue
  naamHouder?: IenrValue
  aanspreektitelBeroepsgroep?: IenrValue
  beperking?: IenrValue
}

/**
 * A meldingeenheid (UBN) with its houder (`meldingeenheidgegevensType` in
 * `machtigingen_v3_0.xsd`). Contains names and addresses: personal data for sole traders, so
 * only keep what you need. Dates are `DD-MM-YYYY`.
 */
export interface IenrMeldingeenheidgegevens extends IenrRecord {
  /** The UBN, to use as `selMeldingeenheid` in DierenWS. */
  MEnummer?: IenrValue
  adresOmsME?: IenrValue
  postcodeME?: IenrValue
  plaatsnaamME?: IenrValue
  /** Set if the meldingeenheid has ended. */
  datumEindeME?: IenrValue
  /** RD New (EPSG:28992) x coordinate. */
  xCoordinaat?: IenrValue
  /** RD New (EPSG:28992) y coordinate. */
  yCoordinaat?: IenrValue
  pandIdBag?: IenrValue
  typeBedrijfsvestiging?: IenrValue
  /** Relatienummer of the houder, to use as `selRelatienummerHouder` in DierenWS. */
  relatienummerHouder?: IenrValue
  naamHouder?: IenrValue
  kvknummerHouder?: IenrValue
  datumIngangVerantwHouder?: IenrValue
  datumEindeVerantwHouder?: IenrValue
  /** Set (without `datumEindeME`) when a bedrijfsoverdracht still has to be reported. */
  datumInactiefHouder?: IenrValue
  diersoortgegevens: IenrDiersoortgegevens[]
  stalgegevens: IenrStalgegevens[]
  beheerdergegevens: IenrBeheerdergegevens[]
  betrokkenHouderGegevens: IenrBetrokkenHouder[]
}

/** Cleaned JSON response of `rdplgnMEUBNWaarvoorGemachtigd` (`outputFormat: 'json'`). */
export interface RdplgnMEUBNWaarvoorGemachtigdJsonResponse extends IenrRecord {
  requestID?: IenrValue
  verwerkingsresultaat?: IenrVerwerkingsresultaat
  /** The meldingeenheden found; empty if none match. */
  meldingeenheidgegevens: IenrMeldingeenheidgegevens[]
}

/**
 * Response of `rdplgnMEUBNWaarvoorGemachtigd`: the raw XML string (`'xml'`), the parsed xml2js
 * object (no `outputFormat`) or the cleaned JSON (`'json'`).
 */
export type RdplgnMEUBNWaarvoorGemachtigdResponse =
  | string
  | IenrXmlResponse
  | RdplgnMEUBNWaarvoorGemachtigdJsonResponse
