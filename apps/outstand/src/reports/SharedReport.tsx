import { Button } from "@buildkitgg/shadcn/button"
import { Printer } from "lucide-react"
import { useEffect, useState } from "react"
import { sharedReport } from "../adapters/sharing"
import type { ClientCopy } from "../domain/clientCopy"
import { ClientReport } from "./ClientReport"
import { DownloadReport } from "./DownloadReport"

export function SharedReport() {
  const [copy, setCopy] = useState<ClientCopy>()
  const [restricted, setRestricted] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let controller = new AbortController()

    async function load() {
      controller.abort()
      controller = new AbortController()
      const { signal } = controller
      setCopy(undefined)
      setRestricted(false)
      setError("")

      try {
        const result = await sharedReport(location.hash.slice(1), signal)

        if (!result && !signal.aborted) {
          setRestricted(true)
          setError("Sign in as the invited reviewer, then return here to open the report.")

          return
        }

        if (!signal.aborted) {
          setCopy(result)
        }
      } catch {
        if (!signal.aborted) {
          setError("This link is unavailable. Ask your agency for a new link.")
        }
      }
    }

    void load()
    window.addEventListener("hashchange", load)

    return () => {
      controller.abort()
      window.removeEventListener("hashchange", load)
    }
  }, [])

  if (!copy) {
    return (
      <main className="mx-auto max-w-lg py-24 px-6 space-y-4">
        <h1>Client report</h1>
        <output>{error || "Opening report…"}</output>
        {restricted && (
          <a className="block font-medium text-primary underline" target="_blank" rel="noreferrer" href="/sign-in">
            Sign in to Outstand
          </a>
        )}
        {error && (
          <Button variant="outline" onClick={() => location.reload()}>
            Try again
          </Button>
        )}
      </main>
    )
  }

  return (
    <main className="min-h-svh bg-muted px-4 pb-10 print:bg-background print:p-0">
      <header className="max-w-4xl mx-auto py-6 flex flex-wrap gap-3 items-center print:hidden">
        <strong className="grow">{copy.organizationName}</strong>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer />
          Print
        </Button>
        <DownloadReport copy={copy} />
      </header>
      <ClientReport copy={copy} />
    </main>
  )
}
