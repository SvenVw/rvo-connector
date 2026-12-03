import { RvoClient } from "../src/client"
import * as readline from "node:readline"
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

  console.log("--- RVO ABA Connection Example (DierenWS - Animal Registrations) ---")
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

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  })

  const ask = (query: string): Promise<string> =>
    new Promise<string>((resolve) => rl.question(query, resolve))

  try {
    const ubn = (
      await ask("\nPlease enter the Meldingeenheid (UBN) to query animals [required]: ")
    ).trim()
    const relatieHouder = (await ask("\nPlease enter the Relatienummer Houder [required]: ")).trim()

    if (!ubn || !relatieHouder) {
      throw new Error("Both UBN and Relatienummer Houder are required for raadplegenDieren.")
    }

    const tempDir = path.join(process.cwd(), "temp")
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir)
    }

    console.log("\n1. Fetching animal list using raadplegenDieren...")
    const listResult = await client.raadplegenDieren({
      selRelatienummerHouder: relatieHouder,
      selMeldingeenheid: ubn,
      outputFormat: "json",
      enrichResponse: true,
    })

    const listFilePath = path.join(tempDir, "output-dieren-lijst.json")
    fs.writeFileSync(listFilePath, JSON.stringify(listResult, null, 2), "utf8")
    console.log(
      `Fetched ${listResult.dieren.length} animal(s) (succesIndicator: ${listResult.verwerkingsresultaat?.succesIndicator ?? "?"}). Output written to: ${listFilePath}`,
    )

    const firstAnimal = listResult.dieren[0]
    if (!firstAnimal?.dierLevensnummer) {
      console.log("\nNo animals found in the returned list to query details for.")
    } else {
      console.log("\n2. Fetching details for the first animal using raadplegenDierDetails...")
      const detailsResult = await client.raadplegenDierDetails({
        selRelatienummerHouder: relatieHouder,
        selMeldingeenheid: ubn,
        selDierLevensnummer: firstAnimal.dierLevensnummer,
        selDierLandcode: firstAnimal.dierLandcode ?? undefined,
        indVerblijfplaatsen: "J",
        indVlaggen: "J",
        indNakomelingen: "J",
        indMerken: "J",
        outputFormat: "json",
        enrichResponse: true,
      })

      const detailsFilePath = path.join(tempDir, "output-dier-details.json")
      fs.writeFileSync(detailsFilePath, JSON.stringify(detailsResult, null, 2), "utf8")
      console.log(`Fetched animal details. Output written to: ${detailsFilePath}`)
    }
  } finally {
    rl.close()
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
        "npx tsx --use-system-ca examples/request-dieren-aba.ts",
    )
  }
  process.exitCode = 1
}
