import { getLabel, mapIndicator } from "../utils/codelists"
import { RvoVerwerkingsresultaatError } from "../errors"
import type { EnrichOptions } from "./shared"
import type {
  IenrDescriptiveValues,
  IenrVerwerkingsresultaat,
  RaadplegenDierDetailsJsonResponse,
  RaadplegenDierenJsonResponse,
} from "../types"

/** A plain object node as produced by xml2js. */
type XmlRecord = Record<string, unknown>

/** Fields whose code can be translated to a label with a codelist. */
const ANIMAL_CODE_LOOKUPS: Record<string, string> = {
  dierSoort: "Diersoort",
  selDierSoort: "Diersoort",
  dierGeslacht: "DierGeslacht",
  moederGeslacht: "DierGeslacht",
  selDierGeslacht: "DierGeslacht",
}

/** J/N fields that do not start with `ind` but are J/N indicators (domain `IRD_IND_JA_NEE`). */
const JA_NEE_FIELDS = new Set(["succesIndicator", "merkInGebruik"])

/** Lists in the `raadplegenDierDetails` response that may occur 0..N times. */
const DETAIL_LIST_FIELDS = [
  "dierDetailsVerblijfplaatsen",
  "dierBuitenlandseVerblijven",
  "dierVlaggen",
  "dierNakomelingen",
  "opmerkingenExportwaardigheid",
  "paspoortGegevens",
  "merkGegevens",
  "registratiesEnInstanties",
] as const

/**
 * Checks whether a value is a plain (non-array) object.
 *
 * @param value The value to check.
 * @returns True if the value is a non-null, non-array object.
 */
function isRecord(value: unknown): value is XmlRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Checks whether a field is a J/N indicator.
 *
 * @param key The field name.
 * @returns True for `ind*` fields and the known J/N fields.
 */
function isJaNeeField(key: string): boolean {
  return /^ind[A-Z]/.test(key) || JA_NEE_FIELDS.has(key)
}

/**
 * Checks whether an xml2js node only carries an `xsi:nil="true"` attribute.
 *
 * @param attributes The `$` attributes of the node.
 * @returns True if the element is nil.
 */
function isNil(attributes: unknown): boolean {
  if (!isRecord(attributes)) return false
  return attributes["xsi:nil"] === "true" || attributes["nil"] === "true"
}

/**
 * Normalises a value that may occur once or multiple times to an array.
 *
 * @param value A single value, an array or nothing.
 * @returns The value(s) as an array; empty if the value is absent.
 */
export function ensureArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return []
  if (Array.isArray(value)) return value
  return [value]
}

/**
 * Removes xml2js artifacts: flattens text nodes (`{ _: "value", $: {...} }`) to their text,
 * converts `xsi:nil="true"` elements to `null` and other attribute-only (empty) elements to `""`.
 *
 * @param value The xml2js node.
 * @returns The cleaned value.
 */
function cleanObject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cleanObject)
  if (!isRecord(value)) return value

  const keys = Object.keys(value)
  if (keys.every((k) => k === "_" || k === "$")) {
    if ("_" in value) return cleanObject(value._)
    // Attribute-only element (e.g. only namespace declarations): empty value
    return isNil(value.$) ? null : ""
  }

  const cleaned: XmlRecord = {}
  for (const [key, child] of Object.entries(value)) {
    if (key === "$") continue
    cleaned[key] = cleanObject(child)
  }
  return cleaned
}

/**
 * Adds a `descriptiveValues` object to every record: codelist labels for code fields and
 * booleans for J/N indicator fields.
 *
 * @param value The cleaned value.
 * @returns The enriched value.
 */
function enrichAnimal(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(enrichAnimal)
  if (!isRecord(value)) return value

  const enriched: XmlRecord = {}
  const descriptiveValues: IenrDescriptiveValues = {}

  for (const [key, child] of Object.entries(value)) {
    const enrichedChild = enrichAnimal(child)
    enriched[key] = enrichedChild

    if (typeof enrichedChild !== "string") continue

    const lookupList = ANIMAL_CODE_LOOKUPS[key]
    const label = lookupList ? getLabel(lookupList, enrichedChild) : undefined
    if (label) {
      descriptiveValues[key] = label
    } else if (isJaNeeField(key)) {
      descriptiveValues[key] = mapIndicator(enrichedChild)
    }
  }

  if (Object.keys(descriptiveValues).length > 0) {
    enriched.descriptiveValues = descriptiveValues
  }

  return enriched
}

