import {
  cleanObject,
  ensureArray,
  findResponse,
  handleVerwerkingsresultaat,
  isRecord,
} from "./dieren"
import type {
  RdplgnMEUBNWaarvoorGemachtigdJsonResponse,
  RdplnHoudersWaarvoorGemachtigdJsonResponse,
} from "../types"

/** A plain object node as produced by xml2js. */
type XmlRecord = Record<string, unknown>

/**
 * Sets a 0..1 nested element to `null` when RVO sent it empty (`<adres/>`, cleaned to `""`), as
 * its type promises an object or `null`.
 *
 * @param record The record that holds the element.
 * @param field The name of the element.
 */
function emptyToNull(record: XmlRecord, field: string): void {
  if (record[field] === "") record[field] = null
}

/**
 * Transforms a parsed `rdplnHoudersWaarvoorGemachtigdResponse` (BMS/I&R MachtigingenWS) into
 * clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @returns The cleaned response with `houdergegevens` and their `machtigingen` always as arrays.
 * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error, e.g. IRD-00213 when the
 * user is not authorised by the selected houder.
 */
export function transformRdplnHoudersWaarvoorGemachtigd(
  response: unknown,
): RdplnHoudersWaarvoorGemachtigdJsonResponse {
  const root = findResponse(response, "rdplnHoudersWaarvoorGemachtigdResponse")
  if (!root) return { houdergegevens: [] }

  const cleaned = cleanObject(root) as XmlRecord
  handleVerwerkingsresultaat(cleaned)

  const houdergegevens = ensureArray(cleaned.houdergegevens)
  for (const houder of houdergegevens) {
    if (!isRecord(houder)) continue
    houder.machtigingen = ensureArray(houder.machtigingen)
    for (const machtiging of houder.machtigingen as unknown[]) {
      if (isRecord(machtiging)) emptyToNull(machtiging, "overeenkomst")
    }
  }
  cleaned.houdergegevens = houdergegevens

  return cleaned as RdplnHoudersWaarvoorGemachtigdJsonResponse
}

/** The 0..N lists of a meldingeenheid in `meldingeenheidgegevensType`. */
const MELDINGEENHEID_LIST_FIELDS = [
  "diersoortgegevens",
  "stalgegevens",
  "beheerdergegevens",
  "betrokkenHouderGegevens",
] as const

/**
 * Normalises one meldingeenheid in place: its 0..N lists (and the stalkenmerken of each stal)
 * become arrays, and an empty beheerder `adres` or `postcode` becomes `null`.
 *
 * @param meldingeenheid A cleaned `meldingeenheidgegevens` item.
 */
function normaliseMeldingeenheid(meldingeenheid: XmlRecord): void {
  for (const field of MELDINGEENHEID_LIST_FIELDS) {
    meldingeenheid[field] = ensureArray(meldingeenheid[field])
  }
  for (const stal of meldingeenheid.stalgegevens as unknown[]) {
    if (isRecord(stal)) stal.stalkenmerken = ensureArray(stal.stalkenmerken)
  }
  for (const beheerder of meldingeenheid.beheerdergegevens as unknown[]) {
    if (!isRecord(beheerder)) continue
    emptyToNull(beheerder, "adres")
    if (isRecord(beheerder.adres)) emptyToNull(beheerder.adres, "postcode")
  }
}

/**
 * Transforms a parsed `rdplgnMEUBNWaarvoorGemachtigdResponse` (BMS/I&R MachtigingenWS) into
 * clean JSON.
 *
 * @param response The parsed xml2js result of the SOAP response.
 * @returns The cleaned response with `meldingeenheidgegevens` and all its lists always as arrays.
 * @throws RvoVerwerkingsresultaatError if RVO reports a blocking error, e.g. when the user is not
 * authorised for the selection.
 */
export function transformRdplgnMEUBNWaarvoorGemachtigd(
  response: unknown,
): RdplgnMEUBNWaarvoorGemachtigdJsonResponse {
  const root = findResponse(response, "rdplgnMEUBNWaarvoorGemachtigdResponse")
  if (!root) return { meldingeenheidgegevens: [] }

  const cleaned = cleanObject(root) as XmlRecord
  handleVerwerkingsresultaat(cleaned)

  const meldingeenheden = ensureArray(cleaned.meldingeenheidgegevens)
  for (const meldingeenheid of meldingeenheden) {
    if (isRecord(meldingeenheid)) normaliseMeldingeenheid(meldingeenheid)
  }
  cleaned.meldingeenheidgegevens = meldingeenheden

  return cleaned as RdplgnMEUBNWaarvoorGemachtigdJsonResponse
}
