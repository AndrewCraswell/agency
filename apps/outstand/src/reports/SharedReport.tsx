import { Button } from "@buildkitgg/shadcn/button"
import { Printer } from "lucide-react"
import { useEffect, useState } from "react"
import { sharedReport } from "../adapters/sharing"
import type { ClientCopy } from "../domain/clientCopy"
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
      <article className="mx-auto max-w-4xl rounded-xl bg-card p-6 md:p-12 shadow-sm print:shadow-none print:p-0 wrap-anywhere space-y-9 motion-safe:animate-reveal">
        <div className="flex flex-wrap gap-3 items-baseline justify-between border-b pb-6">
          <strong className="text-xl border-l-4 pl-3" style={{ borderColor: copy.accent ?? "var(--primary)" }}>
            {copy.workspaceName}
          </strong>
          <span>{copy.period}</span>
        </div>
        <section className="space-y-4">
          <h1 className={"text-3xl leading-tight md:text-4xl " + (copy.editorial ? "font-serif" : "font-bold")}>
            {copy.title}
          </h1>
          <p className="whitespace-pre-wrap text-base leading-relaxed">{copy.body}</p>
        </section>
        {!copy.metrics.length && <p>No measurements for {copy.period}.</p>}
        {copy.metrics.length > 0 && (
          <dl className="grid gap-6 grid-cols-2 md:grid-cols-4 bg-secondary text-secondary-foreground rounded-xl p-6 break-inside-avoid">
            {copy.metrics.map((m) => (
              <div key={m.label} className="space-y-1">
                <dt>{m.label}</dt>
                <dd className="font-semibold text-2xl">{m.value}</dd>
                {m.detail && <dd className="text-xs">{m.detail}</dd>}
              </div>
            ))}
          </dl>
        )}
        {copy.groups.map((g) => (
          <section key={g.title}>
            <h2 className="mb-4">{g.title}</h2>
            <dl>
              {g.rows.map((r, i) => (
                <div key={i} className="flex gap-4 justify-between border-t py-3 break-inside-avoid">
                  <dt className="font-medium">{r.label}</dt>
                  <dd className="text-right tabular-nums">
                    {r.value}
                    {r.detail && <small className="block text-muted-foreground">{r.detail}</small>}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {copy.next && (
          <section className="p-6 bg-muted rounded-lg space-y-3">
            <h2>Next steps</h2>
            <p className="whitespace-pre-wrap">{copy.next}</p>
          </section>
        )}
        <footer className="border-t pt-5 text-muted-foreground">{copy.organizationName}</footer>
      </article>
    </main>
  )
}
