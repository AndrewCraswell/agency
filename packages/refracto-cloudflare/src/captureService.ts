import { attempted } from "./attempted.ts"

const NAME = "refracto-service"

/** With this, a farm tells what it is, even to someone whom it doesn't know. */
export const CAPTURE_SERVICE = { [NAME]: "capture" }

const ANSWER_LIMIT_MS = 5000

/**
 * Says whether a farm answers at this address. Anyone who is signed in can choose the address, so nothing else of the answer
 * may reach them, and the request says nothing about them.
 */
export async function isCaptureService(address: string): Promise<boolean> {
  const url = URL.canParse(address) ? new URL(address) : null

  if (url?.protocol !== "https:") {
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
