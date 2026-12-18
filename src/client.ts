import xml2js from "xml2js"
import type {
  RvoClientConfig,
  BedrijfspercelenOptions,
  BedrijfspercelenResponse,
  RegelingspercelenMestOptions,
  RegelingspercelenMestResponse,
  RegelingspercelenGLBOptions,
  RegelingspercelenGLBResponse,
  RaadplegenDierenOptions,
  RaadplegenDierDetailsOptions,
  RaadplegenDierenResponse,
  RaadplegenDierDetailsResponse,
  RaadplegenDierenJsonResponse,
  RaadplegenDierDetailsJsonResponse,
  IenrReferentieOptions,
  IenrReferentieResponse,
  RaadplegenDomeinenOptions,
  RaadplegenHaarkleurenJsonResponse,
  RaadplegenLandenJsonResponse,
  RaadplegenDiersoortenJsonResponse,
  RaadplegenDomeinenJsonResponse,
  RdplgnMEUBNWaarvoorGemachtigdOptions,
  RdplgnMEUBNWaarvoorGemachtigdJsonResponse,
  RdplgnMEUBNWaarvoorGemachtigdResponse,
  RdplnHoudersWaarvoorGemachtigdOptions,
  RdplnHoudersWaarvoorGemachtigdJsonResponse,
  RdplnHoudersWaarvoorGemachtigdResponse,
  RvoAuthTvsConfig,
  RvoTokenResponse,
} from "./types"
import { TvsAuth } from "./auth/tvs"
import { RvoSoapFaultError, parseSoapFault, type RvoSoapFaultContext } from "./errors"
import { DEFAULT_REQUEST_TIMEOUT_MS, IENR_CODELISTS_RETRY_MS } from "./utils/constants"
import {
  buildBedrijfspercelenRequest,
  buildRegelingspercelenMestRequest,
  buildRegelingspercelenGLBRequest,
  buildRaadplegenDierenRequest,
  buildRaadplegenDierDetailsRequest,
  buildRaadplegenHaarkleurenRequest,
  buildRaadplegenLandenRequest,
  buildRaadplegenDiersoortenRequest,
  buildRaadplegenDomeinenRequest,
  buildRdplnHoudersWaarvoorGemachtigdRequest,
  buildRdplgnMEUBNWaarvoorGemachtigdRequest,
} from "./soap/builder"
import { transformBedrijfspercelenToGeoJSON } from "./transformers/bedrijfspercelen"
import { transformRegelingspercelenMestToGeoJSON } from "./transformers/regelingspercelen-mest"
import { transformRegelingspercelenGLBToGeoJSON } from "./transformers/regelingspercelen-glb"
import {
  transformRaadplegenDieren,
  transformRaadplegenDierDetails,
  type IenrCodelists,
} from "./transformers/dieren"
import {
  toCodeLabels,
  transformRaadplegenDiersoorten,
  transformRaadplegenDomeinen,
  transformRaadplegenHaarkleuren,
  transformRaadplegenLanden,
} from "./transformers/referentie"
import {
  transformRdplgnMEUBNWaarvoorGemachtigd,
  transformRdplnHoudersWaarvoorGemachtigd,
} from "./transformers/machtigingen"

// Default Endpoints for different environments
const ENDPOINTS = {
  acceptance: {
    tvsAuthorize: "https://pp2.toegang.overheid.nl/kvo/authorize",
    tvsToken: "https://pp2.toegang.overheid.nl/kvo/token",
    ediCropTvs: "https://edicrop-s-acc.rvo.nl/edicrop/EdiCrop-WebService/v2",
    ediCropAba: "https://edicrop-s-acc.rvo.nl/edicrop/EdiCropService",
    bmsDierenTvs: "https://acc2-svcs.minez.nl/bms_v3_0/services/DierenWS",
    bmsDierenAba: "https://dbrbms-acc.agro.nl/ienrservice_air1/services/DierenWS",
    bmsReferentieTvs: "https://acc2-svcs.minez.nl/bms_v3_0/services/ReferentieWS",
    bmsReferentieAba: "https://dbrbms-acc.agro.nl/ienrservice_air1/services/ReferentieWS",
    bmsMachtigingenTvs: "https://acc2-svcs.minez.nl/bms_v3_0/services/MachtigingenWS",
    bmsMachtigingenAba: "https://dbrbms-acc.agro.nl/ienrservice_air1/services/MachtigingenWS",
  },
  production: {
    tvsAuthorize: "https://rd2.toegang.overheid.nl/kvo/authorize",
    tvsToken: "https://rd2.toegang.overheid.nl/kvo/token",
    ediCropTvs: "https://edicrop-s.rvo.nl/edicrop/EdiCrop-WebService/v2",
    ediCropAba: "https://edicrop-s.rvo.nl/edicrop/EdiCropService",
    bmsDierenTvs: "https://svcs.minez.nl/bms_v3_0/services/DierenWS",
    bmsDierenAba: "https://dbrbms.agro.nl/ienrservice/services/DierenWS",
    bmsReferentieTvs: "https://svcs.minez.nl/bms_v3_0/services/ReferentieWS",
    bmsReferentieAba: "https://dbrbms.agro.nl/ienrservice/services/ReferentieWS",
    bmsMachtigingenTvs: "https://svcs.minez.nl/bms_v3_0/services/MachtigingenWS",
    bmsMachtigingenAba: "https://dbrbms.agro.nl/ienrservice/services/MachtigingenWS",
  },
}

