import { RvoClient } from "../src/client"
import * as fs from "node:fs"
import * as path from "node:path"
import "dotenv/config"

try {
  // Configuration from environment variables. I&R uses its own ABA account.
  const clientName = process.env.CLIENT_NAME
  const username = process.env.IENR_ABA_USERNAME
  const password = process.env.IENR_ABA_PASSWORD
  const env = (process.env.NODE_ENV === "production" ? "production" : "acceptance") as
    | "acceptance"
    | "production"

  if (!clientName || !username || !password) {
    console.error(
      "Error: Missing required environment variables (CLIENT_NAME, IENR_ABA_USERNAME, IENR_ABA_PASSWORD).",
    )
    console.error("Please check your .env file.")
    process.exit(1)
  }

  console.log("--- RVO ABA Connection Example (ReferentieWS - I&R code lists) ---")
  console.log(`Environment: ${env}`)

  const client = new RvoClient({
    environment: env,
    authMode: "ABA",
    clientName: clientName,
    requestTimeoutMs: 30000,
    aba: {
      username: username,
      password: password,
    },
  })

  const tempDir = path.join(process.cwd(), "temp")
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir)
  }

  /**
   * Writes the cleaned JSON (pretty-printed) and the raw SOAP XML of a code list to temp/.
   *
   * @returns The path of both files, without extension.
   */
  const save = (name: string, json: unknown, xml: string): string => {
    const basePath = path.join(tempDir, `output-referentie-${name}`)
    fs.writeFileSync(`${basePath}.json`, JSON.stringify(json, null, 2), "utf8")
    fs.writeFileSync(`${basePath}.xml`, xml, "utf8")
    return basePath
  }

  // Newlines and other control characters (C0 and C1), which could forge or garble log lines
  // oxlint-disable-next-line no-control-regex -- matching control characters is the point
  const controlCharacters = /[\u0000-\u001f\u007f-\u009f]/g

  /** Makes a value from an RVO response safe to print: removes newlines and other control characters. */
  const printable = (value: unknown): string => String(value).replace(controlCharacters, "")

  // The code lists need no machtiging, so they can be requested in parallel without a houder.
  // Each list is requested twice: as cleaned JSON and as the raw XML RVO sends.
  const [haarkleuren, landen, diersoorten, redenenEinde, indStal] = await Promise.all([
    client.raadplegenHaarkleuren({ outputFormat: "json" }),
    client.raadplegenLanden({ outputFormat: "json" }),
    client.raadplegenDiersoorten({ outputFormat: "json" }),
    client.raadplegenDomeinen({ selDomeincode: "IRD_CODE_REDEN_EINDE_DIR", outputFormat: "json" }),
    client.raadplegenDomeinen({ selDomeincode: "IRD_IND_STAL", outputFormat: "json" }),
  ])
  const [haarkleurenXml, landenXml, diersoortenXml, redenenEindeXml, indStalXml] =
    await Promise.all([
      client.raadplegenHaarkleuren({ outputFormat: "xml" }),
      client.raadplegenLanden({ outputFormat: "xml" }),
      client.raadplegenDiersoorten({ outputFormat: "xml" }),
      client.raadplegenDomeinen({ selDomeincode: "IRD_CODE_REDEN_EINDE_DIR", outputFormat: "xml" }),
      client.raadplegenDomeinen({ selDomeincode: "IRD_IND_STAL", outputFormat: "xml" }),
    ])

  console.log("\nOutput written to (.json and .xml):")
  console.log(
    `  Haarkleuren: ${printable(haarkleuren.haarkleur.length)} -> ${save("haarkleuren", haarkleuren, haarkleurenXml)}`,
  )
  console.log(`  Landen: ${printable(landen.land.length)} -> ${save("landen", landen, landenXml)}`)
  console.log(
    `  Diersoorten: ${printable(diersoorten.diersoorten.length)} -> ${save("diersoorten", diersoorten, diersoortenXml)}`,
  )
  console.log(
    `  Reden einde: ${printable(redenenEinde.domein.length)} -> ${save("reden-einde", redenenEinde, redenenEindeXml)}`,
  )
  console.log(
    `  indStal: ${printable(indStal.domein.length)} -> ${save("ind-stal", indStal, indStalXml)}`,
  )

  // indStal is a code from domain IRD_IND_STAL ("1", "2" or "3"), not a J/N indicator
  const indStalLabels = new Map(indStal.domein.map((d) => [d.code, d.omschrijving]))
  console.log("\nHow stallen are registered per meldbare diersoort (indStal):")
  for (const diersoort of diersoorten.diersoorten.filter((d) => d.indMelding === "J")) {
    const label = indStalLabels.get(diersoort.indStal ?? null) ?? "-"
    console.log(
      `  ${printable(diersoort.code)} ${printable(diersoort.naam)}: ${printable(diersoort.indStal)} (${printable(label)})`,
    )
  }
} catch (error) {
  console.error("\nAn error occurred:", error)
  // The I&R acceptance server does not send its intermediate certificate
  const cause = error instanceof Error ? error.cause : undefined
  if (
    cause instanceof Error &&
    "code" in cause &&
    cause.code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE"
  ) {
    console.error(
      "\nTip: the I&R acceptance server does not send its intermediate TLS certificate. " +
        "Run Node.js with --use-system-ca, before the script name: " +
        "npx tsx --use-system-ca examples/request-referentie-aba.ts",
    )
  }
  process.exitCode = 1
}