/**
 * Finds the response element in a parsed SOAP envelope.
 *
 * @param response The parsed xml2js result.
 * @param responseName The name of the response element.
 * @returns The response element, or undefined if absent.
 */
function findResponse(response: unknown, responseName: string): XmlRecord | undefined {
  const body =
    isRecord(response) && isRecord(response.Envelope) ? response.Envelope.Body : undefined
  const root = isRecord(body) ? body[responseName] : undefined
  return isRecord(root) ? root : undefined
}

/**
 * Normalises the `verwerkingsresultaat` and throws on a blocking error.
 *
 * @param root The cleaned response element, modified in place.
 * @throws RvoVerwerkingsresultaatError if `succesIndicator` is `N` and `soortFoutIndicator` is `F`.
 */
function handleVerwerkingsresultaat(root: XmlRecord): void {
  const resultaat = root.verwerkingsresultaat
  if (!isRecord(resultaat)) return

  resultaat.overigeControleResultaten = ensureArray(resultaat.overigeControleResultaten)
  resultaat.opmerkingen = ensureArray(resultaat.opmerkingen)

  const { succesIndicator, soortFoutIndicator, foutcode, foutmelding } =
    resultaat as Partial<IenrVerwerkingsresultaat>
  if (succesIndicator === "N" && soortFoutIndicator === "F") {
    throw new RvoVerwerkingsresultaatError({
      foutcode: foutcode ?? undefined,
      foutmelding: foutmelding ?? undefined,
      soortFoutIndicator,
    })
  }
}

/**
 * Makes sure all detail lists of an animal are arrays.
 *
 * @param record The cleaned response element or an `overigeDieren` item, modified in place.
 */
function normaliseDetailLists(record: XmlRecord): void {
  for (const field of DETAIL_LIST_FIELDS) {
    record[field] = ensureArray(record[field])
  }
}

/**
 * Transforms a parsed `raadplegenDierenResponse` (BMS/I&R DierenWS) into clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @param options Enrichment options.
 * @returns The cleaned response with `dieren` always as an array.
 * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error.
 */
export function transformRaadplegenDieren(
  response: unknown,
  options: EnrichOptions = {},
): RaadplegenDierenJsonResponse {
  const root = findResponse(response, "raadplegenDierenResponse")
  if (!root) return { dieren: [] }

  const cleaned = cleanObject(root) as XmlRecord
  handleVerwerkingsresultaat(cleaned)

  const dieren = ensureArray(cleaned.dieren)
  for (const dier of dieren) {
    if (isRecord(dier)) {
      dier.opmerkingenExportwaardigheid = ensureArray(dier.opmerkingenExportwaardigheid)
    }
  }
  cleaned.dieren = dieren

  const result = options.enrichResponse ? enrichAnimal(cleaned) : cleaned
  return result as RaadplegenDierenJsonResponse
}

/**
 * Transforms a parsed `raadplegenDierDetailsResponse` (BMS/I&R DierenWS) into clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @param options Enrichment options.
 * @returns The cleaned response with all detail lists (and `overigeDieren`) as arrays.
 * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error.
 */
export function transformRaadplegenDierDetails(
  response: unknown,
  options: EnrichOptions = {},
): RaadplegenDierDetailsJsonResponse {
  const root = findResponse(response, "raadplegenDierDetailsResponse")
  if (!root) {
    const empty: XmlRecord = { overigeDieren: [] }
    normaliseDetailLists(empty)
    return empty as RaadplegenDierDetailsJsonResponse
  }

  const cleaned = cleanObject(root) as XmlRecord
  handleVerwerkingsresultaat(cleaned)
  normaliseDetailLists(cleaned)

  const overigeDieren = ensureArray(cleaned.overigeDieren)
  for (const dier of overigeDieren) {
    if (isRecord(dier)) normaliseDetailLists(dier)
  }
  cleaned.overigeDieren = overigeDieren

  const result = options.enrichResponse ? enrichAnimal(cleaned) : cleaned
  return result as RaadplegenDierDetailsJsonResponse
}
