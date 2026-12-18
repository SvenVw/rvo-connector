import { describe, it, expect } from "vitest"
import {
  buildRaadplegenDiersoortenRequest,
  buildRaadplegenDomeinenRequest,
  buildRaadplegenHaarkleurenRequest,
  buildRaadplegenLandenRequest,
} from "../../src/soap/builder"

describe("ReferentieWS request builders", () => {
  it.each([
    ["raadplegenHaarkleuren", buildRaadplegenHaarkleurenRequest],
    ["raadplegenLanden", buildRaadplegenLandenRequest],
    ["raadplegenDiersoorten", buildRaadplegenDiersoortenRequest],
  ])("should build a %s request with only a requestID", (operation, build) => {
    const xml = build()

    expect(xml).toContain('xmlns:ref="http://www.ienr.org/schemas/types/referentie_v3_0"')
    expect(xml).toContain(`<ref:${operation}>`)
    expect(xml).toMatch(/<ref:requestID>[0-9a-f]{20}<\/ref:requestID>/)
    expect(xml).not.toContain("selDomeincode")
    expect(xml).not.toContain("Password")
  })

  it("should build a raadplegenDomeinen request with the escaped domain code", () => {
    const xml = buildRaadplegenDomeinenRequest("IRD_<X>")

    expect(xml).toContain("<ref:raadplegenDomeinen>")
    expect(xml).toContain("<ref:selDomeincode>IRD_&lt;X&gt;</ref:selDomeincode>")
    // selDomeincode follows requestID in domeinenRequestType
    expect(xml.indexOf("<ref:requestID>")).toBeLessThan(xml.indexOf("<ref:selDomeincode>"))
  })
})
