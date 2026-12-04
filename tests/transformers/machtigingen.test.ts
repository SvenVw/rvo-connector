import { describe, it, expect } from "vitest"
import xml2js from "xml2js"
import { RvoVerwerkingsresultaatError } from "../../src/errors"
import { transformRdplnHoudersWaarvoorGemachtigd } from "../../src/transformers/machtigingen"

/** Parses XML like RvoClient does (no explicit arrays, namespace prefixes stripped). */
async function parse(xml: string): Promise<unknown> {
  const parser = new xml2js.Parser({
    explicitArray: false,
    tagNameProcessors: [xml2js.processors.stripPrefix],
  })
  return parser.parseStringPromise(xml)
}

/** Wraps a response body in a SOAP envelope, as I&R MachtigingenWS sends it. */
function soap(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><rdplnHoudersWaarvoorGemachtigdResponse xmlns="http://www.ienr.org/schemas/types/machtigingen_v3_0">${body}</rdplnHoudersWaarvoorGemachtigdResponse></soapenv:Body></soapenv:Envelope>`
}

/** A field of the verwerkingsresultaat in its own namespace, as acceptance returns it. */
function alg(field: string, value: string, n: number): string {
  return `<ns${n}:${field} xmlns:ns${n}="http://www.ienr.org/schemas/types/algemeen_v3_0">${value}</ns${n}:${field}>`
}

// Fictional houder; the structure follows a response of the I&R acceptance environment
const houder = (relatienummer: string, machtigingen: string): string =>
  `<houdergegevens><relatienummerHouder>${relatienummer}</relatienummerHouder><naam>Testbedrijf</naam><adresOms>Teststraat 1</adresOms><postcodeOms>1234 AB</postcodeOms><plaatsnaam>TESTDORP</plaatsnaam><kvknummerHouder>12345678</kvknummerHouder>${machtigingen}</houdergegevens>`

describe("transformRdplnHoudersWaarvoorGemachtigd", () => {
  it("should return a single houder and machtiging as arrays", async () => {
    const result = transformRdplnHoudersWaarvoorGemachtigd(
      await parse(
        soap(
          `<requestID>1</requestID><selHouderIdAlternatief>1234</selHouderIdAlternatief><selHouderIdAlternatiefType>UBN</selHouderIdAlternatiefType><verwerkingsresultaat>${alg("succesIndicator", "J", 1)}</verwerkingsresultaat>${houder("100000001", "<machtigingen><typeMachtiging>M</typeMachtiging><beginDatum>01-01-2026</beginDatum></machtigingen>")}`,
        ),
      ),
    )

    expect(result.verwerkingsresultaat?.succesIndicator).toBe("J")
    expect(result.houdergegevens).toEqual([
      {
        relatienummerHouder: "100000001",
        naam: "Testbedrijf",
        adresOms: "Teststraat 1",
        postcodeOms: "1234 AB",
        plaatsnaam: "TESTDORP",
        kvknummerHouder: "12345678",
        machtigingen: [{ typeMachtiging: "M", beginDatum: "01-01-2026" }],
      },
    ])
  })

  it("should keep several houders and machtigingen", async () => {
    const machtigingen =
      "<machtigingen><typeMachtiging>M</typeMachtiging></machtigingen><machtigingen><typeMachtiging>O</typeMachtiging></machtigingen>"
    const result = transformRdplnHoudersWaarvoorGemachtigd(
      await parse(
        soap(
          `<requestID>1</requestID><verwerkingsresultaat>${alg("succesIndicator", "J", 1)}</verwerkingsresultaat>${houder("100000001", machtigingen)}${houder("100000002", "")}`,
        ),
      ),
    )

    expect(result.houdergegevens.map((h) => h.relatienummerHouder)).toEqual([
      "100000001",
      "100000002",
    ])
    expect(result.houdergegevens[0].machtigingen.map((m) => m.typeMachtiging)).toEqual(["M", "O"])
    expect(result.houdergegevens[1].machtigingen).toEqual([])
  })

  it("should throw RVO's message when the user is not authorised by the houder", async () => {
    const parsed = await parse(
      soap(
        `<requestID>1</requestID><verwerkingsresultaat>${alg("foutcode", "IRD-00213", 1)}${alg("foutmelding", "U bent niet gemachtigd door deze houder", 2)}${alg("soortFoutIndicator", "F", 3)}${alg("succesIndicator", "N", 4)}</verwerkingsresultaat>`,
      ),
    )

    expect(() => transformRdplnHoudersWaarvoorGemachtigd(parsed)).toThrow(
      RvoVerwerkingsresultaatError,
    )
    expect(() => transformRdplnHoudersWaarvoorGemachtigd(parsed)).toThrow(
      "IRD-00213: U bent niet gemachtigd door deze houder",
    )
  })

  it("should return an empty list when the response element is missing", () => {
    expect(transformRdplnHoudersWaarvoorGemachtigd({})).toEqual({ houdergegevens: [] })
  })
})
