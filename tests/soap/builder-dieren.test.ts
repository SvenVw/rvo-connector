import { describe, it, expect } from "vitest"
import {
  buildRaadplegenDierenRequest,
  buildRaadplegenDierDetailsRequest,
} from "../../src/soap/builder"

describe("buildRaadplegenDierenRequest", () => {
  it("should build a basic request with mandatory fields", () => {
    const xml = buildRaadplegenDierenRequest({
      selRelatienummerHouder: "123456",
      selMeldingeenheid: "789012",
    })

    expect(xml).toContain("<dier:raadplegenDieren>")
    expect(xml).toContain("<dier:requestID>")
    expect(xml).toContain("<dier:selRelatienummerHouder>123456</dier:selRelatienummerHouder>")
    expect(xml).toContain("<dier:selMeldingeenheid>789012</dier:selMeldingeenheid>")
  })

  it("should include optional fields", () => {
    const xml = buildRaadplegenDierenRequest({
      selRelatienummerHouder: "123456",
      selMeldingeenheid: "789012",
      selDierSoort: "1",
      selDierLandcode: "NL",
      selDierLevensnummer: "444440455",
      aantal: 50,
    })

    expect(xml).toContain("<dier:selDierSoort>1</dier:selDierSoort>")
    expect(xml).toContain("<dier:selDierLandcode>NL</dier:selDierLandcode>")
    expect(xml).toContain("<dier:selDierLevensnummer>444440455</dier:selDierLevensnummer>")
    expect(xml).toContain("<dier:aantal>50</dier:aantal>")
  })

  it("should escape special characters in XML fields", () => {
    const xml = buildRaadplegenDierenRequest({
      selRelatienummerHouder: "123&456",
      selMeldingeenheid: "789<012",
      selDierLandcode: "N'L",
    })

    expect(xml).toContain("123&amp;456")
    expect(xml).toContain("789&lt;012")
    expect(xml).toContain("N&apos;L")
  })

  it("should send selPeilDatum and selPeilDatumHoog with the XSD element names", () => {
    const xml = buildRaadplegenDierenRequest({
      selRelatienummerHouder: "123",
      selMeldingeenheid: "456",
      selPeilDatum: "01-01-2026",
      selPeilDatumHoog: "31-12-2026",
    })

    expect(xml).toContain("<dier:selPeilDatum>01-01-2026</dier:selPeilDatum>")
    expect(xml).toContain("<dier:selPeilDatumHoog>31-12-2026</dier:selPeilDatumHoog>")
  })

  it("should write the fields in the order of the XSD sequence", () => {
    const xml = buildRaadplegenDierenRequest({
      aantal: 10,
      selMeldingeenheid: "456",
      selRelatienummerHouder: "123",
      selDierSoort: "1",
    })

    const order = [
      "requestID",
      "selDierSoort",
      "selRelatienummerHouder",
      "selMeldingeenheid",
      "aantal",
    ]
    const positions = order.map((field) => xml.indexOf(`<dier:${field}>`))
    expect(positions.every((pos) => pos > -1)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it("should use a requestID of at most 20 characters", () => {
    const xml = buildRaadplegenDierenRequest({
      selRelatienummerHouder: "123",
      selMeldingeenheid: "456",
    })

    const requestId = /<dier:requestID>(.*)<\/dier:requestID>/.exec(xml)?.[1] ?? ""
    expect(requestId.length).toBeGreaterThan(0)
    expect(requestId.length).toBeLessThanOrEqual(20)
  })

  it("should not put credentials in the SOAP envelope", () => {
    const xml = buildRaadplegenDierenRequest({
      selRelatienummerHouder: "123",
      selMeldingeenheid: "456",
    })

    expect(xml).not.toContain("<soapenv:Header>")
    expect(xml).not.toContain("UsernameToken")
  })
})

describe("buildRaadplegenDierDetailsRequest", () => {
  it("should build a basic request", () => {
    const xml = buildRaadplegenDierDetailsRequest({
      selRelatienummerHouder: "123456",
      selMeldingeenheid: "789012",
      indVerblijfplaatsen: "J",
      indVlaggen: "J",
    })

    expect(xml).toContain("<dier:raadplegenDierDetails>")
    expect(xml).toContain("<dier:requestID>")
    expect(xml).toContain("<dier:selRelatienummerHouder>123456</dier:selRelatienummerHouder>")
    expect(xml).toContain("<dier:selMeldingeenheid>789012</dier:selMeldingeenheid>")
    expect(xml).toContain("<dier:indVerblijfplaatsen>J</dier:indVerblijfplaatsen>")
    expect(xml).toContain("<dier:indVlaggen>J</dier:indVlaggen>")
  })

  it("should leave out empty and undefined values", () => {
    const xml = buildRaadplegenDierDetailsRequest({
      selDierLevensnummer: "NL123456789012",
      selDierWerknummer: "",
      indMerken: undefined,
    })

    expect(xml).toContain("<dier:selDierLevensnummer>NL123456789012</dier:selDierLevensnummer>")
    expect(xml).not.toContain("selDierWerknummer")
    expect(xml).not.toContain("indMerken")
  })
})
