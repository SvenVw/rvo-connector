import { cleanObject, ensureArray, findResponse, isRecord } from "./dieren"
import type {
  IenrValue,
  RaadplegenDiersoortenJsonResponse,
  RaadplegenDomeinenJsonResponse,
  RaadplegenHaarkleurenJsonResponse,
  RaadplegenLandenJsonResponse,
} from "../types"

/** A plain object node as produced by xml2js. */
type XmlRecord = Record<string, unknown>

/**
 * Cleans a ReferentieWS response and makes sure the given list fields are arrays.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @param responseName The name of the response element.
 * @param listField The repeated element holding the codes.
 * @returns The cleaned response element, with `listField` as an array.
 */
function transformReferentie(
  response: unknown,
  responseName: string,
  listField: string,
): XmlRecord {
  const root = findResponse(response, responseName)
  const cleaned = root ? (cleanObject(root) as XmlRecord) : {}
  cleaned[listField] = ensureArray(cleaned[listField])
  return cleaned
}

/**
 * Transforms a parsed `raadplegenHaarkleurenResponse` (BMS/I&R ReferentieWS) into clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @returns The cleaned response with `haarkleur` always as an array.
 */
export function transformRaadplegenHaarkleuren(
  response: unknown,
): RaadplegenHaarkleurenJsonResponse {
  return transformReferentie(
    response,
    "raadplegenHaarkleurenResponse",
    "haarkleur",
  ) as RaadplegenHaarkleurenJsonResponse
}

/**
 * Transforms a parsed `raadplegenLandenResponse` (BMS/I&R ReferentieWS) into clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @returns The cleaned response with `land` always as an array.
 */
export function transformRaadplegenLanden(response: unknown): RaadplegenLandenJsonResponse {
  return transformReferentie(
    response,
    "raadplegenLandenResponse",
    "land",
  ) as RaadplegenLandenJsonResponse
}

/**
 * Transforms a parsed `raadplegenDiersoortenResponse` (BMS/I&R ReferentieWS) into clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @returns The cleaned response with `diersoorten` and its nested lists always as arrays.
 */
export function transformRaadplegenDiersoorten(
  response: unknown,
): RaadplegenDiersoortenJsonResponse {
  const cleaned = transformReferentie(response, "raadplegenDiersoortenResponse", "diersoorten")
  for (const diersoort of cleaned.diersoorten as unknown[]) {
    if (!isRecord(diersoort)) continue
    diersoort.diersoortProductiedoel = ensureArray(diersoort.diersoortProductiedoel)
    diersoort.childDiersoortenMeldbaar = ensureArray(diersoort.childDiersoortenMeldbaar)
  }
  return cleaned as RaadplegenDiersoortenJsonResponse
}

/**
 * Transforms a parsed `raadplegenDomeinenResponse` (BMS/I&R ReferentieWS) into clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @returns The cleaned response with `domein` always as an array.
 */
export function transformRaadplegenDomeinen(response: unknown): RaadplegenDomeinenJsonResponse {
  return transformReferentie(
    response,
    "raadplegenDomeinenResponse",
    "domein",
  ) as RaadplegenDomeinenJsonResponse
}

/**
 * Builds a code -> label map from a ReferentieWS list. Items without a code or label are skipped.
 *
 * @param items The list items, e.g. the `land` list of `raadplegenLanden`.
 * @param labelField The field holding the label, e.g. `naam` or `omschrijving`.
 * @returns The labels by code.
 */
export function toCodeLabels<TItem extends { code?: IenrValue }>(
  items: readonly TItem[],
  labelField: keyof TItem & string,
): ReadonlyMap<string, string> {
  const labels = new Map<string, string>()
  for (const item of items) {
    const label = item[labelField]
    if (item.code && typeof label === "string" && label !== "") labels.set(item.code, label)
  }
  return labels
}