/** RVO service groups; each has its own eHerkenning ServiceUUID, so one login covers one group. */
type ServiceGroup = "ediCrop" | "ienr"

// eHerkenning ServiceUUID scopes (URNs) per service group and environment.
// I&R: the production ServiceUUID (TVS document §7.2). Acceptance is assumed to use the same one.
const EHERKENNING_SCOPES: Record<ServiceGroup, Record<"acceptance" | "production", string>> = {
  ediCrop: {
    acceptance: "urn:nl-eid-gdi:1.0:ServiceUUID:44345953-4138-4f53-3454-593459414d45",
    production: "urn:nl-eid-gdi:1.0:ServiceUUID:37534755-4536-4152-5747-595850325434",
  },
  ienr: {
    acceptance: "urn:nl-eid-gdi:1.0:ServiceUUID:197a0939-b16b-4cdd-91fc-aa065eeab303",
    production: "urn:nl-eid-gdi:1.0:ServiceUUID:197a0939-b16b-4cdd-91fc-aa065eeab303",
  },
}

/**
 * RVO Service types supported by the client.
 * - `'opvragenBedrijfspercelen'`: Retrieve crop fields (EDI-Crop).
 * - `'muterenBedrijfspercelen'`: Mutate/Update crop fields.
 * - `'opvragenRegelingspercelenMest'`: Retrieve regulation fields for manure.
 * - `'opvragenRegelingspercelenGLB'`: Retrieve regulation fields for GLB (BISS/ECO).
 * - `'raadplegenDieren'`: Retrieve animal registrations (BMS/I&R).
 * - `'raadplegenDierDetails'`: Retrieve animal details (BMS/I&R).
 * - `'raadplegenHaarkleuren'`, `'raadplegenLanden'`, `'raadplegenDiersoorten'`,
 *   `'raadplegenDomeinen'`: Retrieve I&R code lists (BMS/I&R ReferentieWS).
 * - `'rdplnHoudersWaarvoorGemachtigd'`: Retrieve the houders that authorised you, e.g. the
 *   relatienummer of the houder of a UBN (BMS/I&R MachtigingenWS).
 * - `'rdplgnMEUBNWaarvoorGemachtigd'`: Retrieve meldingeenheden (UBNs) with their houder and
 *   diersoorten, e.g. from a KvK number (BMS/I&R MachtigingenWS).
 */
export type RvoService =
  | "opvragenBedrijfspercelen"
  | "muterenBedrijfspercelen"
  | "opvragenRegelingspercelenMest"
  | "opvragenRegelingspercelenGLB"
  | "raadplegenDieren"
  | "raadplegenDierDetails"
  | "raadplegenHaarkleuren"
  | "raadplegenLanden"
  | "raadplegenDiersoorten"
  | "raadplegenDomeinen"
  | "rdplnHoudersWaarvoorGemachtigd"
  | "rdplgnMEUBNWaarvoorGemachtigd"

const SERVICE_SCOPES: Record<RvoService, string> = {
  opvragenBedrijfspercelen: "RVO-WS.GEO.bp.lezen",
  muterenBedrijfspercelen: "RVO-WS.GEO.bp.muteren",
  opvragenRegelingspercelenMest: "RVO-WS.GEO.rp.lezen",
  opvragenRegelingspercelenGLB: "RVO-WS.GEO.rp.lezen",
  raadplegenDieren: "RVO-WS.IenR.Raadplegen",
  raadplegenDierDetails: "RVO-WS.IenR.Raadplegen",
  raadplegenHaarkleuren: "RVO-WS.IenR.Raadplegen",
  raadplegenLanden: "RVO-WS.IenR.Raadplegen",
  raadplegenDiersoorten: "RVO-WS.IenR.Raadplegen",
  raadplegenDomeinen: "RVO-WS.IenR.Raadplegen",
  rdplnHoudersWaarvoorGemachtigd: "RVO-WS.IenR.Machtigingen",
  rdplgnMEUBNWaarvoorGemachtigd: "RVO-WS.IenR.Machtigingen",
}

const SERVICE_GROUPS: Record<RvoService, ServiceGroup> = {
  opvragenBedrijfspercelen: "ediCrop",
  muterenBedrijfspercelen: "ediCrop",
  opvragenRegelingspercelenMest: "ediCrop",
  opvragenRegelingspercelenGLB: "ediCrop",
  raadplegenDieren: "ienr",
  raadplegenDierDetails: "ienr",
  raadplegenHaarkleuren: "ienr",
  raadplegenLanden: "ienr",
  raadplegenDiersoorten: "ienr",
  raadplegenDomeinen: "ienr",
  rdplnHoudersWaarvoorGemachtigd: "ienr",
  rdplgnMEUBNWaarvoorGemachtigd: "ienr",
}

/**
 * Options for generating the Authorization URL.
 */
export interface AuthUrlOptions {
  /**
   * The services you want to access.
   * This determines the scopes requested from eHerkenning.
   * If not provided, it falls back to `service`.
   */
  services?: RvoService[]
  /**
   * The service you want to access.
   * This determines the scope requested from eHerkenning.
   * @default 'opvragenBedrijfspercelen'
   * @deprecated Use `services` instead to request multiple scopes.
   */
  service?: RvoService
  /**
   * A unique string value used to prevent CSRF attacks.
   * If not provided, a random UUID will be generated by the `TvsAuth` class.
   * It is highly recommended to provide your own verifiable state.
   */
  state?: string
}

