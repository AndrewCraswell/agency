import { CommandError } from "@better-apps/refracto/commandError"

const HOSTED = "https://app.refracto.dev"

const THIS_COMPUTER = new Set(["localhost", "127.0.0.1", "[::1]"])

/** Reads the address of a dashboard that someone typed. Without one, it's the one that we host. */
export function readAddress(typed: string = HOSTED): string {
  const text = typed.includes("://") ? typed : `https://${typed}`
  const url = URL.canParse(text) ? new URL(text) : null
  const isSafe = url?.protocol === "https:" || (url?.protocol === "http:" && THIS_COMPUTER.has(url.hostname))

  if (!url || !isSafe) {
    throw new CommandError(`--address needs an address that starts with https://, not ${typed}.`, {
      code: "invalidOption"
    })
  }

  return url.origin
}
