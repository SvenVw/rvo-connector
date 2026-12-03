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
   */
  ediCropUrl?: string
  /**
   * Optional override for the EdiCrop webservice URL (ABA mode).
   * If omitted, the default URL for the selected environment is used.
   */
  ediCropAbaUrl?: string
  /**
   * Optional override for the BMS DierenWS webservice URL (TVS mode).
   * If omitted, the default URL for the selected environment is used.
   */
  bmsDierenUrl?: string
  /**
   * Optional override for the BMS DierenWS webservice URL (ABA mode).
   * If omitted, the default URL for the selected environment is used.
   */
  bmsDierenAbaUrl?: string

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

/**
 * Options for the `raadplegenDieren` SOAP service.
 */
export interface RaadplegenDierenOptions {
  selDierSoort?: string
  selDierLandcode?: string
  selDierLevensnummer?: string
  selRelatienummerHouder: string
  selMeldingeenheid: string
  selDierOorspronkelijkeID?: string
  selPeildatum?: string
  selPeildatumHoog?: string
  selDierWerknummer?: string
  selDierWerknummerHoog?: string
  selMoederLandcode?: string
  selMoederLevensnummer?: string
  selGeboorteDatumLaag?: string
  selGeboorteDatumHoog?: string
  selDierGeslacht?: string
  selVlagsoortCodeReden?: string
  indDierMetVlagOverslaan?: string
  indExportwaardigheid?: string
  selCodeExportwaardigheid?: string
  aantal?: number
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw JavaScript object parsed from the SOAP XML.
   * - `'json'`: Converts the response to a cleaned JSON array/object structure.
   * @default 'xml'
   */
  outputFormat?: "xml" | "json"
  /**
   * If true, enriches the response by adding a `descriptiveValues` object
   * containing human-readable labels for Diersoort and DierGeslacht,
   * and mapping J/N indicators to booleans.
   * @default false
   */
  enrichResponse?: boolean
}

/**
 * Options for the `raadplegenDierDetails` SOAP service.
 */
export interface RaadplegenDierDetailsOptions {
  selRelatienummerHouder?: string
  selMeldingeenheid?: string
  selDierLandcode?: string
  selDierLevensnummer?: string
  selDierWerknummer?: string
  selDierSoort?: string
  selNummerGezondheidscertificaat?: string
  indVerblijfplaatsen?: string
  indBuitenlandseVerblijven?: string
  indVlaggen?: string
  indNakomelingen?: string
  indPaspoorten?: string
  indMerken?: string
  indRegistratiesEnInstanties?: string
  indAndereDatabases?: string
  indExportwaardigheid?: string
  selCodeExportwaardigheid?: string
  aantal?: number
  /**
   * Output format for the response.
   * - `'xml'`: Returns the raw JavaScript object parsed from the SOAP XML.
   * - `'json'`: Converts the response to a cleaned JSON array/object structure.
   * @default 'xml'
   */
  outputFormat?: "xml" | "json"
  /**
   * If true, enriches the response by adding a `descriptiveValues` object
   * containing human-readable labels for Diersoort and DierGeslacht,
   * and mapping J/N indicators to booleans.
   * @default false
   */
  enrichResponse?: boolean
}

export type RaadplegenDierenResponse = any
export type RaadplegenDierDetailsResponse = any