/** Endpoint of a SOAP call that does not go to EDI-Crop. */
interface SoapEndpoint {
  /** The webservice URL. */
  url: string
  /** Send the ABA credentials as HTTP Basic auth instead of in the SOAP envelope. */
  basicAuth?: boolean
}

/** Replaces the ABA password in a SOAP request so it can be logged safely. */
function redactSoapXml(xml: string): string {
  return xml.replace(
    /(<(?:[\w-]+:)?Password\b[^>]*>)[\s\S]*?(<\/(?:[\w-]+:)?Password>)/g,
    "$1***$2",
  )
}

/**
 * The main client for interacting with RVO webservices.
 * Handles authentication (ABA or TVS/eHerkenning) and SOAP request execution.
 */
export class RvoClient {
  /** Internal configuration object. */
  private readonly config: RvoClientConfig
  /** TVS authentication handler (initialized if authMode is 'TVS'). */
  private readonly tvsAuth?: TvsAuth
  /** Current OAuth 2.0 access token. */
  private accessToken?: string
  /** I&R ReferentieWS code lists for `enrichResponse`, loaded once per client. */
  private ienrCodelists?: Promise<IenrCodelists | undefined>
  /** When loading the code lists last failed (`Date.now()`), if it did. */
  private ienrCodelistsFailedAt?: number

  /**
   * Creates a new instance of the RvoClient.
   *
   * @param config - Configuration options including credentials and environment.
   */
  constructor(config: RvoClientConfig) {
    this.config = {
      authMode: "TVS", // Default authentication mode
      environment: "acceptance", // Default environment
      logXml: "none", // Default: no XML logging
      ...config,
    }

    if (!["none", "request", "response", "both"].includes(this.config.logXml as string)) {
      throw new Error('logXml must be one of "none", "request", "response" or "both".')
    }

    if (this.config.requestTimeoutMs !== undefined && this.config.requestTimeoutMs < 0) {
      throw new Error("requestTimeoutMs must be a non-negative number.")
    }

    const env = this.config.environment!
    const envEndpoints = ENDPOINTS[env]

    // Override with explicit endpoints if provided in config
    const ediCropTvsUrl = this.config.ediCropUrl || envEndpoints.ediCropTvs
    const ediCropAbaUrl = this.config.ediCropAbaUrl || envEndpoints.ediCropAba
    const bmsDierenTvsUrl = this.config.bmsDierenUrl || envEndpoints.bmsDierenTvs
    const bmsDierenAbaUrl = this.config.bmsDierenAbaUrl || envEndpoints.bmsDierenAba
    const bmsReferentieTvsUrl = this.config.bmsReferentieUrl || envEndpoints.bmsReferentieTvs
    const bmsReferentieAbaUrl = this.config.bmsReferentieAbaUrl || envEndpoints.bmsReferentieAba
    const bmsMachtigingenTvsUrl = this.config.bmsMachtigingenUrl || envEndpoints.bmsMachtigingenTvs
    const bmsMachtigingenAbaUrl =
      this.config.bmsMachtigingenAbaUrl || envEndpoints.bmsMachtigingenAba

    // Configure TVS Auth
    if (this.config.authMode === "TVS") {
      if (!this.config.tvs) {
        throw new Error("TVS authentication mode selected but TVS configuration is missing.")
      }

      let clientId = this.config.tvs.clientId
      if (!clientId && this.config.clientId) {
        console.warn(
          "Deprecation Warning: Root 'clientId' in RvoClientConfig is deprecated for TVS mode. " +
            "Please move it to the 'tvs.clientId' property.",
        )
        clientId = this.config.clientId
      }

      const tvsAuthConf: RvoAuthTvsConfig = {
        ...this.config.tvs, // user config first
        clientId,
        authorizeEndpoint: this.config.tvs.authorizeEndpoint ?? envEndpoints.tvsAuthorize,
        tokenEndpoint: this.config.tvs.tokenEndpoint ?? envEndpoints.tvsToken,
      }

      this.tvsAuth = new TvsAuth(tvsAuthConf, this.config.requestTimeoutMs)
    }

    // Update config with resolved URLs for internal use
    this.config.ediCropUrl = ediCropTvsUrl
    this.config.ediCropAbaUrl = ediCropAbaUrl
    this.config.bmsDierenUrl = bmsDierenTvsUrl
    this.config.bmsDierenAbaUrl = bmsDierenAbaUrl
    this.config.bmsReferentieUrl = bmsReferentieTvsUrl
    this.config.bmsReferentieAbaUrl = bmsReferentieAbaUrl
    this.config.bmsMachtigingenUrl = bmsMachtigingenTvsUrl
    this.config.bmsMachtigingenAbaUrl = bmsMachtigingenAbaUrl
  }

  // --- Auth Methods (TVS) ---

