import { describe, it, expect } from "vitest"
import xml2js from "xml2js"
import { RvoVerwerkingsresultaatError } from "../../src/errors"
import {
  transformRdplgnMEUBNWaarvoorGemachtigd,
  transformRdplnHoudersWaarvoorGemachtigd,
} from "../../src/transformers/machtigingen"

/** Parses XML like RvoClient does (no explicit arrays, namespace prefixes stripped). */
async function parse(xml: string): Promise<unknown> {
  const parser = new xml2js.Parser({
    explicitArray: false,
    tagNameProcessors: [xml2js.processors.stripPrefix],
  })
  return parser.parseStringPromise(xml)
}

/** Wraps a response body in a SOAP envelope, as I&R MachtigingenWS sends it. */
function soap(body: string, response = "rdplnHoudersWaarvoorGemachtigdResponse"): string {
  return `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><${response} xmlns="http://www.ienr.org/schemas/types/machtigingen_v3_0">${body}</${response}></soapenv:Body></soapenv:Envelope>`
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

  it("should turn an empty overeenkomst into null", async () => {
    const result = transformRdplnHoudersWaarvoorGemachtigd(
      await parse(
        soap(
          houder(
            "100000001",
            "<machtigingen><typeMachtiging>M</typeMachtiging><overeenkomst/></machtigingen>",
          ),
        ),
      ),
    )

    expect(result.houdergegevens[0].machtigingen).toEqual([
      { typeMachtiging: "M", overeenkomst: null },
    ])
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

// Fictional meldingeenheid; the structure follows a response of the I&R acceptance environment
const meldingeenheid = (ubn: string, extra: string): string =>
  `<meldingeenheidgegevens><MEnummer>${ubn}</MEnummer><adresOmsME>Teststraat 1</adresOmsME><postcodeME>1234AB</postcodeME><plaatsnaamME>TESTDORP</plaatsnaamME><xCoordinaat>150000</xCoordinaat><yCoordinaat>450000</yCoordinaat><typeBedrijfsvestiging>VH</typeBedrijfsvestiging><relatienummerHouder>100000001</relatienummerHouder><naamHouder>Testbedrijf</naamHouder><kvknummerHouder>12345678</kvknummerHouder><datumIngangVerantwHouder>01-01-2020</datumIngangVerantwHouder>${extra}</meldingeenheidgegevens>`

describe("transformRdplgnMEUBNWaarvoorGemachtigd", () => {
  const ok = `<requestID>1</requestID><selHouderIdAlternatief>12345678</selHouderIdAlternatief><selHouderIdAlternatiefType>KVK</selHouderIdAlternatiefType><verwerkingsresultaat>${alg("succesIndicator", "J", 1)}</verwerkingsresultaat>`
  const parseMe = async (body: string): Promise<unknown> =>
    parse(soap(body, "rdplgnMEUBNWaarvoorGemachtigdResponse"))

  it("should return the UBN, houder and diersoorten with all lists as arrays", async () => {
    const result = transformRdplgnMEUBNWaarvoorGemachtigd(
      await parseMe(
        `${ok}${meldingeenheid("1234", "<diersoortgegevens><meldingeenheidProductiedoelId>1</meldingeenheidProductiedoelId><dierSoort>1</dierSoort><productiedoel>MEL</productiedoel><datumIngang>01-01-2020</datumIngang></diersoortgegevens>")}`,
      ),
    )

    expect(result.verwerkingsresultaat?.succesIndicator).toBe("J")
    expect(result.meldingeenheidgegevens).toHaveLength(1)
    const [me] = result.meldingeenheidgegevens
    expect(me.MEnummer).toBe("1234")
    expect(me.relatienummerHouder).toBe("100000001")
    expect(me.diersoortgegevens).toEqual([
      {
        meldingeenheidProductiedoelId: "1",
        dierSoort: "1",
        productiedoel: "MEL",
        datumIngang: "01-01-2020",
      },
    ])
    expect(me.stalgegevens).toEqual([])
    expect(me.beheerdergegevens).toEqual([])
    expect(me.betrokkenHouderGegevens).toEqual([])
  })

  it("should keep several meldingeenheden and make stalkenmerken an array", async () => {
    const stal =
      "<stalgegevens><stalId>1</stalId><stalkenmerken><stalnummer>1</stalnummer><meldingeenheidProductiedoelId>1</meldingeenheidProductiedoelId></stalkenmerken></stalgegevens>"
    const result = transformRdplgnMEUBNWaarvoorGemachtigd(
      await parseMe(`${ok}${meldingeenheid("1234", stal)}${meldingeenheid("5678", "")}`),
    )

    expect(result.meldingeenheidgegevens.map((me) => me.MEnummer)).toEqual(["1234", "5678"])
    expect(result.meldingeenheidgegevens[0].stalgegevens[0].stalkenmerken).toEqual([
      { stalnummer: "1", meldingeenheidProductiedoelId: "1" },
    ])
    expect(result.meldingeenheidgegevens[1].diersoortgegevens).toEqual([])
  })

  it("should turn an empty beheerder adres or postcode into null", async () => {
    const beheerders =
      "<beheerdergegevens><beheerderId>1</beheerderId><adres/></beheerdergegevens><beheerdergegevens><beheerderId>2</beheerderId><adres><plaatsnaam>TESTDORP</plaatsnaam><postcode/></adres></beheerdergegevens>"
    const result = transformRdplgnMEUBNWaarvoorGemachtigd(
      await parseMe(`${ok}${meldingeenheid("1234", beheerders)}`),
    )

    expect(result.meldingeenheidgegevens[0].beheerdergegevens).toEqual([
      { beheerderId: "1", adres: null },
      { beheerderId: "2", adres: { plaatsnaam: "TESTDORP", postcode: null } },
    ])
  })

  it("should throw RVO's message on a blocking error", async () => {
    const parsed = await parseMe(
      `<requestID>1</requestID><verwerkingsresultaat>${alg("foutcode", "IRD-00213", 1)}${alg("foutmelding", "U bent niet gemachtigd door deze houder", 2)}${alg("soortFoutIndicator", "F", 3)}${alg("succesIndicator", "N", 4)}</verwerkingsresultaat>`,
    )

    expect(() => transformRdplgnMEUBNWaarvoorGemachtigd(parsed)).toThrow(
      "IRD-00213: U bent niet gemachtigd door deze houder",
    )
  })

  it("should return an empty list when the response element is missing", () => {
    expect(transformRdplgnMEUBNWaarvoorGemachtigd({})).toEqual({ meldingeenheidgegevens: [] })
  })
})
