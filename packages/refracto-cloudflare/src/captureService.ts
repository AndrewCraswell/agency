import { attempted } from "./attempted.ts"

const NAME = "refracto-service"

/** With this, a farm tells what it is, even to someone whom it doesn't know. */
export const CAPTURE_SERVICE = { [NAME]: "capture" }

const ANSWER_LIMIT_MS = 5000

/** Names that only mean something inside a network. A name without a dot is one, too. */
const LOCAL_NAME = /^[^.]+$|\.(?:localhost|local|internal|home\.arpa)$/

/** Parsing writes every IPv4 address with four numbers, and puts IPv6 in brackets. */
const IP_ADDRESS = /^(?:[\d.]+|\[.*\])$/

/**
 * Says whether a farm answers at this address. Anyone who is signed in can choose the address, so nothing else of the answer
 * may reach them, and the request says nothing about them. It also never goes to a machine inside a network.
 */
export async function isCaptureService(address: string): Promise<boolean> {
  const url = URL.canParse(address) ? new URL(address) : null

  if (url?.protocol !== "https:" || !isPublicName(url.hostname)) {
    return false
  }

  const answer = await attempted(
    fetch(url.origin, { redirect: "manual", signal: AbortSignal.timeout(ANSWER_LIMIT_MS) })
  )

  if (answer instanceof Error) {
    return false
  }

  await attempted(answer.body?.cancel() ?? Promise.resolve())

  return answer.headers.get(NAME) === CAPTURE_SERVICE[NAME]
}

function isPublicName(hostname: string): boolean {
  const name = hostname.replace(/\.$/, "")

  return !IP_ADDRESS.test(name) && !LOCAL_NAME.test(name)
}
