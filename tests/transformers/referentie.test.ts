import { describe, it, expect } from "vitest"
import xml2js from "xml2js"
import {
  toCodeLabels,
  transformRaadplegenDiersoorten,
  transformRaadplegenDomeinen,
  transformRaadplegenHaarkleuren,
  transformRaadplegenLanden,
} from "../../src/transformers/referentie"

/** Parses XML like RvoClient does (no explicit arrays, namespace prefixes stripped). */
async function parse(xml: string): Promise<unknown> {
  const parser = new xml2js.Parser({
    explicitArray: false,
    tagNameProcessors: [xml2js.processors.stripPrefix],
  })
  return parser.parseStringPromise(xml)
}

/** Wraps a response body in a SOAP envelope as I&R ReferentieWS sends it. */
function soap(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>${body}</soapenv:Body></soapenv:Envelope>`
}

const NS = 'xmlns="http://www.ienr.org/schemas/types/referentie_v3_0"'

describe("transformRaadplegenHaarkleuren", () => {
  it("should return the haarkleuren as an array", async () => {
    const result = transformRaadplegenHaarkleuren(
      await parse(
        soap(
          `<raadplegenHaarkleurenResponse ${NS}><requestID>1</requestID><haarkleur><code>ZB</code><omschrijving>Zwartbont</omschrijving><dierSoort>1</dierSoort><datumIngang>01-01-1990</datumIngang></haarkleur></raadplegenHaarkleurenResponse>`,
        ),
      ),
    )

    expect(result).toEqual({
      requestID: "1",
      haarkleur: [
        { code: "ZB", omschrijving: "Zwartbont", dierSoort: "1", datumIngang: "01-01-1990" },
      ],
    })
  })

  it("should return an empty list for an unexpected response", () => {
    expect(transformRaadplegenHaarkleuren({})).toEqual({ haarkleur: [] })
  })
})

describe("transformRaadplegenLanden", () => {
  it("should keep aliasVoorLandcode", async () => {
    const result = transformRaadplegenLanden(
      await parse(
        soap(
          `<raadplegenLandenResponse ${NS}><requestID>1</requestID><land><code>NL</code><naam>NEDERLAND</naam></land><land><code>GR</code><naam>GRIEKENLAND</naam><aliasVoorLandcode>EL</aliasVoorLandcode></land></raadplegenLandenResponse>`,
        ),
      ),
    )

    expect(result.land).toHaveLength(2)
    expect(result.land[1]).toEqual({ code: "GR", naam: "GRIEKENLAND", aliasVoorLandcode: "EL" })
  })
})

describe("transformRaadplegenDiersoorten", () => {
  it("should normalise the nested lists to arrays", async () => {
    const result = transformRaadplegenDiersoorten(
      await parse(
        soap(
          `<raadplegenDiersoortenResponse ${NS}><requestID>1</requestID><diersoorten><code>10</code><naam>Huisdieren</naam><indMelding>N</indMelding><diersoortProductiedoel><productiedoel>HON</productiedoel></diersoortProductiedoel><childDiersoortenMeldbaar><diersoort>11</diersoort></childDiersoortenMeldbaar><childDiersoortenMeldbaar><diersoort>19</diersoort></childDiersoortenMeldbaar></diersoorten><diersoorten><code>1</code><naam>Rund</naam></diersoorten></raadplegenDiersoortenResponse>`,
        ),
      ),
    )

    expect(result.diersoorten).toHaveLength(2)
    expect(result.diersoorten[0].diersoortProductiedoel).toEqual([{ productiedoel: "HON" }])
    expect(result.diersoorten[0].childDiersoortenMeldbaar).toEqual([
      { diersoort: "11" },
      { diersoort: "19" },
    ])
    expect(result.diersoorten[1].diersoortProductiedoel).toEqual([])
    expect(result.diersoorten[1].childDiersoortenMeldbaar).toEqual([])
  })
})

describe("transformRaadplegenDomeinen", () => {
  it("should return a single domein as an array", async () => {
    const result = transformRaadplegenDomeinen(
      await parse(
        soap(
          `<raadplegenDomeinenResponse ${NS}><requestID>1</requestID><selDomeincode>IRD_CODE_REDEN_EINDE_DIR</selDomeincode><domein><code>SL</code><omschrijving>Slacht</omschrijving></domein></raadplegenDomeinenResponse>`,
        ),
      ),
    )

    expect(result).toEqual({
      requestID: "1",
      selDomeincode: "IRD_CODE_REDEN_EINDE_DIR",
      domein: [{ code: "SL", omschrijving: "Slacht" }],
    })
  })
})

describe("toCodeLabels", () => {
  it("should map codes to labels and skip incomplete items", () => {
    const labels = toCodeLabels(
      [
        { code: "SL", omschrijving: "Slacht" },
        { code: "EX", omschrijving: null },
        { omschrijving: "Zonder code" },
      ],
      "omschrijving",
    )

    expect([...labels]).toEqual([["SL", "Slacht"]])
  })
})