  /**
   * Generates the authorization URL for the specified RVO service (TVS/eHerkenning only).
   * Redirect the user to this URL to start the login process.
   *
   * @param options Options for generating the URL, including the target service and state.
   * @returns The fully constructed authorization URL.
   * @throws Error if authentication mode is not 'TVS'.
   * @throws Error if `services` mixes EDI-Crop and I&R services; each needs its own login.
   */
  public getAuthorizationUrl(options: AuthUrlOptions = {}): string {
    if (this.config.authMode !== "TVS" || !this.tvsAuth) {
      throw new Error("Authentication mode is not TVS or TVS configuration is missing.")
    }

    let requestedServices =
      options.services ?? (options.service ? [options.service] : ["opvragenBedrijfspercelen"])

    if (requestedServices.length === 0) {
      requestedServices = ["opvragenBedrijfspercelen"]
    }

    const services = requestedServices.filter(Boolean)
    const groups = new Set(services.map((s) => SERVICE_GROUPS[s]))
    if (groups.size > 1) {
      throw new Error(
        "EDI-Crop and I&R services cannot share one login: each has its own eHerkenning ServiceUUID. Call getAuthorizationUrl separately for the EDI-Crop and the I&R services.",
      )
    }
    const [group = "ediCrop"] = groups

    const env = this.config.environment || "acceptance"
    const eherkenningScope = EHERKENNING_SCOPES[group][env]

    const serviceScopes = [...new Set(services.map((s) => SERVICE_SCOPES[s]))].join(" ")

    // Combine scopes separated by space, ensuring no leading/trailing spaces
    const fullScope = serviceScopes ? `${serviceScopes} ${eherkenningScope}` : eherkenningScope

    return this.tvsAuth.getAuthorizationUrl(fullScope, options.state)
  }

  /**
   * Exchanges the authorization code received from the RVO redirect for an access token.
   * (TVS/eHerkenning only).
   *
   * @param code The authorization code from the query parameters of the redirect URI.
   * @returns A promise resolving to the token response (containing `access_token`, `expires_in`, etc.).
   * @throws Error if authentication mode is not 'TVS' or if the token exchange fails.
   */
  public async exchangeAuthCode(code: string): Promise<RvoTokenResponse> {
    if (this.config.authMode !== "TVS" || !this.tvsAuth) {
      throw new Error("Authentication mode is not TVS or TVS configuration is missing.")
    }
    const tokenData = await this.tvsAuth.getAccessToken(code)
    this.accessToken = tokenData.access_token
    return tokenData
  }

  /**
   * Manually sets the OAuth 2.0 access token.
   * Useful if you handle token storage/refreshing external to this class instance.
   *
   * @param token The access token string.
   */
  public setAccessToken(token: string): void {
    this.accessToken = token
  }

  // --- Service Methods ---

  /**
   * Calls the `OpvragenBedrijfspercelen` (GetCropFields) SOAP service.
   * Retrieves registered crop fields for a farm.
   *
   * @param options Optional parameters for the request (farm ID, date range).
   * @returns A promise resolving to the parsed XML response from RVO.
   * @throws Error if authentication fails or the SOAP request returns an error.
   */
  public async opvragenBedrijfspercelen(
    options: BedrijfspercelenOptions = {},
  ): Promise<BedrijfspercelenResponse> {
    this.validateAuth()
    const isTvs = this.config.authMode === "TVS"

    const soapXml = buildBedrijfspercelenRequest({
      farmId: options.farmId,
      periodBeginDate: options.periodBeginDate,
      periodEndDate: options.periodEndDate,
      abaCredentials: isTvs ? undefined : this.config.aba,
      issuerId: this.config.clientName,
      senderId: this.config.clientName,
    })

    return this.executeSoapRequest<BedrijfspercelenResponse>(
      soapXml,
      options.outputFormat,
      (result: unknown) =>
        transformBedrijfspercelenToGeoJSON(result, { enrichResponse: options.enrichResponse }),
      { farmIdSent: Boolean(options.farmId) },
    )
  }

  /**
   * Calls the `OpvragenRegelingspercelenMest` SOAP service.
   * Retrieves regulation fields for manure for a farm.
   *
   * @param options Optional parameters for the request (farm ID, date range, etc.).
   * @returns A promise resolving to the parsed XML response from RVO.
   * @throws Error if authentication fails or the SOAP request returns an error.
   */
  public async opvragenRegelingspercelenMest(
    options: RegelingspercelenMestOptions = {},
  ): Promise<RegelingspercelenMestResponse> {
    this.validateAuth()
    const isTvs = this.config.authMode === "TVS"

    const soapXml = buildRegelingspercelenMestRequest({
      farmId: options.farmId,
      periodBeginDate: options.periodBeginDate,
      periodEndDate: options.periodEndDate,
      mutationStartDate: options.mutationStartDate,
      mandatedRepresentative: options.mandatedRepresentative,
      abaCredentials: isTvs ? undefined : this.config.aba,
      issuerId: this.config.clientName,
      senderId: this.config.clientName,
    })

    return this.executeSoapRequest<RegelingspercelenMestResponse>(
      soapXml,
      options.outputFormat,
      (result: unknown) =>
        transformRegelingspercelenMestToGeoJSON(result, { enrichResponse: options.enrichResponse }),
      { farmIdSent: Boolean(options.farmId) },
    )
  }

