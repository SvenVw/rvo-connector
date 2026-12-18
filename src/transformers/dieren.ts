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

/**
 * Code lists used to label DierenWS fields. `Diersoort` and `DierGeslacht` also exist in the
 * built-in `codelists.json`; the others only come from I&R ReferentieWS.
 */
export type IenrCodelistName = "Diersoort" | "DierGeslacht" | "Haarkleur" | "Land" | "RedenEinde"

/** Code lists loaded from I&R ReferentieWS: code -> label, per list. */
export type IenrCodelists = Partial<Record<IenrCodelistName, ReadonlyMap<string, string>>>

/** Enrichment options of the DierenWS transformers. */
export interface IenrEnrichOptions extends EnrichOptions {
  /** Live code lists; codes not found here fall back to the built-in labels. */
  codelists?: IenrCodelists
}

/** Fields whose code can be translated to a label with a codelist (types from `dieren_v3_0.xsd`). */
const ANIMAL_CODE_LOOKUPS: Record<string, IenrCodelistName> = {
  dierSoort: "Diersoort",
  selDierSoort: "Diersoort",
  dierGeslacht: "DierGeslacht",
  moederGeslacht: "DierGeslacht",
  selDierGeslacht: "DierGeslacht",
  // haarkleurCodeType
  dierHaarkleur: "Haarkleur",
  moederHaarkleur: "Haarkleur",
  // landcodeType and EUlandcodeType
  dierLandcode: "Land",
  moederLandcode: "Land",
  selDierLandcode: "Land",
  selMoederLandcode: "Land",
  dierLandcodeAlias: "Land",
  dierAliasLandcode: "Land",
  dierTijdelijkLandcode: "Land",
  dierVervangenLandcode: "Land",
  dierHerkomstLandcode: "Land",
  dierOorsprongLandcode: "Land",
  buitenlandcodePaspoort: "Land",
  // domain IRD_CODE_REDEN_EINDE_DIR
  dierRedenEinde: "RedenEinde",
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
export function isRecord(value: unknown): value is XmlRecord {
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
 * Checks whether an xml2js node carries an `xsi:nil="true"` attribute. Attribute names keep
 * their prefix, and I&R does not always use `xsi` for the XMLSchema-instance namespace.
 *
 * @param attributes The `$` attributes of the node.
 * @returns True if the element is nil.
 */
function isNil(attributes: unknown): boolean {
  if (!isRecord(attributes)) return false
  return Object.entries(attributes).some(
    ([name, value]) =>
      (name === "nil" || name.endsWith(":nil")) && (value === "true" || value === "1"),
  )
}

/**
 * Normalises a value that may occur once or multiple times to an array.
 *
 * @param value A single value, an array or nothing.
 * @returns The value(s) as an array; empty if the value is absent or an empty element (`""`).
 */
export function ensureArray<T>(value: T | T[] | undefined | null): T[] {
  // An empty list element (`<opmerkingen/>`, possibly with only namespace declarations) is
  // cleaned to "", which is not an item
  if (value === undefined || value === null || value === "") return []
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
export function cleanObject(value: unknown): unknown {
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
 * @param codelists Live code lists; codes not found there use the built-in labels.
 * @returns The enriched value.
 */
function enrichAnimal(value: unknown, codelists: IenrCodelists = {}): unknown {
  if (Array.isArray(value)) return value.map((item) => enrichAnimal(item, codelists))
  if (!isRecord(value)) return value

  const enriched: XmlRecord = {}
  const descriptiveValues: IenrDescriptiveValues = {}

  for (const [key, child] of Object.entries(value)) {
    const enrichedChild = enrichAnimal(child, codelists)
    enriched[key] = enrichedChild

    if (typeof enrichedChild !== "string") continue

    const lookupList = ANIMAL_CODE_LOOKUPS[key]
    const label = lookupList
      ? (codelists[lookupList]?.get(enrichedChild) ?? getLabel(lookupList, enrichedChild))
      : undefined
    if (label) {
      descriptiveValues[key] = label
    } else if (isJaNeeField(key) && (enrichedChild === "J" || enrichedChild === "N")) {
      // Not every `ind*` field is J/N: e.g. `indExportwaardigheid` holds an IRD_TYPE_MELDING
      // code (EXP, AAN, ...). Other values stay as RVO sent them, without a descriptive value.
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
export function findResponse(response: unknown, responseName: string): XmlRecord | undefined {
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
export function handleVerwerkingsresultaat(root: XmlRecord): void {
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
 * @param options Enrichment options and the live code lists.
 * @returns The cleaned response with `dieren` always as an array.
 * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error.
 */
export function transformRaadplegenDieren(
  response: unknown,
  options: IenrEnrichOptions = {},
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

  const result = options.enrichResponse ? enrichAnimal(cleaned, options.codelists) : cleaned
  return result as RaadplegenDierenJsonResponse
}

/**
 * Transforms a parsed `raadplegenDierDetailsResponse` (BMS/I&R DierenWS) into clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @param options Enrichment options and the live code lists.
 * @returns The cleaned response with all detail lists (and `overigeDieren`) as arrays.
 * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error.
 */
export function transformRaadplegenDierDetails(
  response: unknown,
  options: IenrEnrichOptions = {},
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

  const result = options.enrichResponse ? enrichAnimal(cleaned, options.codelists) : cleaned
  return result as RaadplegenDierDetailsJsonResponse
}
