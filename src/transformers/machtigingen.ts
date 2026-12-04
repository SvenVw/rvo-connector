import {
  cleanObject,
  ensureArray,
  findResponse,
  handleVerwerkingsresultaat,
  isRecord,
} from "./dieren"
import type { RdplnHoudersWaarvoorGemachtigdJsonResponse } from "../types"

/** A plain object node as produced by xml2js. */
type XmlRecord = Record<string, unknown>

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
    if (isRecord(houder)) houder.machtigingen = ensureArray(houder.machtigingen)
  }
  cleaned.houdergegevens = houdergegevens

  return cleaned as RdplnHoudersWaarvoorGemachtigdJsonResponse
}