  /**
   * Calls the `OpvragenRegelingspercelenGLB` SOAP service.
   * Retrieves regulation fields for GLB (BISS/ECO) for a farm.
   *
   * @param options Optional parameters for the request (farm ID, date range, etc.).
   * @returns A promise resolving to the parsed XML response from RVO.
   * @throws Error if authentication fails or the SOAP request returns an error.
   */
  public async opvragenRegelingspercelenGLB(
    options: RegelingspercelenGLBOptions = {},
  ): Promise<RegelingspercelenGLBResponse> {
    this.validateAuth()
    const isTvs = this.config.authMode === "TVS"

    const soapXml = buildRegelingspercelenGLBRequest({
      farmId: options.farmId,
      periodBeginDate: options.periodBeginDate,
      periodEndDate: options.periodEndDate,
      mutationStartDate: options.mutationStartDate,
      mandatedRepresentative: options.mandatedRepresentative,
      abaCredentials: isTvs ? undefined : this.config.aba,
      issuerId: this.config.clientName,
      senderId: this.config.clientName,
    })

    return this.executeSoapRequest<RegelingspercelenGLBResponse>(
      soapXml,
      options.outputFormat,
      (result: unknown) =>
        transformRegelingspercelenGLBToGeoJSON(result, { enrichResponse: options.enrichResponse }),
      { farmIdSent: Boolean(options.farmId) },
    )
  }

  /**
   * Calls the `raadplegenDieren` SOAP service (BMS/I&R DierenWS, "Raadplegen Dieren").
   * Retrieves the animals registered on a meldingeenheid (UBN) of a houder.
   *
   * @param options Selection criteria and output options.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error (`'json'` only).
   */
  public raadplegenDieren(
    options: RaadplegenDierenOptions & { outputFormat: "json" },
  ): Promise<RaadplegenDierenJsonResponse>
  public raadplegenDieren(
    options: RaadplegenDierenOptions & { outputFormat: "xml" },
  ): Promise<string>
  public raadplegenDieren(options: RaadplegenDierenOptions): Promise<RaadplegenDierenResponse>
  public async raadplegenDieren(
    options: RaadplegenDierenOptions,
  ): Promise<RaadplegenDierenResponse> {
    this.validateAuth()
    const soapXml = buildRaadplegenDierenRequest(options)
    const endpoint = this.getBmsDierenEndpoint()

    if (options.outputFormat === "json" && options.enrichResponse) {
      const [result, codelists] = await Promise.all([
        this.executeSoapRequest<unknown>(soapXml, undefined, undefined, undefined, endpoint),
        this.getIenrCodelists(),
      ])
      return transformRaadplegenDieren(result, { enrichResponse: true, codelists })
    }

    return this.executeSoapRequest<RaadplegenDierenResponse>(
      soapXml,
      options.outputFormat,
      (result: unknown) => transformRaadplegenDieren(result),
      undefined,
      endpoint,
    )
  }

  /**
   * Calls the `raadplegenDierDetails` SOAP service
   * (BMS/I&R DierenWS, "Raadplegen Dier- en merkdetails").
   * Retrieves the details of an animal, such as verblijfplaatsen, vlaggen, nakomelingen and merken.
   *
   * @param options Selection criteria and output options.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error (`'json'` only).
   */
  public raadplegenDierDetails(
    options: RaadplegenDierDetailsOptions & { outputFormat: "json" },
  ): Promise<RaadplegenDierDetailsJsonResponse>
  public raadplegenDierDetails(
    options: RaadplegenDierDetailsOptions & { outputFormat: "xml" },
  ): Promise<string>
  public raadplegenDierDetails(
    options: RaadplegenDierDetailsOptions,
  ): Promise<RaadplegenDierDetailsResponse>
  public async raadplegenDierDetails(
    options: RaadplegenDierDetailsOptions,
  ): Promise<RaadplegenDierDetailsResponse> {
    this.validateAuth()
    const soapXml = buildRaadplegenDierDetailsRequest(options)
    const endpoint = this.getBmsDierenEndpoint()

    if (options.outputFormat === "json" && options.enrichResponse) {
      const [result, codelists] = await Promise.all([
        this.executeSoapRequest<unknown>(soapXml, undefined, undefined, undefined, endpoint),
        this.getIenrCodelists(),
      ])
      return transformRaadplegenDierDetails(result, { enrichResponse: true, codelists })
    }

    return this.executeSoapRequest<RaadplegenDierDetailsResponse>(
      soapXml,
      options.outputFormat,
      (result: unknown) => transformRaadplegenDierDetails(result),
      undefined,
      endpoint,
    )
  }

  /**
   * Calls the `raadplegenHaarkleuren` SOAP service (BMS/I&R ReferentieWS, "Raadplegen Haarkleuren").
   * Retrieves the haarkleur (coat colour) codes of all diersoorten.
   *
   * @param options Output options.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   */
  public raadplegenHaarkleuren(
    options: IenrReferentieOptions & { outputFormat: "json" },
  ): Promise<RaadplegenHaarkleurenJsonResponse>
  public raadplegenHaarkleuren(
    options: IenrReferentieOptions & { outputFormat: "xml" },
  ): Promise<string>
  public raadplegenHaarkleuren(
    options?: IenrReferentieOptions,
  ): Promise<IenrReferentieResponse<RaadplegenHaarkleurenJsonResponse>>
  public async raadplegenHaarkleuren(
    options: IenrReferentieOptions = {},
  ): Promise<IenrReferentieResponse<RaadplegenHaarkleurenJsonResponse>> {
    this.validateAuth()
    return this.executeSoapRequest<IenrReferentieResponse<RaadplegenHaarkleurenJsonResponse>>(
      buildRaadplegenHaarkleurenRequest(),
      options.outputFormat,
      transformRaadplegenHaarkleuren,
      undefined,
      this.getBmsReferentieEndpoint(),
    )
  }

