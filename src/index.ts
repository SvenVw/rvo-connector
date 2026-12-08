/**
 * @nmi-agro/rvo-connector
 *
 * A TypeScript library for interacting with RVO agricultural webservices (e.g. EDI-Crop).
 * Supports both TVS (OAuth 2.0 / eHerkenning) and ABA authentication.
 */

export * from "./types"
export * from "./client"
export {
  RvoSoapFaultError,
  RvoVerwerkingsresultaatError,
  type RvoSoapFault,
  type RvoSoapFaultContext,
} from "./errors"
export { DEFAULT_REQUEST_TIMEOUT_MS } from "./utils/constants"
export {
  buildBedrijfspercelenRequest,
  buildRegelingspercelenMestRequest,
  buildRaadplegenDierenRequest,
  buildRaadplegenDierDetailsRequest,
  buildRaadplegenHaarkleurenRequest,
  buildRaadplegenLandenRequest,
  buildRaadplegenDiersoortenRequest,
  buildRaadplegenDomeinenRequest,
  buildRdplnHoudersWaarvoorGemachtigdRequest,
  buildRdplgnMEUBNWaarvoorGemachtigdRequest,
  type SoapRequestParams,
  type RegelingspercelenMestRequestParams,
  type RaadplegenDierenRequestParams,
  type RaadplegenDierDetailsRequestParams,
  type RdplnHoudersWaarvoorGemachtigdRequestParams,
  type RdplgnMEUBNWaarvoorGemachtigdRequestParams,
} from "./soap/builder"
