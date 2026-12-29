import { use } from "react"
import { describeError } from "../api/describeError.ts"
import { SaveSpotContext, type SaveProblem } from "../components/SaveSpot/SaveSpotContext.ts"
import { useNotify } from "./useNotify.tsx"

interface Messengers {
  notify: ReturnType<typeof useNotify>
  /** Shows a problem next to where it happened. Without it, problems become toasts. */
  report: ((problem: SaveProblem) => void) | null
}

/**
 * Saves something small right away. When that fails, it says what wasn't saved next to where it happened, and one press
 * tries again. Resolves to whether it worked the first time.
 */
export function useSave() {
  const notify = useNotify()
  const report = use(SaveSpotContext)

  return <Result>(problemTitle: string, request: () => Promise<Result>) =>
    save(problemTitle, request, { notify, report })
}

async function save<Result>(
  problemTitle: string,
  request: () => Promise<Result>,
  messengers: Messengers
): Promise<boolean> {
  try {
    await request()

    return true
  } catch (error) {
    const { notify, report } = messengers
    const { message, isNotImplemented, isRefused } = describeError(error)
    const onRetry = () => void save(problemTitle, request, messengers)

    // Trying again wouldn’t help.
    if (isNotImplemented || isRefused) {
      notify({ title: message, intent: "info" })
    } else if (report) {
      report({ title: problemTitle, onRetry })
    } else {
      notify({ title: problemTitle, intent: "error", onRetry })
    }

    return false
  }
}