  /**
   * Calls the `raadplegenLanden` SOAP service (BMS/I&R ReferentieWS, "Raadplegen Landen").
   * Retrieves all land codes, including aliases such as `GR` for `EL`.
   *
   * @param options Output options.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   */
  public raadplegenLanden(
    options: IenrReferentieOptions & { outputFormat: "json" },
  ): Promise<RaadplegenLandenJsonResponse>
  public raadplegenLanden(options: IenrReferentieOptions & { outputFormat: "xml" }): Promise<string>
  public raadplegenLanden(
    options?: IenrReferentieOptions,
  ): Promise<IenrReferentieResponse<RaadplegenLandenJsonResponse>>
  public async raadplegenLanden(
    options: IenrReferentieOptions = {},
  ): Promise<IenrReferentieResponse<RaadplegenLandenJsonResponse>> {
    this.validateAuth()
    return this.executeSoapRequest<IenrReferentieResponse<RaadplegenLandenJsonResponse>>(
      buildRaadplegenLandenRequest(),
      options.outputFormat,
      transformRaadplegenLanden,
      undefined,
      this.getBmsReferentieEndpoint(),
    )
  }

  /**
   * Calls the `raadplegenDiersoorten` SOAP service (BMS/I&R ReferentieWS, "Raadplegen Diersoorten").
   * Retrieves all diersoorten, with their productiedoelen and meldbare child diersoorten.
   *
   * @param options Output options.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   */
  public raadplegenDiersoorten(
    options: IenrReferentieOptions & { outputFormat: "json" },
  ): Promise<RaadplegenDiersoortenJsonResponse>
  public raadplegenDiersoorten(
    options: IenrReferentieOptions & { outputFormat: "xml" },
  ): Promise<string>
  public raadplegenDiersoorten(
    options?: IenrReferentieOptions,
  ): Promise<IenrReferentieResponse<RaadplegenDiersoortenJsonResponse>>
  public async raadplegenDiersoorten(
    options: IenrReferentieOptions = {},
  ): Promise<IenrReferentieResponse<RaadplegenDiersoortenJsonResponse>> {
    this.validateAuth()
    return this.executeSoapRequest<IenrReferentieResponse<RaadplegenDiersoortenJsonResponse>>(
      buildRaadplegenDiersoortenRequest(),
      options.outputFormat,
      transformRaadplegenDiersoorten,
      undefined,
      this.getBmsReferentieEndpoint(),
    )
  }

  /**
   * Calls the `raadplegenDomeinen` SOAP service (BMS/I&R ReferentieWS, "Raadplegen Domeinen").
   * Retrieves the codes of an I&R domain, e.g. `IRD_CODE_REDEN_EINDE_DIR` (reden einde).
   *
   * @param options The domain and output options.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   */
  public raadplegenDomeinen(
    options: RaadplegenDomeinenOptions & { outputFormat: "json" },
  ): Promise<RaadplegenDomeinenJsonResponse>
  public raadplegenDomeinen(
    options: RaadplegenDomeinenOptions & { outputFormat: "xml" },
  ): Promise<string>
  public raadplegenDomeinen(
    options: RaadplegenDomeinenOptions,
  ): Promise<IenrReferentieResponse<RaadplegenDomeinenJsonResponse>>
  public async raadplegenDomeinen(
    options: RaadplegenDomeinenOptions,
  ): Promise<IenrReferentieResponse<RaadplegenDomeinenJsonResponse>> {
    this.validateAuth()
    return this.executeSoapRequest<IenrReferentieResponse<RaadplegenDomeinenJsonResponse>>(
      buildRaadplegenDomeinenRequest(options.selDomeincode),
      options.outputFormat,
      transformRaadplegenDomeinen,
      undefined,
      this.getBmsReferentieEndpoint(),
    )
  }

  /**
   * Calls the `rdplnHoudersWaarvoorGemachtigd` SOAP service
   * (BMS/I&R MachtigingenWS, "Raadplegen Houders waarvoor Gemachtigd").
   * Retrieves the houders (farmers) that authorised the user, with their relatienummer, name,
   * address and machtigingen.
   *
   * Use it to find the `selRelatienummerHouder` for DierenWS from a UBN:
   * `{ selHouderIdAlternatief: ubn, selHouderIdAlternatiefType: "UBN" }`.
   *
   * @param options Selection criteria and output options. Without criteria, all houders that authorised the user are returned.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   * @throws RvoVerwerkingsresultaatError with `outputFormat: 'json'` if RVO reports a blocking
   * error, e.g. IRD-00213 when the user is not authorised by the selected houder.
   */
  public rdplnHoudersWaarvoorGemachtigd(
    options: RdplnHoudersWaarvoorGemachtigdOptions & { outputFormat: "json" },
  ): Promise<RdplnHoudersWaarvoorGemachtigdJsonResponse>
  public rdplnHoudersWaarvoorGemachtigd(
    options: RdplnHoudersWaarvoorGemachtigdOptions & { outputFormat: "xml" },
  ): Promise<string>
  public rdplnHoudersWaarvoorGemachtigd(
    options?: RdplnHoudersWaarvoorGemachtigdOptions,
  ): Promise<RdplnHoudersWaarvoorGemachtigdResponse>
  public async rdplnHoudersWaarvoorGemachtigd(
    options: RdplnHoudersWaarvoorGemachtigdOptions = {},
  ): Promise<RdplnHoudersWaarvoorGemachtigdResponse> {
    this.validateAuth()
    const { outputFormat, ...params } = options
    return this.executeSoapRequest<RdplnHoudersWaarvoorGemachtigdResponse>(
      buildRdplnHoudersWaarvoorGemachtigdRequest(params),
      outputFormat,
      transformRdplnHoudersWaarvoorGemachtigd,
      undefined,
      this.getBmsMachtigingenEndpoint(),
    )
  }

