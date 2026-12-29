import { useState } from "react"
import { describeError } from "../api/describeError.ts"
import { useNotify } from "./useNotify.tsx"

export type SendStatus = "failed" | "sending"

/** Sends what someone wrote, and remembers whether it is on its way or didn't arrive. Resolves to whether it worked. */
export function useSend() {
  const notify = useNotify()
  const [status, setStatus] = useState<SendStatus | null>(null)

  async function send<Result>(request: () => Promise<Result>): Promise<boolean> {
    setStatus("sending")

    try {
      await request()
      setStatus(null)

      return true
    } catch (error) {
      const { message, isNotImplemented, isRefused } = describeError(error)
      // Trying again wouldn’t help.
      const isFinal = isNotImplemented || isRefused
      setStatus(isFinal ? null : "failed")

      if (isFinal) {
        notify({ title: message, intent: "info" })
      }

      return false
    }
  }

  return { status, send }
}
