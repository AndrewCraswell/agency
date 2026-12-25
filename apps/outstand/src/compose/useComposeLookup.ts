import { useEffect, useState } from "react"
import { organizationHeaders, readJson } from "../adapters/httpClient"
import { useOrganization } from "../context"
import { choices, type Lookup, type Choices } from "../domain/composeLookup"

type Result = { key: string; value?: Choices; issue?: string }

export function useComposeLookup(input: Lookup | undefined) {
  const { account } = useOrganization()
  const [result, set] = useState<Result>()
  const [attempt, retry] = useState(0)
  const key = input && JSON.stringify(input)

  useEffect(() => {
    if (!key) {
      return
    }

    const controller = new AbortController()

    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/compose", {
          method: "POST",
          headers: { ...organizationHeaders(account), "Content-Type": "application/json" },
          body: key,
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
        })

        if (!response.ok) {
          if (!controller.signal.aborted) {
            const issue = response.status === 403 ? "Check your access to this account." : "Couldn’t load results."
            set({ key, issue })
          }

          return
        }

        const value = choices.parse(await readJson(response))

        if (!controller.signal.aborted) {
          set({ key, value })
        }
      } catch {
        if (!controller.signal.aborted) {
          set({ key, issue: "Couldn’t load results." })
        }
      }
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, account, attempt])

  return {
    loading: !!key && result?.key !== key,
    value: key && result?.key === key ? result.value : undefined,
    issue: key && result?.key === key ? result.issue : undefined,
    retry: () => {
      set(undefined)
      retry(attempt + 1)
    }
  }
}