  /**
   * Calls the `rdplgnMEUBNWaarvoorGemachtigd` SOAP service
   * (BMS/I&R MachtigingenWS, "Raadplegen Meldingeenheden (waarvoor Gemachtigd)").
   * Retrieves meldingeenheden (UBNs) with their address, houder and diersoorten, and optionally
   * stal, beheerder and deelnemer data.
   *
   * Use it to find what DierenWS needs from a KvK number:
   * `{ selHouderIdAlternatief: kvk, selHouderIdAlternatiefType: "KVK" }` returns each UBN
   * (`MEnummer`) with `relatienummerHouder` and the `diersoortgegevens`.
   *
   * @param options Selection criteria and output options.
   * @returns A promise resolving to the raw XML (`'xml'`), the cleaned JSON (`'json'`) or the parsed xml2js object.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   * @throws RvoVerwerkingsresultaatError with `outputFormat: 'json'` if RVO reports a blocking
   * error, e.g. when the user is not authorised for the selection.
   */
  public rdplgnMEUBNWaarvoorGemachtigd(
    options: RdplgnMEUBNWaarvoorGemachtigdOptions & { outputFormat: "json" },
  ): Promise<RdplgnMEUBNWaarvoorGemachtigdJsonResponse>
  public rdplgnMEUBNWaarvoorGemachtigd(
    options: RdplgnMEUBNWaarvoorGemachtigdOptions & { outputFormat: "xml" },
  ): Promise<string>
  public rdplgnMEUBNWaarvoorGemachtigd(
    options: RdplgnMEUBNWaarvoorGemachtigdOptions,
  ): Promise<RdplgnMEUBNWaarvoorGemachtigdResponse>
  public async rdplgnMEUBNWaarvoorGemachtigd(
    options: RdplgnMEUBNWaarvoorGemachtigdOptions,
  ): Promise<RdplgnMEUBNWaarvoorGemachtigdResponse> {
    this.validateAuth()
    const { outputFormat, ...params } = options
    return this.executeSoapRequest<RdplgnMEUBNWaarvoorGemachtigdResponse>(
      buildRdplgnMEUBNWaarvoorGemachtigdRequest(params),
      outputFormat,
      transformRdplgnMEUBNWaarvoorGemachtigd,
      undefined,
      this.getBmsMachtigingenEndpoint(),
    )
  }

  /**
   * Returns the I&R code lists used by `enrichResponse`, loading them once per client.
   * A failed load is remembered for `IENR_CODELISTS_RETRY_MS`, so a lasting failure (e.g. no
   * access to ReferentieWS) does not repeat the requests to RVO on every call.
   *
   * @returns The code lists, or undefined if they could not be loaded (a warning is logged once per failure).
   */
  private getIenrCodelists(): Promise<IenrCodelists | undefined> {
    const failedAt = this.ienrCodelistsFailedAt
    if (failedAt !== undefined && Date.now() - failedAt >= IENR_CODELISTS_RETRY_MS) {
      this.ienrCodelists = undefined
      this.ienrCodelistsFailedAt = undefined
    }

    this.ienrCodelists ??= this.loadIenrCodelists().catch((error: unknown) => {
      this.ienrCodelistsFailedAt = Date.now()
      const reason = error instanceof Error ? error.message : String(error)
      console.warn(
        `[rvo-connector] Could not load the I&R code lists from ReferentieWS, using the built-in labels for the next ${IENR_CODELISTS_RETRY_MS / 60000} minutes: ${reason}`,
      )
      return undefined
    })
    return this.ienrCodelists
  }

  /**
   * Requests the code lists for `enrichResponse` from I&R ReferentieWS, in parallel.
   *
   * @returns The labels by code for each list.
   * @throws Error if a list comes back empty (e.g. RVO changed the response structure), so the
   * failure is logged and retried like a failed request instead of cached for the client's lifetime.
   */
  private async loadIenrCodelists(): Promise<IenrCodelists> {
    const [diersoorten, geslachten, haarkleuren, landen, redenenEinde] = await Promise.all([
      this.raadplegenDiersoorten({ outputFormat: "json" }),
      this.raadplegenDomeinen({ selDomeincode: "IRD_IND_GESLACHT", outputFormat: "json" }),
      this.raadplegenHaarkleuren({ outputFormat: "json" }),
      this.raadplegenLanden({ outputFormat: "json" }),
      this.raadplegenDomeinen({ selDomeincode: "IRD_CODE_REDEN_EINDE_DIR", outputFormat: "json" }),
    ])
    const codelists = {
      Diersoort: toCodeLabels(diersoorten.diersoorten, "naam"),
      DierGeslacht: toCodeLabels(geslachten.domein, "omschrijving"),
      Haarkleur: toCodeLabels(haarkleuren.haarkleur, "omschrijving"),
      Land: toCodeLabels(landen.land, "naam"),
      RedenEinde: toCodeLabels(redenenEinde.domein, "omschrijving"),
    } satisfies Required<IenrCodelists>

    const empty = Object.entries(codelists)
      .filter(([, labels]) => labels.size === 0)
      .map(([name]) => name)
    if (empty.length > 0) {
      throw new Error(`ReferentieWS returned no codes for ${empty.join(", ")}`)
    }
    return codelists
  }

