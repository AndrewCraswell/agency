// Runs Playwright's browser server in the container. Each connection gets a browser of its own.
import { readFile } from "node:fs/promises"

const PORT = 3000
const CHECK_EVERY_MS = 5000
const STOP_AFTER_MS = 30_000

/** Linux lists connections with the port in hexadecimal, and "01" for one that is open. */
const openConnection = new RegExp(
  `^\\s*\\d+: \\w+:${PORT.toString(16).toUpperCase().padStart(4, "0")} \\w+:\\w+ 01 `,
  "m"
)

// Without a secret path, any web page open on the computer could connect.
process.argv.splice(2, Infinity, "run-server", "--host", "0.0.0.0", "--port", String(PORT), "--unsafe")
process.argv.push("--path", `/${process.env.REFRACTO_SECRET}`)
await import("./node_modules/playwright-core/cli.js")

// A run that is stopped halfway can't stop its container, so the container stops itself when nobody is connected.
let lastUsed = Date.now()
setInterval(async () => {
  const lists = await Promise.all(
    ["/proc/net/tcp", "/proc/net/tcp6"].map((file) => readFile(file, "utf8").catch(() => ""))
  )

  if (lists.some((list) => openConnection.test(list))) {
    lastUsed = Date.now()
  } else if (Date.now() - lastUsed > STOP_AFTER_MS) {
    process.exit(0)
  }
}, CHECK_EVERY_MS)
