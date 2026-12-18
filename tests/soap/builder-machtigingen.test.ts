import { describe, it, expect } from "vitest"
import {
  buildRdplgnMEUBNWaarvoorGemachtigdRequest,
  buildRdplnHoudersWaarvoorGemachtigdRequest,
} from "../../src/soap/builder"

describe("MachtigingenWS request builders", () => {
  it("should build a rdplnHoudersWaarvoorGemachtigd request without criteria", () => {
    const xml = buildRdplnHoudersWaarvoorGemachtigdRequest()

    expect(xml).toContain('xmlns:mtg="http://www.ienr.org/schemas/types/machtigingen_v3_0"')
    expect(xml).toContain("<mtg:rdplnHoudersWaarvoorGemachtigd>")
    expect(xml).toMatch(/<mtg:requestID>[0-9a-f]{20}<\/mtg:requestID>/)
    expect(xml).not.toContain("<mtg:sel")
    expect(xml).not.toContain("Password")
  })

  it("should write the criteria in XSD order and escape them", () => {
    const xml = buildRdplnHoudersWaarvoorGemachtigdRequest({
      aantal: 5,
      selHouderIdAlternatiefType: "UBN",
      selHouderIdAlternatief: "1234<5>",
      selNaamHouder: "",
    })

    expect(xml).toContain("<mtg:selHouderIdAlternatief>1234&lt;5&gt;</mtg:selHouderIdAlternatief>")
    expect(xml).toContain("<mtg:selHouderIdAlternatiefType>UBN</mtg:selHouderIdAlternatiefType>")
    expect(xml).toContain("<mtg:aantal>5</mtg:aantal>")
    expect(xml).not.toContain("selNaamHouder")
    // rdplnHoudersWaarvoorGemachtigdRequestType: ..., selHouderIdAlternatief, selHouderIdAlternatiefType, aantal
    const order = [
      "<mtg:requestID>",
      "<mtg:selHouderIdAlternatief>",
      "<mtg:selHouderIdAlternatiefType>",
      "<mtg:aantal>",
    ]
    const positions = order.map((tag) => xml.indexOf(tag))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it("should build a rdplgnMEUBNWaarvoorGemachtigd request for a KvK number", () => {
    const xml = buildRdplgnMEUBNWaarvoorGemachtigdRequest({
      selHouderIdAlternatief: "12345678",
      selHouderIdAlternatiefType: "KVK",
    })

    expect(xml).toContain("<mtg:rdplgnMEUBNWaarvoorGemachtigd>")
    expect(xml).toContain("<mtg:selHouderIdAlternatief>12345678</mtg:selHouderIdAlternatief>")
    expect(xml).toContain("<mtg:selHouderIdAlternatiefType>KVK</mtg:selHouderIdAlternatiefType>")
  })

  it("should write one selDierSoort element per diersoort, in XSD order", () => {
    const xml = buildRdplgnMEUBNWaarvoorGemachtigdRequest({
      indStalGegevens: "J",
      selDierSoort: ["1", "", "3"],
      selMeldingeenheid: "1234",
    })

    expect(xml.match(/<mtg:selDierSoort>/g)).toHaveLength(2)
    // rdplnMEUBNWaarvoorGemachtigdRequestType: ..., selMeldingeenheid, ..., selDierSoort, ..., indStalGegevens
    const order = [
      "<mtg:selMeldingeenheid>1234<",
      "<mtg:selDierSoort>1<",
      "<mtg:selDierSoort>3<",
      "<mtg:indStalGegevens>J<",
    ]
    const positions = order.map((tag) => xml.indexOf(tag))
    expect(positions.every((position) => position > 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })
})
