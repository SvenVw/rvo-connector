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
    // Only digits: values from RVO are printed to the log
    const digits = (value: string | null | undefined): string => (value ?? "").replace(/\D/g, "")

    let ubn = (
      await ask(
        "\nPlease enter the Meldingeenheid (UBN) to query animals [empty: look up by KvK]: ",
      )
    ).trim()
    let relatieHouder = ""
    let diersoortenOpUbn: string[] = []

    if (!ubn) {
      const kvk = (
        await ask("\nPlease enter the KvK number of the houder (farmer) [required]: ")
      ).trim()
      if (!kvk) {
        throw new Error("A UBN or KvK number is required for raadplegenDieren.")
      }
      console.log("\nLooking up the UBNs of this KvK number using rdplgnMEUBNWaarvoorGemachtigd...")
      const { meldingeenheidgegevens } = await client.rdplgnMEUBNWaarvoorGemachtigd({
        selHouderIdAlternatief: kvk,
        selHouderIdAlternatiefType: "KVK",
        outputFormat: "json",
      })
      for (const me of meldingeenheidgegevens) {
        const soorten = me.diersoortgegevens.map((d) => digits(d.dierSoort))
        const ended = me.datumEindeME ? " (ended)" : ""
        console.log(
          `  UBN ${digits(me.MEnummer)}${ended}: diersoorten ${soorten.join(", ") || "-"}`,
        )
      }
      // A houder can have several UBNs; this example uses the first that has not ended
      const first = meldingeenheidgegevens.find(
        (me) => me.MEnummer && me.relatienummerHouder && !me.datumEindeME,
      )
      if (!first?.MEnummer) {
        throw new Error("No active UBN found for this KvK number that you are authorised for.")
      }
      ubn = first.MEnummer
      relatieHouder = first.relatienummerHouder ?? ""
      diersoortenOpUbn = first.diersoortgegevens.flatMap((d) =>
        d.dierSoort && !d.datumEinde ? [d.dierSoort] : [],
      )
      console.log(`Using UBN ${digits(ubn)} of relatienummer houder ${digits(relatieHouder)}`)
    } else {
      // The houder (farmer) responsible for the UBN, not your own relatienummer as gemachtigde:
      // RVO answers IRD-00269 for a relatie without UBN and IRD-00213 without a machtiging.
      relatieHouder = (
        await ask(
          "\nPlease enter the Relatienummer of the houder (farmer) responsible for this UBN [empty: look it up]: ",
        )
      ).trim()
    }

    if (!relatieHouder) {
      console.log("\nLooking up the houder of this UBN using rdplnHoudersWaarvoorGemachtigd...")
      const houders = await client.rdplnHoudersWaarvoorGemachtigd({
        selHouderIdAlternatief: ubn,
        selHouderIdAlternatiefType: "UBN",
        outputFormat: "json",
      })
      relatieHouder = houders.houdergegevens[0]?.relatienummerHouder ?? ""
      if (!relatieHouder) {
        throw new Error("No houder found for this UBN that authorised you.")
      }
      console.log(`Found relatienummer houder: ${digits(relatieHouder)}`)
    }

    // Without a levensnummer, RVO requires a diersoort (IRD-00367)
    const defaultDierSoort = diersoortenOpUbn[0] ?? "1"
    const dierSoort =
      (
        await ask(
          `\nPlease enter the Diersoort code (1 = rund, 3 = schaap, 4 = geit, 7 = paardachtigen) [default: ${digits(defaultDierSoort)}]: `,
        )
      ).trim() || defaultDierSoort

    const tempDir = path.join(process.cwd(), "temp")
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir)
    }

    console.log("\n1. Fetching animal list using raadplegenDieren...")
    const listResult = await client.raadplegenDieren({
      selRelatienummerHouder: relatieHouder,
      selMeldingeenheid: ubn,
      selDierSoort: dierSoort,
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
      console.log(
        `\nNo animals of diersoort ${dierSoort} found on this UBN. Try another diersoort code.`,
      )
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
