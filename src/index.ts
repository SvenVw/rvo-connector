/**
 * @nmi-agro/rvo-connector
 *
 * A TypeScript library for interacting with RVO agricultural webservices (e.g. EDI-Crop).
 * Supports both TVS (OAuth 2.0 / eHerkenning) and ABA authentication.
 */

export * from "./types"
export * from "./client"
export { RvoSoapFaultError, type RvoSoapFault, type RvoSoapFaultContext } from "./errors"
export { DEFAULT_REQUEST_TIMEOUT_MS } from "./utils/constants"
export {
  buildBedrijfspercelenRequest,
  buildRegelingspercelenMestRequest,
  buildRaadplegenDierenRequest,
  buildRaadplegenDierDetailsRequest,
  type SoapRequestParams,
  type RegelingspercelenMestRequestParams,
} from "./soap/builder"
