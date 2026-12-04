import { randomUUID } from "node:crypto"
import type {
  RaadplegenDierDetailsOptions,
  RaadplegenDierenOptions,
  RdplgnMEUBNWaarvoorGemachtigdOptions,
  RdplnHoudersWaarvoorGemachtigdOptions,
} from "../types"

/**
 * Escapes special characters in a string for use in XML.
 * Prevents XML injection by encoding <, >, &, ', and ".
 *
 * @param unsafe The raw string to escape.
 * @returns An XML-safe encoded string.
 */
export function escapeXml(unsafe: string): string {
  return unsafe
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("'", "&apos;")
    .replaceAll('"', "&quot;")
}

/**
 * Normalizes a date-time string to standard ISO format (YYYY-MM-DDTHH:MM:SS).
 *
 * - If only a date (YYYY-MM-DD) is provided, appends T00:00:00.
 * - If a space or colon is used as a date/time separator, replaces it with T.
 *
 * @param dateTime The raw date or date-time string.
 * @returns The normalized ISO 8601 date-time string, or undefined if input is empty.
 */
export function normalizeDateTime(dateTime?: string): string | undefined {
  if (!dateTime) return undefined

  // Handle space or colon separator (e.g. YYYY-MM-DD HH:MM:SS or YYYY-MM-DD:HH:MM:SS)
  // Use regex to find the separator between date and time
  const match = /^(\d{4}-\d{2}-\d{2})[ :T](\d{2}:\d{2}:\d{2})$/.exec(dateTime)
  if (match) {
    return `${match[1]}T${match[2]}`
  }

  // If it's just the date (YYYY-MM-DD), append time with T separator
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateTime)) {
    return `${dateTime}T00:00:00`
  }

  return dateTime
}

/**
 * Parameters required to build the SOAP request for OpvragenBedrijfspercelen.
 */
export interface SoapRequestParams {
  /**
   * KvK number of the farm to query on behalf of (optional), sent as `ThirdPartyFarmID`.
   * Only for advisors/intermediaries with a machtiging at RVO; omit when the
   * authenticated account queries its own farm.
   */
  farmId?: string
  /**
   * Start date of the query period (YYYY-MM-DD).
   * If omitted, defaults to the start of the current year.
   */
  periodBeginDate?: string
  /**
   * End date of the query period (YYYY-MM-DD).
   * If omitted, defaults to two years from the current year.
   */
  periodEndDate?: string
  /**
   * ABA credentials if using ABA authentication.
   * If provided, a WS-Security header will be included in the SOAP request.
   */
  abaCredentials?: {
    /** The ABA username. */
    username: string
    /** The ABA password. */
    password?: string
  }
  /**
   * ID of the Issuer (client).
   * Usually your OIN or organization name.
   */
  issuerId?: string
  /**
   * ID of the Sender (client).
   * Usually matches the issuerId.
   */
  senderId?: string
}

/**
 * Parameters required to build the SOAP request for OpvragenRegelingspercelenMest.
 */
export interface RegelingspercelenMestRequestParams extends SoapRequestParams {
  /**
   * Mutation start date (YYYY-MM-DD or YYYY-MM-DD HH:MM:SS).
   * If provided, only fields mutated after this date are retrieved.
   */
  mutationStartDate?: string
  /**
   * KVK number (8 digits) of the mandated representative.
   */
  mandatedRepresentative?: string
}

/**
 * Parameters required to build the SOAP request for OpvragenRegelingspercelenGLB.
 */
export type RegelingspercelenGLBRequestParams = RegelingspercelenMestRequestParams

/**
 * Shared helper to build the SOAP envelope and standard ExchangedDocument.
 */
