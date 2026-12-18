import { RvoClient } from "../src/client"
import * as readline from "node:readline"
import * as fs from "node:fs"
import * as path from "node:path"
import "dotenv/config"

try {
  // Configuration from environment variables
  const clientId = process.env.CLIENT_ID
  const clientName = process.env.CLIENT_NAME
  const redirectUri = process.env.REDIRECT_URI
  let pkioPrivateKey = process.env.PKIO_PRIVATE_KEY
  const env = (process.env.NODE_ENV === "production" ? "production" : "acceptance") as
    | "acceptance"
    | "production"

  if (!clientId || !clientName || !redirectUri || !pkioPrivateKey) {
    console.error(
      "Error: Missing required environment variables (CLIENT_ID, CLIENT_NAME, REDIRECT_URI, PKIO_PRIVATE_KEY).",
    )
    console.error("Please check your .env file.")
    process.exit(1)
  }

  // If the private key looks like a file path, read the file content
  if (
    !pkioPrivateKey.includes("PRIVATE KEY") &&
    (pkioPrivateKey.endsWith(".pem") || pkioPrivateKey.endsWith(".key"))
  ) {
    try {
      pkioPrivateKey = fs.readFileSync(pkioPrivateKey, "utf8")
    } catch (error) {
      console.error(`Error reading private key file at ${pkioPrivateKey}:`, error)
      process.exit(1)
    }
  }

  console.log("--- RVO TVS Connection Example (DierenWS - Animal Registrations) ---")
  console.log(`Environment: ${env}`)

  const client = new RvoClient({
    environment: env,
    authMode: "TVS",
    clientName: clientName,
    requestTimeoutMs: 30000,
    tvs: {
      clientId: clientId,
      redirectUri: redirectUri,
      pkioPrivateKey: pkioPrivateKey,
    },
  })

  // Step 1: Get Authorization URL
  const authUrl = client.getAuthorizationUrl({
    services: [
      "raadplegenDieren",
      "raadplegenDierDetails",
      "rdplnHoudersWaarvoorGemachtigd",
      "rdplgnMEUBNWaarvoorGemachtigd",
    ],
  })

  console.log("\n1. Please open the following URL in your browser to authorize:")
  console.log(authUrl)
  console.log(
    '\nAfter authorization, RVO will redirect to your REDIRECT_URI with a "code" parameter.',
  )

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  })

  const ask = (query: string): Promise<string> =>
    new Promise<string>((resolve) => rl.question(query, resolve))

  try {
    const authorizationCodeRaw = await ask(
      "Please paste the authorization code from the redirect URL here: ",
    )
    const authorizationCode = authorizationCodeRaw.trim()

    if (!authorizationCode) {
      console.error("\nERROR: No authorization code provided.")
      throw new Error("No authorization code provided.")
    }

    console.log("\n2. Exchanging authorization code for access token...")
    const tokenData = await client.exchangeAuthCode(authorizationCode)
    console.log("Expires In (seconds):", tokenData.expires_in)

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
        console.error("\nERROR: A UBN or KvK number is required for raadplegenDieren.")
        throw new Error("Required search parameters missing.")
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

    const formatRaw = await ask("\nChoose output format (xml/json) [default: json]: ")
    const format = formatRaw.trim().toLowerCase() === "xml" ? "xml" : "json"

    const tempDir = path.join(process.cwd(), "temp")
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir)
    }

    const selection = {
      selRelatienummerHouder: relatieHouder,
      selMeldingeenheid: ubn,
    }

    console.log("\n3. Fetching animal list using raadplegenDieren...")
    if (format === "xml") {
      const xml = await client.raadplegenDieren({
        ...selection,
        selDierSoort: dierSoort,
        outputFormat: "xml",
      })
      const listFilePath = path.join(tempDir, "output-dieren-lijst.xml")
      fs.writeFileSync(listFilePath, xml, "utf8")
      // Raw XML is not checked for a blocking verwerkingsresultaat (only "json" throws on it)
      console.log(
        `Raw animal list written to: ${listFilePath}. Check its verwerkingsresultaat for RVO errors.`,
      )
    } else {
      const listResult = await client.raadplegenDieren({
        ...selection,
        selDierSoort: dierSoort,
        outputFormat: "json",
      })
      const listFilePath = path.join(tempDir, "output-dieren-lijst.json")
      fs.writeFileSync(listFilePath, JSON.stringify(listResult, null, 2), "utf8")
      console.log(`Successfully fetched animal list. Output written to: ${listFilePath}`)

      // Query the details of the first animal in the list
      const firstAnimal = listResult.dieren[0]
      if (firstAnimal?.dierLevensnummer) {
        console.log(
          `\n4. Automatically fetching details for first animal (${firstAnimal.dierLandcode ?? "NL"} ${firstAnimal.dierLevensnummer})...`,
        )
        const detailsResult = await client.raadplegenDierDetails({
          ...selection,
          selDierLevensnummer: firstAnimal.dierLevensnummer,
          selDierLandcode: firstAnimal.dierLandcode ?? undefined,
          indVerblijfplaatsen: "J",
          indVlaggen: "J",
          indNakomelingen: "J",
          indMerken: "J",
          outputFormat: "json",
        })

        const detailsFilePath = path.join(tempDir, "output-dier-details.json")
        fs.writeFileSync(detailsFilePath, JSON.stringify(detailsResult, null, 2), "utf8")
        console.log(`Successfully fetched animal details. Output written to: ${detailsFilePath}`)
      } else {
        console.log(
          `\nNo animals of diersoort ${dierSoort} found on this UBN. Try another diersoort code.`,
        )
      }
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
        "npx tsx --use-system-ca examples/request-dieren-tvs.ts",
    )
  }
  process.exitCode = 1
}