  /**
   * Returns the DierenWS endpoint for the current authentication mode.
   * I&R uses HTTP Basic auth for ABA (Berichtenboek I&R 3.0.7, §2.3.2).
   *
   * @returns The endpoint URL and whether to send HTTP Basic auth.
   */
  private getBmsDierenEndpoint(): SoapEndpoint {
    const isTvs = this.config.authMode === "TVS"
    return isTvs
      ? { url: this.config.bmsDierenUrl! }
      : { url: this.config.bmsDierenAbaUrl!, basicAuth: true }
  }

  /**
   * Returns the ReferentieWS endpoint for the current authentication mode (HTTP Basic auth for
   * ABA, like DierenWS).
   *
   * @returns The endpoint URL and whether to send HTTP Basic auth.
   */
  private getBmsReferentieEndpoint(): SoapEndpoint {
    const isTvs = this.config.authMode === "TVS"
    return isTvs
      ? { url: this.config.bmsReferentieUrl! }
      : { url: this.config.bmsReferentieAbaUrl!, basicAuth: true }
  }

  /**
   * Returns the MachtigingenWS endpoint for the current authentication mode (HTTP Basic auth
   * for ABA, like DierenWS).
   *
   * @returns The endpoint URL and whether to send HTTP Basic auth.
   */
  private getBmsMachtigingenEndpoint(): SoapEndpoint {
    const isTvs = this.config.authMode === "TVS"
    return isTvs
      ? { url: this.config.bmsMachtigingenUrl! }
      : { url: this.config.bmsMachtigingenAbaUrl!, basicAuth: true }
  }

  /**
   * Validates that the current configuration and state are sufficient for an API call.
   */
  private validateAuth(): void {
    const isTvs = this.config.authMode === "TVS"

    if (isTvs && !this.accessToken) {
      throw new Error(
        "Access token is missing. Authenticate via TVS first or set the access token.",
      )
    }
    if (!isTvs && (!this.config.aba?.username || !this.config.aba?.password)) {
      throw new Error("ABA authentication mode selected but ABA username or password is missing.")
    }
  }

  /**
   * Executes a SOAP request, handling authentication, timeouts, and XML parsing.
   *
   * @param soapXml The complete SOAP XML request body.
   * @param outputFormat Preferred output format (xml, geojson, or json).
   * @param transformer Function to convert parsed XML to GeoJSON or clean JSON.
   * @param faultContext Context of the request, used to explain SOAP faults.
   * @param endpoint Optional endpoint (URL and auth style) instead of the EDI-Crop endpoint.
   * @returns A promise resolving to the parsed XML result or transformed output.
   * @throws RvoSoapFaultError if RVO responds with a SOAP fault.
   */
  private async executeSoapRequest<TResult>(
    soapXml: string,
    outputFormat?: "xml" | "geojson" | "json",
    transformer?: (result: unknown) => TResult,
    faultContext?: RvoSoapFaultContext,
    endpoint?: SoapEndpoint,
  ): Promise<TResult> {
    const isTvs = this.config.authMode === "TVS"
    const url = endpoint?.url ?? (isTvs ? this.config.ediCropUrl! : this.config.ediCropAbaUrl!)

    const headers: Record<string, string> = {
      "Content-Type": "text/xml; charset=utf-8",
    }

    if (isTvs && this.accessToken) {
      headers["Authorization"] = `Bearer ${this.accessToken}`
    } else if (!isTvs && endpoint?.basicAuth && this.config.aba) {
      const credentials = `${this.config.aba.username}:${this.config.aba.password ?? ""}`
      headers["Authorization"] = `Basic ${Buffer.from(credentials, "utf8").toString("base64")}`
    }

    const timeout = this.config.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS
    const signal = timeout > 0 ? AbortSignal.timeout(timeout) : undefined

    const logXml = this.config.logXml
    if (logXml === "request" || logXml === "both") {
      console.debug(`[rvo-connector] SOAP request to ${url}:\n${redactSoapXml(soapXml)}`)
    }

    let response: Response
    try {
      response = await fetch(url, {
        method: "POST",
        headers,
        body: soapXml,
        signal,
      })
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError")
      ) {
        throw new Error(`Request to RVO service timed out after ${timeout}ms`)
      }
      throw error
    }

    const responseText = await response.text()

    if (logXml === "response" || logXml === "both") {
      console.debug(`[rvo-connector] SOAP response (${response.status}):\n${responseText}`)
    }

    // RVO normally returns HTTP 500 for faults, but check regardless of the status
    const fault = await parseSoapFault(responseText)
    if (fault) {
      throw new RvoSoapFaultError(fault, response.status, responseText, faultContext)
    }

    if (!response.ok) {
      throw new Error(`Request failed: ${response.status} - ${responseText}`)
    }

    if (outputFormat === "xml") {
      return responseText as TResult
    }

    const parser = new xml2js.Parser({
      explicitArray: false,
      tagNameProcessors: [xml2js.processors.stripPrefix],
    })
    const result = (await parser.parseStringPromise(responseText)) as unknown

    if (outputFormat === "geojson" || outputFormat === "json") {
      if (!transformer) {
        const fmt = outputFormat === "geojson" ? "GeoJSON" : "JSON"
        throw new Error(`${fmt} output requested but no transformer was provided.`)
      }
      return transformer(result)
    }

    return result as TResult
  }
}