export function buildSoapEnvelope(
  params: SoapRequestParams,
  options: {
    serviceNamespace: string
    requestName: string
    messageType: string
    /** Extra XML to append AFTER ExchangedDocument at the top level of the Request element */
    extraRequestXml?: string
  },
): string {
  const now = new Date()
  const currentYear = now.getFullYear()

  const messageId = randomUUID()
  const issueDate = now.toISOString().slice(0, 19) // Standard YYYY-MM-DDTHH:MM:SS

  const periodBeginDate = escapeXml(params.periodBeginDate || `${currentYear}-01-01`)
  const periodEndDate = escapeXml(params.periodEndDate || `${currentYear + 2}-01-01`)

  if (!params.issuerId || !params.senderId) {
    throw new Error(
      'Client Name is required for the SOAP request. Please configure "clientName" in the client options.',
    )
  }

  const issuerId = escapeXml(params.issuerId)
  const senderId = escapeXml(params.senderId)

  let headerXml = ""
  if (params.abaCredentials) {
    headerXml = `
 <soapenv:Header>
   <Security xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
    <UsernameToken>
        <Username>${escapeXml(params.abaCredentials.username)}</Username>
        <Password>${escapeXml(params.abaCredentials.password || "")}</Password>
    </UsernameToken>
   </Security>
</soapenv:Header>`
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:opv="${options.serviceNamespace}" xmlns:exc="http://www.minez.nl/ws/edicrop/1.0/ExchangedDocument" xmlns:spec="http://www.minez.nl/ws/edicrop/1.0/SpecifiedDataset">
${headerXml}
  <soapenv:Body>
    <opv:${options.requestName}>
         <opv:ExchangedDocument>
            <exc:ID>${messageId}</exc:ID>
            <exc:Type>${options.messageType}</exc:Type>
            <exc:EdiCropVersion>CRP4.0</exc:EdiCropVersion>
            <exc:MessageTypeVersion>4.0</exc:MessageTypeVersion>
            <exc:IssueDate>${issueDate}</exc:IssueDate>
            <exc:Issuer>
               <exc:ID>${issuerId}</exc:ID>
            </exc:Issuer>
            <exc:Sender>
               <exc:ID>${senderId}</exc:ID>
            </exc:Sender>
            <exc:Receiver>
               <exc:ID>RVO</exc:ID>
            </exc:Receiver>
            <!--Optional:-->
            <exc:SpecifiedDataset>
               <spec:PeriodBeginDate>${periodBeginDate}</spec:PeriodBeginDate>
               <spec:PeriodEndDate>${periodEndDate}</spec:PeriodEndDate>
            </exc:SpecifiedDataset>
         </opv:ExchangedDocument>${options.extraRequestXml || ""}
      </opv:${options.requestName}>
  </soapenv:Body>
</soapenv:Envelope>`
}

/**
 * Constructs the SOAP XML string for the OpvragenBedrijfspercelen request.
 *
 * @param params The parameters for the request.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildBedrijfspercelenRequest(params: SoapRequestParams): string {
  let extraXml = ""
  if (params.farmId) {
    extraXml += `\n         <opv:ThirdPartyFarmID schemeAgencyName="KVK">${escapeXml(params.farmId)}</opv:ThirdPartyFarmID>`
  }

  return buildSoapEnvelope(params, {
    serviceNamespace: "http://www.minez.nl/ws/edicrop/1.0/OpvragenBedrijfspercelen",
    requestName: "OpvragenBedrijfspercelenRequest",
    messageType: "CRPRQBP",
    extraRequestXml: extraXml,
  })
}

/**
 * Shared helper to build the request body for Regelingspercelen (Mest or GLB).
 */
function buildRegelingspercelenRequest(
  params: RegelingspercelenGLBRequestParams,
  options: {
    serviceNamespace: string
    requestName: string
    messageType: string
  },
): string {
  let extraXml = ""

  if (params.mandatedRepresentative) {
    extraXml += `\n         <opv:MandatedRepresentative schemeAgencyName="KVK">${escapeXml(params.mandatedRepresentative)}</opv:MandatedRepresentative>`
  }

  if (params.farmId) {
    extraXml += `\n         <opv:ThirdPartyFarmID schemeAgencyName="KVK">${escapeXml(params.farmId)}</opv:ThirdPartyFarmID>`
  }

  const normalizedMutationDate = normalizeDateTime(params.mutationStartDate)
  if (normalizedMutationDate) {
    extraXml += `\n         <opv:MutationStartDate>${escapeXml(normalizedMutationDate)}</opv:MutationStartDate>`
  }

  return buildSoapEnvelope(params, {
    ...options,
    extraRequestXml: extraXml,
  })
}

/**
 * Constructs the SOAP XML string for the OpvragenRegelingspercelenMest request.
 *
 * @param params The parameters for the request.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRegelingspercelenMestRequest(
  params: RegelingspercelenMestRequestParams,
): string {
  return buildRegelingspercelenRequest(params, {
    serviceNamespace: "http://www.minez.nl/ws/edicrop/1.0/OpvragenRegelingspercelenMEST",
    requestName: "OpvragenRegelingspercelenMESTRequest",
    messageType: "CRPRQRM",
  })
}

/**
 * Constructs the SOAP XML string for the OpvragenRegelingspercelenGLB request.
 *
 * @param params The parameters for the request.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRegelingspercelenGLBRequest(
  params: RegelingspercelenGLBRequestParams,
): string {
  return buildRegelingspercelenRequest(params, {
    serviceNamespace: "http://www.minez.nl/ws/edicrop/1.0/OpvragenRegelingspercelenGLB",
    requestName: "OpvragenRegelingspercelenGLBRequest",
    messageType: "CRPRQRG",
  })
}

/**
 * Parameters for the `raadplegenDieren` request (BMS/I&R DierenWS).
 * Same selection fields as {@link RaadplegenDierenOptions}.
 */
export type RaadplegenDierenRequestParams = Omit<
  RaadplegenDierenOptions,
  "outputFormat" | "enrichResponse"
>

/**
 * Parameters for the `raadplegenDierDetails` request (BMS/I&R DierenWS).
 * Same selection fields as {@link RaadplegenDierDetailsOptions}.
 */
export type RaadplegenDierDetailsRequestParams = Omit<
  RaadplegenDierDetailsOptions,
  "outputFormat" | "enrichResponse"
>

/** Request fields of `raadplegenDieren`, in the order of the `dierenRequestType` sequence in `dieren_v3_0.xsd`. */
const RAADPLEGEN_DIEREN_FIELDS = [
  "selDierSoort",
  "selDierLandcode",
  "selDierLevensnummer",
  "selRelatienummerHouder",
  "selMeldingeenheid",
  "selDierOorspronkelijkeID",
  "selPeilDatum",
  "selPeilDatumHoog",
  "selDierWerknummer",
  "selDierWerknummerHoog",
  "selMoederLandcode",
  "selMoederLevensnummer",
  "selGeboorteDatumLaag",
  "selGeboorteDatumHoog",
  "selDierGeslacht",
  "selVlagsoortCodeReden",
  "indDierMetVlagOverslaan",
  "indExportwaardigheid",
  "selCodeExportwaardigheid",
  "aantal",
] as const satisfies readonly (keyof RaadplegenDierenRequestParams)[]

/** Request fields of `raadplegenDierDetails`, in the order of the `dierDetailsRequestType` sequence in `dieren_v3_0.xsd`. */
const RAADPLEGEN_DIER_DETAILS_FIELDS = [
  "selRelatienummerHouder",
  "selMeldingeenheid",
  "selDierLandcode",
  "selDierLevensnummer",
  "selDierWerknummer",
  "selDierSoort",
  "selNummerGezondheidscertificaat",
  "indVerblijfplaatsen",
  "indBuitenlandseVerblijven",
  "indVlaggen",
  "indNakomelingen",
  "indPaspoorten",
  "indMerken",
  "indRegistratiesEnInstanties",
  "indAndereDatabases",
  "indExportwaardigheid",
  "selCodeExportwaardigheid",
  "aantal",
] as const satisfies readonly (keyof RaadplegenDierDetailsRequestParams)[]

/** Namespace prefix and URI of an I&R webservice schema. */
interface IenrNamespace {
  prefix: string
  uri: string
}

const DIEREN_NAMESPACE: IenrNamespace = {
  prefix: "dier",
  uri: "http://www.ienr.org/schemas/types/dieren_v3_0",
}

const MACHTIGINGEN_NAMESPACE: IenrNamespace = {
  prefix: "mtg",
  uri: "http://www.ienr.org/schemas/types/machtigingen_v3_0",
}

/**
 * Builds an I&R (DierenWS, MachtigingenWS) SOAP request.
 *
 * Authentication is not part of the envelope: I&R uses HTTP Basic auth for ABA and a
 * Bearer token for TVS (Berichtenboek I&R 3.0.7, §2.3.2), both set as HTTP headers.
 *
 * @param namespace The schema namespace of the webservice.
 * @param operation The request element name, e.g. `raadplegenDieren`.
 * @param fields The request fields in XSD order.
 * @param params The values; empty and undefined values are left out. An array value (a field
 * with `maxOccurs="unbounded"`) is written as one element per item.
 * @returns The complete SOAP XML string.
 */
function buildIenrRequest<TParams extends object>(
  namespace: IenrNamespace,
  operation: string,
  fields: readonly (keyof TParams & string)[],
  params: TParams,
): string {
  const { prefix } = namespace
  // requestID is CHAR 20
  const requestId = randomUUID().replaceAll("-", "").slice(0, 20)
  const values = params as Partial<
    Record<keyof TParams & string, string | number | readonly string[]>
  >

  let bodyXml = `    <${prefix}:${operation}>
      <${prefix}:requestID>${requestId}</${prefix}:requestID>`
  for (const field of fields) {
    const value = values[field]
    const items = Array.isArray(value) ? value : [value]
    for (const item of items) {
      if (item === undefined || item === null || item === "") continue
      bodyXml += `\n      <${prefix}:${field}>${escapeXml(String(item))}</${prefix}:${field}>`
    }
  }
  bodyXml += `\n    </${prefix}:${operation}>`

  return `<?xml version="1.0" encoding="utf-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:${prefix}="${namespace.uri}">
  <soapenv:Body>
${bodyXml}
  </soapenv:Body>
</soapenv:Envelope>`
}

/**
 * Constructs the SOAP XML string for the `raadplegenDieren` request (BMS/I&R DierenWS).
 *
 * @param params The selection criteria.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRaadplegenDierenRequest(params: RaadplegenDierenRequestParams): string {
  return buildIenrRequest(DIEREN_NAMESPACE, "raadplegenDieren", RAADPLEGEN_DIEREN_FIELDS, params)
}

/**
 * Constructs the SOAP XML string for the `raadplegenDierDetails` request (BMS/I&R DierenWS).
 *
 * @param params The selection criteria.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRaadplegenDierDetailsRequest(
  params: RaadplegenDierDetailsRequestParams,
): string {
  return buildIenrRequest(
    DIEREN_NAMESPACE,
    "raadplegenDierDetails",
    RAADPLEGEN_DIER_DETAILS_FIELDS,
    params,
  )
}

/**
 * Builds a ReferentieWS (`referentie_v3_0`) SOAP request. Like DierenWS, authentication is
 * sent as HTTP headers, not in the envelope.
 *
 * @param operation The request element name, e.g. `raadplegenLanden`.
 * @param selDomeincode The domain for `raadplegenDomeinen`; left out when undefined.
 * @returns The complete SOAP XML string.
 */
function buildReferentieRequest(operation: string, selDomeincode?: string): string {
  // requestID is CHAR 20
  const requestId = randomUUID().replaceAll("-", "").slice(0, 20)
  const domeinXml =
    selDomeincode === undefined
      ? ""
      : `\n      <ref:selDomeincode>${escapeXml(selDomeincode)}</ref:selDomeincode>`

  return `<?xml version="1.0" encoding="utf-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ref="http://www.ienr.org/schemas/types/referentie_v3_0">
  <soapenv:Body>
    <ref:${operation}>
      <ref:requestID>${requestId}</ref:requestID>${domeinXml}
    </ref:${operation}>
  </soapenv:Body>
</soapenv:Envelope>`
}

/**
 * Constructs the SOAP XML string for the `raadplegenHaarkleuren` request (BMS/I&R ReferentieWS).
 *
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRaadplegenHaarkleurenRequest(): string {
  return buildReferentieRequest("raadplegenHaarkleuren")
}

/**
 * Constructs the SOAP XML string for the `raadplegenLanden` request (BMS/I&R ReferentieWS).
 *
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRaadplegenLandenRequest(): string {
  return buildReferentieRequest("raadplegenLanden")
}

/**
 * Constructs the SOAP XML string for the `raadplegenDiersoorten` request (BMS/I&R ReferentieWS).
 *
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRaadplegenDiersoortenRequest(): string {
  return buildReferentieRequest("raadplegenDiersoorten")
}

/**
 * Constructs the SOAP XML string for the `raadplegenDomeinen` request (BMS/I&R ReferentieWS).
 *
 * @param selDomeincode The domain to query, e.g. `IRD_IND_GESLACHT`.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRaadplegenDomeinenRequest(selDomeincode: string): string {
  return buildReferentieRequest("raadplegenDomeinen", selDomeincode)
}

/**
 * Parameters for the `rdplnHoudersWaarvoorGemachtigd` request (BMS/I&R MachtigingenWS).
 * Same selection fields as {@link RdplnHoudersWaarvoorGemachtigdOptions}.
 */
export type RdplnHoudersWaarvoorGemachtigdRequestParams = Omit<
  RdplnHoudersWaarvoorGemachtigdOptions,
  "outputFormat"
>

/**
 * Request fields of `rdplnHoudersWaarvoorGemachtigd`, in the order of the
 * `rdplnHoudersWaarvoorGemachtigdRequestType` sequence in `machtigingen_v3_0.xsd`.
 */
const RDPLN_HOUDERS_WAARVOOR_GEMACHTIGD_FIELDS = [
  "selNaamHouder",
  "selPlaatsnaamHouder",
  "selPostcodePlaatscodeHouder",
  "selPostcodeLettercodeHouder",
  "selHuisnummerHouder",
  "selRelatienummerHouder",
  "selHouderIdAlternatief",
  "selHouderIdAlternatiefType",
  "aantal",
] as const satisfies readonly (keyof RdplnHoudersWaarvoorGemachtigdRequestParams)[]

/**
 * Constructs the SOAP XML string for the `rdplnHoudersWaarvoorGemachtigd` request
 * (BMS/I&R MachtigingenWS).
 *
 * @param params The selection criteria. Without any, all houders that authorised the user are requested.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRdplnHoudersWaarvoorGemachtigdRequest(
  params: RdplnHoudersWaarvoorGemachtigdRequestParams = {},
): string {
  return buildIenrRequest(
    MACHTIGINGEN_NAMESPACE,
    "rdplnHoudersWaarvoorGemachtigd",
    RDPLN_HOUDERS_WAARVOOR_GEMACHTIGD_FIELDS,
    params,
  )
}

/**
 * Parameters for the `rdplgnMEUBNWaarvoorGemachtigd` request (BMS/I&R MachtigingenWS).
 * Same selection fields as {@link RdplgnMEUBNWaarvoorGemachtigdOptions}.
 */
export type RdplgnMEUBNWaarvoorGemachtigdRequestParams = Omit<
  RdplgnMEUBNWaarvoorGemachtigdOptions,
  "outputFormat"
>

/**
 * Request fields of `rdplgnMEUBNWaarvoorGemachtigd`, in the order of the
 * `rdplnMEUBNWaarvoorGemachtigdRequestType` sequence in `machtigingen_v3_0.xsd`.
 */
const RDPLGN_ME_UBN_WAARVOOR_GEMACHTIGD_FIELDS = [
  "selRelatienummerHouder",
  "selHouderIdAlternatief",
  "selHouderIdAlternatiefType",
  "selNaamHouder",
  "selMeldingeenheid",
  "selPostcodePlaatscodeME",
  "selPostcodeLettercodeME",
  "selHuisnummerME",
  "selPlaatsnaamME",
  "selTypeBedrijfsvestiging",
  "selDierSoort",
  "selPeildatum",
  "selPeildatumHoog",
  "indStalGegevens",
  "indBeheerderGegevens",
  "indDeelnemerGegevens",
  "indPubliekeTaak",
  "aantal",
] as const satisfies readonly (keyof RdplgnMEUBNWaarvoorGemachtigdRequestParams)[]

/**
 * Constructs the SOAP XML string for the `rdplgnMEUBNWaarvoorGemachtigd` request
 * (BMS/I&R MachtigingenWS).
 *
 * @param params The selection criteria.
 * @returns The complete SOAP XML string.
 * @internal
 */
export function buildRdplgnMEUBNWaarvoorGemachtigdRequest(
  params: RdplgnMEUBNWaarvoorGemachtigdRequestParams,
): string {
  return buildIenrRequest(
    MACHTIGINGEN_NAMESPACE,
    "rdplgnMEUBNWaarvoorGemachtigd",
    RDPLGN_ME_UBN_WAARVOOR_GEMACHTIGD_FIELDS,
    params,
  )
}
