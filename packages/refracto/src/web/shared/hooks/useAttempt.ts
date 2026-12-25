import { describeError } from "../api/describeError.ts"
import { useNotify } from "./useNotify.tsx"

/** Runs a request and says so when it fails or isn't built yet. Resolves to whether it worked. */
export function useAttempt() {
  const notify = useNotify()

  return async <Result>(request: () => Promise<Result>): Promise<boolean> => {
    try {
      await request()

      return true
    } catch (error) {
      const { message, isNotImplemented } = describeError(error)
      notify(
        isNotImplemented
          ? { title: message, intent: "info" }
          : { title: "That didn’t work", body: message, intent: "error" }
      )

      return false
    }
  }
}
