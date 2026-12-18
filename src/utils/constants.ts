/**
 * Default timeout for RVO API requests (SOAP calls and auth token exchange).
 * 30 seconds (30000ms).
 */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30000

/**
 * How long a failed load of the I&R ReferentieWS code lists (for `enrichResponse`) is remembered
 * before the next attempt, so a lasting failure does not repeat the requests to RVO on every call.
 * 5 minutes (300000ms).
 */
export const IENR_CODELISTS_RETRY_MS = 5 * 60 * 1000
