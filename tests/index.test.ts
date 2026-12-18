import { describe, it, expect, vi, beforeEach, beforeAll, onTestFinished } from "vitest"
import { RvoClient, RvoSoapFaultError, RvoVerwerkingsresultaatError } from "../src/index"
import { IENR_CODELISTS_RETRY_MS } from "../src/utils/constants"
import "dotenv/config"

global.fetch = vi.fn()

vi.mock("jsonwebtoken", () => ({
  default: {
    sign: vi.fn(() => "mocked-jwt"),
  },
}))

// Load credentials from env
const ABA_USERNAME = process.env.ABA_USERNAME
const ABA_PASSWORD = process.env.ABA_PASSWORD
const TVS_CLIENT_ID = process.env.CLIENT_ID
const TVS_CLIENT_NAME = process.env.CLIENT_NAME
const TVS_REDIRECT_URI = process.env.REDIRECT_URI
const PKIO_PRIVATE_KEY = process.env.PKIO_PRIVATE_KEY

describe("RvoClient (Acceptance Environment)", () => {
  beforeAll(() => {
    const missingEnvVars: string[] = []
    if (!ABA_USERNAME) missingEnvVars.push("ABA_USERNAME")
    if (!ABA_PASSWORD) missingEnvVars.push("ABA_PASSWORD")
    if (!TVS_CLIENT_ID) missingEnvVars.push("CLIENT_ID")
    if (!TVS_CLIENT_NAME) missingEnvVars.push("CLIENT_NAME")
    if (!TVS_REDIRECT_URI) missingEnvVars.push("REDIRECT_URI")
    if (!PKIO_PRIVATE_KEY) missingEnvVars.push("PKIO_PRIVATE_KEY")

    if (missingEnvVars.length > 0) {
      throw new Error(
        `Required environment variables are not set for tests: ${missingEnvVars.join(", ")}. ` +
          "Please provide them (e.g., in a .env file or as shell variables) " +
          "to run these acceptance tests. Refer to the project documentation for details.",
      )
    }
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("ABA Authentication", () => {
    it("should send a SOAP request with UsernameToken header to acceptance endpoint", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        aba: {
          username: ABA_USERNAME!,
          password: ABA_PASSWORD!,
        },
      })

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () => "<xml>response</xml>",
      })

      await client.opvragenBedrijfspercelen({ farmId: "12345678" })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, config] = mockFetch.mock.calls[0]

      expect(url).toBe("https://edicrop-s-acc.rvo.nl/edicrop/EdiCropService")
      expect(config.body).toContain(`<Username>${ABA_USERNAME}</Username>`)
      expect(config.body).toContain(`<exc:ID>${TVS_CLIENT_NAME}</exc:ID>`)
    })
  })

  describe("TVS Authentication", () => {
    const tvsConfig = {
      clientId: TVS_CLIENT_ID!,
      redirectUri: TVS_REDIRECT_URI!,
      pkioPrivateKey: PKIO_PRIVATE_KEY!,
    }

    it("should send a SOAP request with Bearer token to acceptance endpoint", async () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })
      client.setAccessToken("fake-access-token")

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () => "<xml>response</xml>",
      })

      await client.opvragenBedrijfspercelen({ farmId: "87654321" })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, config] = mockFetch.mock.calls[0]

      expect(url).toBe("https://edicrop-s-acc.rvo.nl/edicrop/EdiCrop-WebService/v2")
      expect(config.headers["Authorization"]).toBe("Bearer fake-access-token")
      expect(config.body).not.toContain("<UsernameToken>")
    })

    it("should send a SOAP request to the production endpoint", async () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "production",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })
      client.setAccessToken("fake-access-token")

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () => "<xml>response</xml>",
      })

      await client.opvragenBedrijfspercelen({ farmId: "87654321" })

      const [url] = mockFetch.mock.calls[0]
      expect(url).toBe("https://edicrop-s.rvo.nl/edicrop/EdiCrop-WebService/v2")
    })

    it("getAuthorizationUrl should return acceptance URL with correct default scopes", () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })
      const authUrl = client.getAuthorizationUrl() // Defaults to 'opvragenBedrijfspercelen'

      expect(authUrl).toContain("https://pp2.toegang.overheid.nl/kvo/authorize")

      const urlParams = new URLSearchParams(authUrl.split("?")[1])
      const actualScope = urlParams.get("scope")

      const expectedEherkenningScope =
        "urn:nl-eid-gdi:1.0:ServiceUUID:44345953-4138-4f53-3454-593459414d45"
      const expectedServiceScope = "RVO-WS.GEO.bp.lezen"
      const expectedFullScope = `${expectedServiceScope} ${expectedEherkenningScope}`

      expect(actualScope).toBe(expectedFullScope)
    })

    it("getAuthorizationUrl should support requesting multiple services uniquely", () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })
      const authUrl = client.getAuthorizationUrl({
        services: [
          "opvragenBedrijfspercelen",
          "opvragenRegelingspercelenMest",
          "opvragenRegelingspercelenGLB",
        ],
      })

      const urlParams = new URLSearchParams(authUrl.split("?")[1])
      const actualScope = urlParams.get("scope")

      const expectedEherkenningScope =
        "urn:nl-eid-gdi:1.0:ServiceUUID:44345953-4138-4f53-3454-593459414d45"
      // Notice that rp.lezen is deduplicated (both mest and glb share the same scope)
      const expectedServiceScopes = "RVO-WS.GEO.bp.lezen RVO-WS.GEO.rp.lezen"
      const expectedFullScope = `${expectedServiceScopes} ${expectedEherkenningScope}`

      expect(actualScope).toBe(expectedFullScope)
    })

    it.each(["acceptance", "production"] as const)(
      "getAuthorizationUrl should use the I&R ServiceUUID and scopes for I&R services (%s)",
      (environment) => {
        const client = new RvoClient({
          authMode: "TVS",
          environment,
          clientId: TVS_CLIENT_ID!,
          clientName: TVS_CLIENT_NAME!,
          tvs: tvsConfig,
        })
        const authUrl = client.getAuthorizationUrl({
          services: ["raadplegenDieren", "raadplegenDomeinen", "rdplgnMEUBNWaarvoorGemachtigd"],
        })

        const urlParams = new URLSearchParams(authUrl.split("?")[1])
        expect(urlParams.get("scope")).toBe(
          "RVO-WS.IenR.Raadplegen RVO-WS.IenR.Machtigingen urn:nl-eid-gdi:1.0:ServiceUUID:197a0939-b16b-4cdd-91fc-aa065eeab303",
        )
      },
    )

    it("getAuthorizationUrl should throw when EDI-Crop and I&R services are mixed", () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })

      expect(() =>
        client.getAuthorizationUrl({
          services: ["opvragenBedrijfspercelen", "raadplegenDieren"],
        }),
      ).toThrow(/cannot share one login/)
    })

    it("getAuthorizationUrl should fallback to default service if services array is empty", () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })
      const authUrl = client.getAuthorizationUrl({
        services: [],
      })

      const urlParams = new URLSearchParams(authUrl.split("?")[1])
      const actualScope = urlParams.get("scope")

      const expectedEherkenningScope =
        "urn:nl-eid-gdi:1.0:ServiceUUID:44345953-4138-4f53-3454-593459414d45"
      const expectedServiceScope = "RVO-WS.GEO.bp.lezen"
      const expectedFullScope = `${expectedServiceScope} ${expectedEherkenningScope}`

      expect(actualScope).toBe(expectedFullScope)
    })

    it("getAuthorizationUrl should support the deprecated 'service' property (backward compatibility)", () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })
      const authUrl = client.getAuthorizationUrl({
        service: "opvragenRegelingspercelenMest",
      })

      const urlParams = new URLSearchParams(authUrl.split("?")[1])
      const actualScope = urlParams.get("scope")

      const expectedEherkenningScope =
        "urn:nl-eid-gdi:1.0:ServiceUUID:44345953-4138-4f53-3454-593459414d45"
      const expectedServiceScope = "RVO-WS.GEO.rp.lezen"
      const expectedFullScope = `${expectedServiceScope} ${expectedEherkenningScope}`

      expect(actualScope).toBe(expectedFullScope)
    })

    it("should work with tvs.clientId and no root clientId", async () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientName: TVS_CLIENT_NAME!,
        tvs: tvsConfig,
      })
      const authUrl = client.getAuthorizationUrl()
      expect(authUrl).toContain(`client_id=${TVS_CLIENT_ID}`)
    })

    it("should fallback to root clientId if tvs.clientId is missing (backward compatibility)", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: "fallback-id",
        clientName: TVS_CLIENT_NAME!,
        tvs: {
          redirectUri: TVS_REDIRECT_URI!,
          pkioPrivateKey: PKIO_PRIVATE_KEY!,
        },
      })
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("Deprecation Warning"))
      const authUrl = client.getAuthorizationUrl()
      expect(authUrl).toContain("client_id=fallback-id")
      warnSpy.mockRestore()
    })
  })

  describe("Timeout Behavior", () => {
    it("should timeout when requestTimeoutMs is exceeded", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        aba: {
          username: ABA_USERNAME!,
          password: ABA_PASSWORD!,
        },
        requestTimeoutMs: 50, // Short timeout for testing
      })

      const mockFetch = global.fetch as any
      mockFetch.mockImplementation((url: string, options: any) => {
        return new Promise((resolve, reject) => {
          if (options.signal) {
            if (options.signal.aborted) {
              const error = new Error("The operation was aborted")
              error.name = "AbortError"
              reject(error)
              return
            }
            options.signal.addEventListener("abort", () => {
              const error = new Error("The operation was aborted")
              error.name = "AbortError"
              reject(error)
            })
          }
        })
      })

      await expect(client.opvragenBedrijfspercelen({ farmId: "123" })).rejects.toThrow(
        "Request to RVO service timed out after 50ms",
      )
    })
  })

  describe("logXml", () => {
    const makeClient = (logXml?: "none" | "request" | "response" | "both") =>
      new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: "id",
        clientName: "name",
        aba: { username: "user", password: "s3cret-pw" },
        ...(logXml ? { logXml } : {}),
      })

    const mockResponse = (ok = true, status = 200) => {
      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({ ok, status, text: async () => "<xml>response</xml>" })
      return mockFetch
    }

    const debugMessages = (spy: any): string[] => spy.mock.calls.map((c: unknown[]) => String(c[0]))

    it("should not log by default", async () => {
      const spy = vi.spyOn(console, "debug").mockImplementation(() => {})
      mockResponse()
      await makeClient().opvragenBedrijfspercelen({ farmId: "12345678" })
      expect(spy).not.toHaveBeenCalled()
      spy.mockRestore()
    })

    it("should log only the request for 'request'", async () => {
      const spy = vi.spyOn(console, "debug").mockImplementation(() => {})
      mockResponse()
      await makeClient("request").opvragenBedrijfspercelen({ farmId: "12345678" })
      const messages = debugMessages(spy)
      expect(messages).toHaveLength(1)
      expect(messages[0]).toContain("SOAP request")
      spy.mockRestore()
    })

    it("should log only the response for 'response'", async () => {
      const spy = vi.spyOn(console, "debug").mockImplementation(() => {})
      mockResponse()
      await makeClient("response").opvragenBedrijfspercelen({ farmId: "12345678" })
      const messages = debugMessages(spy)
      expect(messages).toHaveLength(1)
      expect(messages[0]).toContain("SOAP response (200)")
      expect(messages[0]).toContain("<xml>response</xml>")
      spy.mockRestore()
    })

    it("should log request and response for 'both' and redact the password", async () => {
      const spy = vi.spyOn(console, "debug").mockImplementation(() => {})
      const mockFetch = mockResponse()
      await makeClient("both").opvragenBedrijfspercelen({ farmId: "12345678" })
      const messages = debugMessages(spy)
      expect(messages).toHaveLength(2)
      expect(messages[0]).toContain("<Password>***</Password>")
      expect(messages[0]).not.toContain("s3cret-pw")
      expect(mockFetch.mock.calls[0][1].body).toContain("s3cret-pw")
      spy.mockRestore()
    })

    it("should log the response on a non-OK status and still throw", async () => {
      const spy = vi.spyOn(console, "debug").mockImplementation(() => {})
      mockResponse(false, 500)
      await expect(
        makeClient("response").opvragenBedrijfspercelen({ farmId: "12345678" }),
      ).rejects.toThrow("Request failed: 500")
      expect(debugMessages(spy)[0]).toContain("SOAP response (500)")
      spy.mockRestore()
    })

    it("should throw on an invalid logXml value", () => {
      expect(() => makeClient("bogus" as any)).toThrow("logXml must be one of")
    })
  })

  describe("SOAP faults", () => {
    const EDI009_FAULT = `<?xml version='1.0' encoding='UTF-8'?><S:Envelope xmlns:S="http://schemas.xmlsoap.org/soap/envelope/"><S:Body><ns0:Fault xmlns:ns0="http://schemas.xmlsoap.org/soap/envelope/"><faultcode>ns0:Server</faultcode><faultstring>Toegang geweigerd. U bent niet gemachtigd om deze actie uit te voeren.</faultstring><detail><ns1:EdiCropExceptionFault xmlns:ns1="http://www.minez.nl/ws/edicrop/1.0/EdiCropException"><code>EDI009</code><description>Toegang geweigerd. U bent niet gemachtigd om deze actie uit te voeren.</description></ns1:EdiCropExceptionFault></detail></ns0:Fault></S:Body></S:Envelope>`

    const makeClient = () =>
      new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: "id",
        clientName: "name",
        aba: { username: "user", password: "pw" },
      })

    const mockFault = (status = 500) => {
      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({ ok: status < 400, status, text: async () => EDI009_FAULT })
    }

    it("should throw an RvoSoapFaultError with a farmId hint when farmId was sent", async () => {
      mockFault()
      const error = await makeClient()
        .opvragenBedrijfspercelen({ farmId: "12345678" })
        .catch((e: unknown) => e)

      expect(error).toBeInstanceOf(RvoSoapFaultError)
      expect((error as RvoSoapFaultError).ediCode).toBe("EDI009")
      expect((error as RvoSoapFaultError).httpStatus).toBe(500)
      expect((error as RvoSoapFaultError).hint).toContain("Farmers should omit `farmId`")
    })

    it("should not give the farmId hint when farmId was not sent", async () => {
      mockFault()
      const error = await makeClient()
        .opvragenRegelingspercelenMest()
        .catch((e: unknown) => e)

      expect(error).toBeInstanceOf(RvoSoapFaultError)
      expect((error as Error).message).toMatch(/^EDI009: Toegang geweigerd/)
      expect((error as RvoSoapFaultError).hint).not.toContain("farmId")
    })

    it("should detect a fault even when the HTTP status is OK", async () => {
      mockFault(200)
      await expect(
        makeClient().opvragenRegelingspercelenGLB({ farmId: "12345678", outputFormat: "xml" }),
      ).rejects.toBeInstanceOf(RvoSoapFaultError)
    })
  })

  describe("Error Handling", () => {
    it("should throw if requestTimeoutMs is negative", () => {
      expect(
        () =>
          new RvoClient({
            clientId: "id",
            clientName: "name",
            requestTimeoutMs: -1,
          }),
      ).toThrow("requestTimeoutMs must be a non-negative number.")
    })

    it("should throw if authMode is TVS but config is missing", () => {
      expect(
        () =>
          new RvoClient({
            authMode: "TVS",
            clientId: "id",
            clientName: "name",
            tvs: undefined,
          }),
      ).toThrow("TVS authentication mode selected but TVS configuration is missing.")
    })

    it("should throw if authMode is not TVS when calling getAuthorizationUrl", () => {
      const client = new RvoClient({
        authMode: "ABA",
        clientId: "id",
        clientName: "name",
        aba: { username: "u", password: "p" },
      })
      expect(() => client.getAuthorizationUrl()).toThrow("Authentication mode is not TVS")
    })

    it("should throw if authMode is not TVS when calling exchangeAuthCode", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        clientId: "id",
        clientName: "name",
        aba: { username: "u", password: "p" },
      })
      await expect(client.exchangeAuthCode("code")).rejects.toThrow(
        "Authentication mode is not TVS",
      )
    })

    it("should throw if calling opvragenBedrijfspercelen with TVS but no token", async () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: {
          clientId: TVS_CLIENT_ID!,
          redirectUri: TVS_REDIRECT_URI!,
          pkioPrivateKey: PKIO_PRIVATE_KEY!,
        },
      })
      await expect(client.opvragenBedrijfspercelen()).rejects.toThrow("Access token is missing.")
    })

    it("should throw if calling opvragenBedrijfspercelen with ABA but no username", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        aba: {} as any, // Missing username
      })
      await expect(client.opvragenBedrijfspercelen()).rejects.toThrow(
        "ABA authentication mode selected but ABA username or password is missing.",
      )
    })

    it("should throw if SOAP request fails (non-200)", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        clientId: "id",
        clientName: "name",
        aba: { username: "u", password: "p" },
      })

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "SOAP Fault",
      })

      await expect(client.opvragenBedrijfspercelen()).rejects.toThrow(
        "Request failed: 500 - SOAP Fault",
      )
    })

    it("should re-throw non-AbortError fetch errors", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        clientId: "id",
        clientName: "name",
        aba: { username: "u", password: "p" },
      })

      const mockFetch = global.fetch as any
      const networkError = new Error("Network failure")
      mockFetch.mockRejectedValue(networkError)

      await expect(client.opvragenBedrijfspercelen()).rejects.toThrow("Network failure")
    })
  })

  describe("opvragenRegelingspercelenMest", () => {
    it("should call the regelingspercelen SOAP endpoint with ABA credentials", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        aba: {
          username: ABA_USERNAME!,
          password: ABA_PASSWORD!,
        },
      })

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () => "<xml>response</xml>",
      })

      await client.opvragenRegelingspercelenMest({ farmId: "12345678" })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, config] = mockFetch.mock.calls[0]

      expect(url).toBe("https://edicrop-s-acc.rvo.nl/edicrop/EdiCropService")
      expect(config.body).toContain("OpvragenRegelingspercelenMESTRequest")
    })

    it("should return GeoJSON when outputFormat is geojson", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        aba: {
          username: ABA_USERNAME!,
          password: ABA_PASSWORD!,
        },
      })

      const mockFetch = global.fetch as any
      // Return a minimal valid SOAP XML response (no farms → empty FeatureCollection)
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () =>
          `<?xml version="1.0"?><Envelope><Body><OpvragenRegelingspercelenMESTResponse></OpvragenRegelingspercelenMESTResponse></Body></Envelope>`,
      })

      const result = await client.opvragenRegelingspercelenMest({
        farmId: "12345678",
        outputFormat: "geojson",
      })

      expect(result.type).toBe("FeatureCollection")
      expect(result.features).toHaveLength(0)
    })
  })

  describe("exchangeAuthCode", () => {
    it("should exchange auth code and store access token", async () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        tvs: {
          clientId: TVS_CLIENT_ID!,
          redirectUri: TVS_REDIRECT_URI!,
          // Use a fake PEM key that passes format validation (jwt.sign is mocked)
          pkioPrivateKey: "-----BEGIN PRIVATE KEY-----\nMOCK\n-----END PRIVATE KEY-----",
        },
      })

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          access_token: "new-access-token",
          token_type: "Bearer",
          expires_in: 3600,
        }),
      })

      const tokenData = await client.exchangeAuthCode("auth-code-123")

      expect(tokenData.access_token).toBe("new-access-token")
      // Token should now be stored; we can call an API method without explicit setAccessToken
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () => "<xml>response</xml>",
      })
      await expect(client.opvragenBedrijfspercelen()).resolves.toBeDefined()
    })
  })

  describe("opvragenBedrijfspercelen GeoJSON output", () => {
    it("should return GeoJSON FeatureCollection when outputFormat is geojson", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        aba: {
          username: ABA_USERNAME!,
          password: ABA_PASSWORD!,
        },
      })

      const mockFetch = global.fetch as any
      // Return minimal valid SOAP XML (no fields → empty FeatureCollection)
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () =>
          `<?xml version="1.0"?><Envelope><Body><OpvragenBedrijfspercelenResponse></OpvragenBedrijfspercelenResponse></Body></Envelope>`,
      })

      const result = await client.opvragenBedrijfspercelen({ outputFormat: "geojson" })

      expect(result.type).toBe("FeatureCollection")
      expect(result.features).toHaveLength(0)
    })

    it("should return raw XML string when outputFormat is xml", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        clientName: "Test",
        aba: { username: "u", password: "p" },
      })

      const xmlResponse = "<Envelope>Raw XML</Envelope>"
      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () => xmlResponse,
      })

      const result = await client.opvragenBedrijfspercelen({ outputFormat: "xml" })

      expect(result).toBe(xmlResponse)
      expect(typeof result).toBe("string")
    })

    it("should throw if geojson output requested but no transformer provided (internal safety)", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        clientName: "Test",
        aba: { username: "u", password: "p" },
      })

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () => "<xml></xml>",
      })

      // We bypass the public method to hit the private executeSoapRequest branch
      // using a manual call to the private method via 'any'
      await expect(
        (client as any).executeSoapRequest("<xml></xml>", "geojson", undefined),
      ).rejects.toThrow("GeoJSON output requested but no transformer was provided.")
    })
  })

  describe("opvragenRegelingspercelenGLB", () => {
    it("should call the GLB SOAP endpoint", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientId: TVS_CLIENT_ID!,
        clientName: TVS_CLIENT_NAME!,
        aba: {
          username: ABA_USERNAME!,
          password: ABA_PASSWORD!,
        },
      })

      const mockFetch = global.fetch as any
      mockFetch.mockResolvedValue({
        ok: true,
        text: async () =>
          `<?xml version="1.0"?><Envelope><Body><OpvragenRegelingspercelenGLBResponse></OpvragenRegelingspercelenGLBResponse></Body></Envelope>`,
      })

      const result = await client.opvragenRegelingspercelenGLB({
        farmId: "12345678",
        outputFormat: "geojson",
      })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(result.type).toBe("FeatureCollection")
    })
  })

  describe("DierenWS (I&R)", () => {
    /** Mocks fetch with a DierenWS response and returns the mock. */
    function mockDierenResponse(body: string): ReturnType<typeof vi.mocked<typeof fetch>> {
      const mockFetch = vi.mocked(global.fetch)
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => body,
      } as unknown as Response)
      return mockFetch
    }

    const dierenResponse = `<?xml version="1.0"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>
<raadplegenDierenResponse xmlns="http://www.ienr.org/schemas/types/dieren_v3_0">
<requestID>1</requestID><selRelatienummerHouder>123</selRelatienummerHouder><selMeldingeenheid>456</selMeldingeenheid>
<verwerkingsresultaat><succesIndicator>J</succesIndicator></verwerkingsresultaat>
<dieren><dierLandcode>NL</dierLandcode><dierLevensnummer>123456789</dierLevensnummer></dieren>
</raadplegenDierenResponse></soapenv:Body></soapenv:Envelope>`

    it("should send ABA credentials as HTTP Basic auth to the DierenWS endpoint", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientName: TVS_CLIENT_NAME!,
        aba: { username: "ienr-user", password: "ienr-pass" },
      })
      const mockFetch = mockDierenResponse(dierenResponse)

      const result = await client.raadplegenDieren({
        selRelatienummerHouder: "123",
        selMeldingeenheid: "456",
        outputFormat: "json",
      })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, init] = mockFetch.mock.calls[0]
      const headers = init?.headers as Record<string, string>
      expect(url).toBe("https://dbrbms-acc.agro.nl/ienrservice_air1/services/DierenWS")
      expect(headers["Authorization"]).toBe(
        `Basic ${Buffer.from("ienr-user:ienr-pass").toString("base64")}`,
      )
      expect(init?.body as string).not.toContain("UsernameToken")
      expect(result.dieren).toHaveLength(1)
      expect(result.dieren[0].dierLevensnummer).toBe("123456789")
    })

    it("should send a Bearer token to the DierenWS endpoint in TVS mode", async () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "production",
        clientName: TVS_CLIENT_NAME!,
        tvs: {
          clientId: TVS_CLIENT_ID!,
          redirectUri: TVS_REDIRECT_URI!,
          pkioPrivateKey: PKIO_PRIVATE_KEY!,
        },
      })
      client.setAccessToken("fake-access-token")
      const mockFetch = mockDierenResponse(dierenResponse)

      await client.raadplegenDierDetails({ selDierLevensnummer: "NL123456789" })

      const [url, init] = mockFetch.mock.calls[0]
      const headers = init?.headers as Record<string, string>
      expect(url).toBe("https://svcs.minez.nl/bms_v3_0/services/DierenWS")
      expect(headers["Authorization"]).toBe("Bearer fake-access-token")
    })

    it("should not send HTTP Basic auth to EDI-Crop in ABA mode", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientName: TVS_CLIENT_NAME!,
        aba: { username: "user", password: "pass" },
      })
      const mockFetch = mockDierenResponse("<xml>response</xml>")

      await client.opvragenBedrijfspercelen()

      const [, init] = mockFetch.mock.calls[0]
      const headers = init?.headers as Record<string, string>
      expect(headers["Authorization"]).toBeUndefined()
    })
  })

  describe("ReferentieWS (I&R)", () => {
    const REFERENTIE_URL = "https://dbrbms-acc.agro.nl/ienrservice_air1/services/ReferentieWS"
    const NS = 'xmlns="http://www.ienr.org/schemas/types/referentie_v3_0"'

    /** Wraps a response body in a SOAP envelope. */
    function soap(body: string): string {
      return `<?xml version="1.0"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>${body}</soapenv:Body></soapenv:Envelope>`
    }

    /** ReferentieWS responses by request element (and domain for raadplegenDomeinen). */
    const referentieResponses: Record<string, string> = {
      raadplegenDiersoorten: `<raadplegenDiersoortenResponse ${NS}><diersoorten><code>1</code><naam>Rund (live)</naam></diersoorten></raadplegenDiersoortenResponse>`,
      raadplegenHaarkleuren: `<raadplegenHaarkleurenResponse ${NS}><haarkleur><code>ZB</code><omschrijving>Zwartbont</omschrijving></haarkleur></raadplegenHaarkleurenResponse>`,
      raadplegenLanden: `<raadplegenLandenResponse ${NS}><land><code>NL</code><naam>NEDERLAND</naam></land></raadplegenLandenResponse>`,
      IRD_IND_GESLACHT: `<raadplegenDomeinenResponse ${NS}><domein><code>V</code><omschrijving>Vrouwelijk (live)</omschrijving></domein></raadplegenDomeinenResponse>`,
      IRD_CODE_REDEN_EINDE_DIR: `<raadplegenDomeinenResponse ${NS}><domein><code>SL</code><omschrijving>Slacht</omschrijving></domein></raadplegenDomeinenResponse>`,
    }

    const dierenResponse = soap(
      `<raadplegenDierenResponse xmlns="http://www.ienr.org/schemas/types/dieren_v3_0"><verwerkingsresultaat><succesIndicator>J</succesIndicator></verwerkingsresultaat><dieren><dierLandcode>NL</dierLandcode><dierSoort>1</dierSoort><dierGeslacht>V</dierGeslacht><dierHaarkleur>ZB</dierHaarkleur></dieren></raadplegenDierenResponse>`,
    )

    /**
     * Answers DierenWS with `dierenResponse` and ReferentieWS from `referentieResponses`,
     * with `overrides` replacing single responses.
     */
    function mockIenr(
      referentieStatus = 200,
      overrides: Record<string, string> = {},
    ): ReturnType<typeof vi.mocked<typeof fetch>> {
      const responses = { ...referentieResponses, ...overrides }
      const mockFetch = vi.mocked(global.fetch)
      mockFetch.mockReset()
      mockFetch.mockImplementation(async (url, init) => {
        const body = init?.body as string
        if (url !== REFERENTIE_URL) {
          return { ok: true, status: 200, text: async () => dierenResponse } as unknown as Response
        }
        const key = Object.keys(responses).find((k) =>
          body.includes(k.startsWith("IRD_") ? `>${k}<` : `<ref:${k}>`),
        )
        const text = referentieStatus === 200 && key ? soap(responses[key]) : "Service Unavailable"
        return {
          ok: referentieStatus < 400,
          status: referentieStatus,
          text: async () => text,
        } as unknown as Response
      })
      return mockFetch
    }

    /** An ABA client for the acceptance environment. */
    function abaClient(): RvoClient {
      return new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientName: TVS_CLIENT_NAME!,
        aba: { username: "ienr-user", password: "ienr-pass" },
      })
    }

    const dierenOptions = { selRelatienummerHouder: "123", selMeldingeenheid: "456" }

    it("should call raadplegenDomeinen with HTTP Basic auth and return the codes", async () => {
      const mockFetch = mockIenr()

      const result = await abaClient().raadplegenDomeinen({
        selDomeincode: "IRD_CODE_REDEN_EINDE_DIR",
        outputFormat: "json",
      })

      const [url, init] = mockFetch.mock.calls[0]
      const headers = init?.headers as Record<string, string>
      expect(url).toBe(REFERENTIE_URL)
      expect(headers["Authorization"]).toBe(
        `Basic ${Buffer.from("ienr-user:ienr-pass").toString("base64")}`,
      )
      expect(init?.body as string).toContain(
        "<ref:selDomeincode>IRD_CODE_REDEN_EINDE_DIR</ref:selDomeincode>",
      )
      expect(result.domein).toEqual([{ code: "SL", omschrijving: "Slacht" }])
    })

    it("should enrich with the live code lists and load them only once", async () => {
      const mockFetch = mockIenr()
      const client = abaClient()

      const first = await client.raadplegenDieren({
        ...dierenOptions,
        outputFormat: "json",
        enrichResponse: true,
      })
      expect(mockFetch).toHaveBeenCalledTimes(6)
      expect(first.dieren[0].descriptiveValues).toEqual({
        dierLandcode: "NEDERLAND",
        dierSoort: "Rund (live)",
        dierGeslacht: "Vrouwelijk (live)",
        dierHaarkleur: "Zwartbont",
      })

      await client.raadplegenDieren({
        ...dierenOptions,
        outputFormat: "json",
        enrichResponse: true,
      })
      expect(mockFetch).toHaveBeenCalledTimes(7)
    })

    it("should not load the code lists without enrichResponse", async () => {
      const mockFetch = mockIenr()

      await abaClient().raadplegenDieren({ ...dierenOptions, outputFormat: "json" })

      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it("should fall back to the built-in labels and retry only after 5 minutes when ReferentieWS fails", async () => {
      const mockFetch = mockIenr(503)
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
      // Freeze the clock, so the failure time is exactly `start`
      const start = Date.now()
      const clock = vi.spyOn(Date, "now").mockReturnValue(start)
      // Restore even when an assertion fails, so the frozen clock does not leak into other tests
      onTestFinished(() => {
        clock.mockRestore()
        warn.mockRestore()
      })
      const client = abaClient()

      const result = await client.raadplegenDieren({
        ...dierenOptions,
        outputFormat: "json",
        enrichResponse: true,
      })

      expect(result.dieren[0].descriptiveValues).toEqual({
        dierSoort: "Rund",
        dierGeslacht: "Vrouwelijk",
      })
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0][0]).toContain("using the built-in labels for the next 5 minutes")

      // Within the retry window: only the DierenWS request, no new warning
      clock.mockReturnValue(start + IENR_CODELISTS_RETRY_MS - 1)
      mockFetch.mockClear()
      await client.raadplegenDieren({
        ...dierenOptions,
        outputFormat: "json",
        enrichResponse: true,
      })
      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledTimes(1)

      // After the retry window: the code lists are requested again
      clock.mockReturnValue(start + IENR_CODELISTS_RETRY_MS)
      mockFetch.mockClear()
      await client.raadplegenDieren({
        ...dierenOptions,
        outputFormat: "json",
        enrichResponse: true,
      })
      expect(mockFetch).toHaveBeenCalledTimes(6)
    })

    it("should treat an empty code list as a failed load, with a warning and a retry", async () => {
      // A valid SOAP response without the expected response element, e.g. after a change at RVO
      const mockFetch = mockIenr(200, {
        raadplegenLanden: `<raadplegenLandenResponseV4 ${NS}><land><code>NL</code><naam>NEDERLAND</naam></land></raadplegenLandenResponseV4>`,
      })
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
      const start = Date.now()
      const clock = vi.spyOn(Date, "now").mockReturnValue(start)
      onTestFinished(() => {
        clock.mockRestore()
        warn.mockRestore()
      })
      const client = abaClient()

      const result = await client.raadplegenDieren({
        ...dierenOptions,
        outputFormat: "json",
        enrichResponse: true,
      })

      // Built-in labels instead of the live ones
      expect(result.dieren[0].descriptiveValues).toEqual({
        dierSoort: "Rund",
        dierGeslacht: "Vrouwelijk",
      })
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0][0]).toContain("ReferentieWS returned no codes for Land")

      // After the retry window: the code lists are requested again
      clock.mockReturnValue(start + IENR_CODELISTS_RETRY_MS)
      mockFetch.mockClear()
      await client.raadplegenDieren({
        ...dierenOptions,
        outputFormat: "json",
        enrichResponse: true,
      })
      expect(mockFetch).toHaveBeenCalledTimes(6)
    })
  })

  describe("MachtigingenWS (I&R)", () => {
    /** Wraps a response body in a SOAP envelope, as I&R MachtigingenWS sends it. */
    function soap(body: string, response: string): string {
      return `<?xml version="1.0"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><${response} xmlns="http://www.ienr.org/schemas/types/machtigingen_v3_0">${body}</${response}></soapenv:Body></soapenv:Envelope>`
    }

    /** Mocks fetch with a MachtigingenWS response and returns the mock. */
    function mockMachtigingenResponse(
      body: string,
      response = "rdplnHoudersWaarvoorGemachtigdResponse",
    ): ReturnType<typeof vi.mocked<typeof fetch>> {
      const mockFetch = vi.mocked(global.fetch)
      mockFetch.mockReset()
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => soap(body, response),
      } as unknown as Response)
      return mockFetch
    }

    it("should look up the houder of a UBN with HTTP Basic auth", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientName: TVS_CLIENT_NAME!,
        aba: { username: "ienr-user", password: "ienr-pass" },
      })
      const mockFetch = mockMachtigingenResponse(
        "<requestID>1</requestID><verwerkingsresultaat><succesIndicator>J</succesIndicator></verwerkingsresultaat><houdergegevens><relatienummerHouder>100000001</relatienummerHouder><machtigingen><typeMachtiging>M</typeMachtiging></machtigingen></houdergegevens>",
      )

      const result = await client.rdplnHoudersWaarvoorGemachtigd({
        selHouderIdAlternatief: "1234",
        selHouderIdAlternatiefType: "UBN",
        outputFormat: "json",
      })

      const [url, init] = mockFetch.mock.calls[0]
      const headers = init?.headers as Record<string, string>
      expect(url).toBe("https://dbrbms-acc.agro.nl/ienrservice_air1/services/MachtigingenWS")
      expect(headers["Authorization"]).toBe(
        `Basic ${Buffer.from("ienr-user:ienr-pass").toString("base64")}`,
      )
      expect(init?.body as string).toContain(
        "<mtg:selHouderIdAlternatief>1234</mtg:selHouderIdAlternatief>",
      )
      expect(init?.body as string).not.toContain("outputFormat")
      expect(result.houdergegevens).toHaveLength(1)
      expect(result.houdergegevens[0].relatienummerHouder).toBe("100000001")
      expect(result.houdergegevens[0].machtigingen).toHaveLength(1)
    })

    it("should send a Bearer token to the production endpoint in TVS mode", async () => {
      const client = new RvoClient({
        authMode: "TVS",
        environment: "production",
        clientName: TVS_CLIENT_NAME!,
        tvs: {
          clientId: TVS_CLIENT_ID!,
          redirectUri: TVS_REDIRECT_URI!,
          pkioPrivateKey: PKIO_PRIVATE_KEY!,
        },
      })
      client.setAccessToken("fake-access-token")
      const mockFetch = mockMachtigingenResponse(
        "<requestID>1</requestID><verwerkingsresultaat><succesIndicator>J</succesIndicator></verwerkingsresultaat>",
      )

      const xml = await client.rdplnHoudersWaarvoorGemachtigd({ outputFormat: "xml" })

      const [url, init] = mockFetch.mock.calls[0]
      const headers = init?.headers as Record<string, string>
      expect(url).toBe("https://svcs.minez.nl/bms_v3_0/services/MachtigingenWS")
      expect(headers["Authorization"]).toBe("Bearer fake-access-token")
      expect(xml).toContain("rdplnHoudersWaarvoorGemachtigdResponse")
    })

    it("should throw RvoVerwerkingsresultaatError when not authorised by the houder", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientName: TVS_CLIENT_NAME!,
        aba: { username: "ienr-user", password: "ienr-pass" },
      })
      mockMachtigingenResponse(
        "<requestID>1</requestID><verwerkingsresultaat><foutcode>IRD-00213</foutcode><foutmelding>U bent niet gemachtigd door deze houder</foutmelding><soortFoutIndicator>F</soortFoutIndicator><succesIndicator>N</succesIndicator></verwerkingsresultaat>",
      )

      await expect(
        client.rdplnHoudersWaarvoorGemachtigd({
          selHouderIdAlternatief: "9999",
          selHouderIdAlternatiefType: "UBN",
          outputFormat: "json",
        }),
      ).rejects.toThrow(RvoVerwerkingsresultaatError)
    })

    it("should look up the UBNs, houder and diersoorten of a KvK number", async () => {
      const client = new RvoClient({
        authMode: "ABA",
        environment: "acceptance",
        clientName: TVS_CLIENT_NAME!,
        aba: { username: "ienr-user", password: "ienr-pass" },
      })
      const mockFetch = mockMachtigingenResponse(
        "<requestID>1</requestID><verwerkingsresultaat><succesIndicator>J</succesIndicator></verwerkingsresultaat><meldingeenheidgegevens><MEnummer>1234</MEnummer><relatienummerHouder>100000001</relatienummerHouder><diersoortgegevens><dierSoort>1</dierSoort></diersoortgegevens></meldingeenheidgegevens>",
        "rdplgnMEUBNWaarvoorGemachtigdResponse",
      )

      const result = await client.rdplgnMEUBNWaarvoorGemachtigd({
        selHouderIdAlternatief: "12345678",
        selHouderIdAlternatiefType: "KVK",
        outputFormat: "json",
      })

      const [url, init] = mockFetch.mock.calls[0]
      const headers = init?.headers as Record<string, string>
      expect(url).toBe("https://dbrbms-acc.agro.nl/ienrservice_air1/services/MachtigingenWS")
      expect(headers["Authorization"]).toBe(
        `Basic ${Buffer.from("ienr-user:ienr-pass").toString("base64")}`,
      )
      expect(init?.body as string).toContain("<mtg:rdplgnMEUBNWaarvoorGemachtigd>")
      expect(init?.body as string).toContain("<mtg:selHouderIdAlternatiefType>KVK<")
      expect(result.meldingeenheidgegevens).toHaveLength(1)
      const [me] = result.meldingeenheidgegevens
      expect(me.MEnummer).toBe("1234")
      expect(me.relatienummerHouder).toBe("100000001")
      expect(me.diersoortgegevens.map((d) => d.dierSoort)).toEqual(["1"])
    })
  })
})
