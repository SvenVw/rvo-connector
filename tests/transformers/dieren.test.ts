import { describe, it, expect } from "vitest"
import {
  transformRaadplegenDieren,
  transformRaadplegenDierDetails,
} from "../../src/transformers/dieren"
import xml2js from "xml2js"
import { RvoVerwerkingsresultaatError } from "../../src/errors"

/** Wraps a response element in a parsed SOAP envelope, as xml2js returns it. */
function envelope(responseName: string, content: Record<string, unknown>): Record<string, unknown> {
  return { Envelope: { Body: { [responseName]: content } } }
}

describe("transformRaadplegenDieren", () => {
  it("should handle empty response gracefully", () => {
    const response = {}
    const result = transformRaadplegenDieren(response)
    expect(result).toEqual({ dieren: [] })
  })

  it("should clean xml2js artifacts and ensure dieren array", () => {
    const rawXml2js = {
      Envelope: {
        Body: {
          raadplegenDierenResponse: {
            requestID: { _: "12345" },
            relatienummerHouder: { _: "123456" },
            dieren: {
              dierLandcode: { _: "NL" },
              dierLevensnummer: { _: "444440455" },
              moederLandcode: { _: "NL" },
            },
          },
        },
      },
    }

    const result = transformRaadplegenDieren(rawXml2js)
    expect(result.requestID).toBe("12345")
    expect(result.relatienummerHouder).toBe("123456")
    expect(Array.isArray(result.dieren)).toBe(true)
    expect(result.dieren).toHaveLength(1)
    expect(result.dieren[0].dierLandcode).toBe("NL")
    expect(result.dieren[0].dierLevensnummer).toBe("444440455")
    expect(result.dieren[0].moederLandcode).toBe("NL")
  })

  it("should preserve multiple items in array if present", () => {
    const rawXml2js = {
      Envelope: {
        Body: {
          raadplegenDierenResponse: {
            dieren: [{ dierLevensnummer: { _: "1" } }, { dierLevensnummer: { _: "2" } }],
          },
        },
      },
    }

    const result = transformRaadplegenDieren(rawXml2js)
    expect(result.dieren).toHaveLength(2)
    expect(result.dieren[0].dierLevensnummer).toBe("1")
    expect(result.dieren[1].dierLevensnummer).toBe("2")
  })

  it("should enrich the response with descriptiveValues when enrichResponse is true", () => {
    const rawXml2js = {
      Envelope: {
        Body: {
          raadplegenDierenResponse: {
            dieren: {
              dierSoort: { _: "1" },
              dierGeslacht: { _: "V" },
              indOntbrekendeGeboortemelding: { _: "J" },
            },
          },
        },
      },
    }

    const result = transformRaadplegenDieren(rawXml2js, { enrichResponse: true })
    expect(result.dieren[0].dierSoort).toBe("1")
    expect(result.dieren[0].dierGeslacht).toBe("V")
    expect(result.dieren[0].indOntbrekendeGeboortemelding).toBe("J")

    // Check descriptive values
    expect(result.dieren[0].descriptiveValues).toBeDefined()
    expect(result.dieren[0].descriptiveValues?.dierSoort).toBe("Rund")
    expect(result.dieren[0].descriptiveValues?.dierGeslacht).toBe("Vrouwelijk")
    expect(result.dieren[0].descriptiveValues?.indOntbrekendeGeboortemelding).toBe(true)
  })

  it("should only map J/N to booleans for indicator fields", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        dieren: { dierWerknummer: { _: "N" }, naam: { _: "J" }, indExport: { _: "J" } },
      }),
      { enrichResponse: true },
    )

    const descriptiveValues = result.dieren[0].descriptiveValues
    expect(descriptiveValues?.indExport).toBe(true)
    expect(descriptiveValues).not.toHaveProperty("dierWerknummer")
    expect(descriptiveValues).not.toHaveProperty("naam")
  })

  it("should not map ind* fields that are not J/N, such as the echoed indExportwaardigheid", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        indExportwaardigheid: { _: "EXP" },
        dieren: { dierLevensnummer: { _: "1" } },
      }),
      { enrichResponse: true },
    )

    expect(result.indExportwaardigheid).toBe("EXP")
    expect(result.descriptiveValues).toBeUndefined()
  })

  it("should prefer the live code lists and fall back to the built-in labels", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        dieren: {
          dierSoort: { _: "1" },
          dierGeslacht: { _: "V" },
          dierHaarkleur: { _: "ZB" },
          dierLandcode: { _: "NL" },
          moederLandcode: { _: "XX" },
        },
      }),
      {
        enrichResponse: true,
        codelists: {
          Diersoort: new Map([["1", "Rund (live)"]]),
          Haarkleur: new Map([["ZB", "Zwartbont"]]),
          Land: new Map([["NL", "NEDERLAND"]]),
        },
      },
    )

    expect(result.dieren[0].descriptiveValues).toEqual({
      dierSoort: "Rund (live)",
      dierGeslacht: "Vrouwelijk",
      dierHaarkleur: "Zwartbont",
      dierLandcode: "NEDERLAND",
    })
  })

  it("should label reden einde, haarkleur and land codes in the details response", () => {
    const result = transformRaadplegenDierDetails(
      envelope("raadplegenDierDetailsResponse", {
        dierDetails: {
          dierRedenEinde: { _: "SL" },
          moederHaarkleur: { _: "RB" },
          dierHerkomstLandcode: { _: "DE" },
        },
      }),
      {
        enrichResponse: true,
        codelists: {
          RedenEinde: new Map([["SL", "Slacht"]]),
          Haarkleur: new Map([["RB", "Roodbont"]]),
          Land: new Map([["DE", "DUITSLAND"]]),
        },
      },
    )

    expect(result.dierDetails?.descriptiveValues).toEqual({
      dierRedenEinde: "Slacht",
      moederHaarkleur: "Roodbont",
      dierHerkomstLandcode: "DUITSLAND",
    })
  })

  it("should convert xsi:nil elements to null", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        dieren: { dierLevensnummer: { _: "1" }, naam: { $: { "xsi:nil": "true" } } },
      }),
    )

    expect(result.dieren[0].naam).toBeNull()
  })

  it("should convert nil elements with another XMLSchema-instance prefix to null", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        dieren: { dierLevensnummer: { _: "1" }, naam: { $: { "ns5:nil": "true" } } },
      }),
    )

    expect(result.dieren[0].naam).toBeNull()
  })

  it("should turn empty list elements into empty arrays", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        verwerkingsresultaat: {
          succesIndicator: "J",
          opmerkingen: { $: { "xmlns:ns5": "http://www.ienr.org/schemas/types/algemeen_v3_0" } },
        },
        dieren: "",
      }),
    )

    expect(result.verwerkingsresultaat?.opmerkingen).toEqual([])
    expect(result.dieren).toEqual([])
  })

  it("should normalise the verwerkingsresultaat lists", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        verwerkingsresultaat: {
          succesIndicator: "J",
          opmerkingen: { soortOpmerking: "1", codeOpmerking: "A", tekstOpmerking: "Test" },
        },
      }),
    )

    expect(result.verwerkingsresultaat?.opmerkingen).toHaveLength(1)
    expect(result.verwerkingsresultaat?.overigeControleResultaten).toEqual([])
  })

  it("should throw RvoVerwerkingsresultaatError on a blocking error", () => {
    const response = envelope("raadplegenDierenResponse", {
      verwerkingsresultaat: {
        foutcode: "IRD-00001",
        foutmelding: "Onjuiste zoekcriteria",
        soortFoutIndicator: "F",
        succesIndicator: "N",
      },
    })

    expect(() => transformRaadplegenDieren(response)).toThrow(RvoVerwerkingsresultaatError)
    expect(() => transformRaadplegenDieren(response)).toThrow("IRD-00001: Onjuiste zoekcriteria")
  })

  it("should read a verwerkingsresultaat whose fields carry their own namespace declarations", async () => {
    // Structure as returned by the I&R acceptance environment
    const xml = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>
<raadplegenDierenResponse xmlns="http://www.ienr.org/schemas/types/dieren_v3_0"><requestID>1</requestID>
<verwerkingsresultaat>
<ns1:foutcode xmlns:ns1="http://www.ienr.org/schemas/types/algemeen_v3_0">IRD-00213</ns1:foutcode>
<ns2:foutmelding xmlns:ns2="http://www.ienr.org/schemas/types/algemeen_v3_0">U bent niet gemachtigd door deze houder</ns2:foutmelding>
<ns3:soortFoutIndicator xmlns:ns3="http://www.ienr.org/schemas/types/algemeen_v3_0">F</ns3:soortFoutIndicator>
<ns4:succesIndicator xmlns:ns4="http://www.ienr.org/schemas/types/algemeen_v3_0">N</ns4:succesIndicator>
</verwerkingsresultaat></raadplegenDierenResponse></soapenv:Body></soapenv:Envelope>`
    const parsed: unknown = await new xml2js.Parser({
      explicitArray: false,
      tagNameProcessors: [xml2js.processors.stripPrefix],
    }).parseStringPromise(xml)

    expect(() => transformRaadplegenDieren(parsed)).toThrow(
      "IRD-00213: U bent niet gemachtigd door deze houder",
    )
  })

  it("should not throw on a warning", () => {
    const result = transformRaadplegenDieren(
      envelope("raadplegenDierenResponse", {
        verwerkingsresultaat: {
          foutcode: "IRD-00002",
          foutmelding: "Meer dieren gevonden",
          soortFoutIndicator: "W",
          succesIndicator: "N",
        },
        dieren: { dierLevensnummer: "1" },
      }),
    )

    expect(result.verwerkingsresultaat?.soortFoutIndicator).toBe("W")
    expect(result.dieren).toHaveLength(1)
  })
})

describe("transformRaadplegenDierDetails", () => {
  it("should clean xml2js artifacts and ensure sub-arrays", () => {
    const rawXml2js = {
      Envelope: {
        Body: {
          raadplegenDierDetailsResponse: {
            dierDetails: {
              dierLevensnummer: { _: "444440455" },
            },
            dierDetailsVerblijfplaatsen: {
              meldingeenheid: { _: "123" },
            },
            // other arrays are missing, should be populated with []
          },
        },
      },
    }

    const result = transformRaadplegenDierDetails(rawXml2js)
    expect(result.dierDetails?.dierLevensnummer).toBe("444440455")
    expect(Array.isArray(result.dierDetailsVerblijfplaatsen)).toBe(true)
    expect(result.dierDetailsVerblijfplaatsen[0].meldingeenheid).toBe("123")
    expect(result.dierBuitenlandseVerblijven).toEqual([])
    expect(result.dierVlaggen).toEqual([])
    expect(result.dierNakomelingen).toEqual([])
    expect(result.overigeDieren).toEqual([])
  })

  it("should enrich details response with descriptiveValues recursively when enrichResponse is true", () => {
    const rawXml2js = {
      Envelope: {
        Body: {
          raadplegenDierDetailsResponse: {
            dierDetails: {
              dierSoort: { _: "11" },
              dierGeslacht: { _: "M" },
            },
            merkGegevens: {
              merkInGebruik: { _: "N" },
            },
          },
        },
      },
    }

    const result = transformRaadplegenDierDetails(rawXml2js, { enrichResponse: true })
    expect(result.dierDetails?.descriptiveValues).toBeDefined()
    expect(result.dierDetails?.descriptiveValues?.dierSoort).toBe("Honden")
    expect(result.dierDetails?.descriptiveValues?.dierGeslacht).toBe("Mannelijk")

    expect(result.merkGegevens[0].descriptiveValues).toBeDefined()
    expect(result.merkGegevens[0].descriptiveValues?.merkInGebruik).toBe(false)
  })

  it("should return empty lists for an empty response", () => {
    const result = transformRaadplegenDierDetails({})
    expect(result.overigeDieren).toEqual([])
    expect(result.merkGegevens).toEqual([])
  })

  it("should normalise the lists of overigeDieren without adding a nested overigeDieren", () => {
    const result = transformRaadplegenDierDetails(
      envelope("raadplegenDierDetailsResponse", {
        dierDetails: { dierLevensnummer: "1" },
        overigeDieren: {
          dierDetails: { dierLevensnummer: "2" },
          dierVlaggen: { vlagsoort: "Test" },
        },
      }),
    )

    expect(result.overigeDieren).toHaveLength(1)
    const overig = result.overigeDieren[0]
    expect(overig.dierDetails?.dierLevensnummer).toBe("2")
    expect(overig.dierVlaggen).toHaveLength(1)
    expect(overig.merkGegevens).toEqual([])
    expect(overig).not.toHaveProperty("overigeDieren")
  })
})
