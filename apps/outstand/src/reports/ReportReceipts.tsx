import { Button } from "@buildkitgg/shadcn/button"
import { RefreshCw } from "lucide-react"
import { useState, useEffect, useEffectEvent } from "react"
import { z } from "zod"
import { organizationHeaders, readJson, postJson } from "../adapters/httpClient"
import { useReportContext } from "./useReportContext"

const history = z.object({
  deliveries: z.array(z.object({ recipient: z.email(), pdf: z.number(), created: z.number() })),
  jobs: z.array(
    z.object({ id: z.string(), attempts: z.number(), state: z.enum(["pending", "running", "dead", "completed"]) })
  )
})

export function ReportReceipts() {
  const { account, report } = useReportContext()

  const id = report.id
  const enabled = import.meta.env.DEV && account.session?.role === "Owner"
  const [results, show] = useState<z.infer<typeof history>>()
  const [busy, wait] = useState(enabled)
  const [error, fail] = useState("")
  const headers = { ...organizationHeaders(account), "X-Outstand-Local": "simulate" }

  async function read(signal?: AbortSignal, job?: string) {
    if (job) {
      await readJson(await postJson("/api/local/jobs/" + encodeURIComponent(job) + "/replays", {}, headers, signal))
    }

    const response = await fetch("/api/local/reports/" + encodeURIComponent(id) + "/deliveries", {
      headers,
      signal,
      cache: "no-store"
    })

    return history.parse(await readJson(response))
  }

  function refresh(signal?: AbortSignal, job?: string) {
    return read(signal, job)
      .then((state) => {
        if (!signal?.aborted) {
          show(state)
        }
      })
      .catch(() => {
        if (!signal?.aborted) {
          fail("Couldn’t update the delivery status. Refresh to try again.")
        }
      })
      .finally(() => {
        if (!signal?.aborted) {
          wait(false)
        }
      })
  }

  function handleRefresh(job?: string) {
    wait(true)
    fail("")
    void refresh(undefined, job)
  }

  const load = useEffectEvent((signal: AbortSignal) => refresh(signal))
  useEffect(() => {
    if (!enabled) {
      return
    }

    const controller = new AbortController()
    void load(controller.signal)

    return () => controller.abort()
  }, [id, enabled])

  if (!enabled) {
    return null
  }

  const job = results?.jobs[0]
  const pendingText = job?.attempts ? "Retrying delivery" : "Waiting for delivery"

  return (
    <section className="grid gap-2 text-sm" aria-label="Email receipts" aria-live="polite">
      <header className="flex items-center justify-between">
        <strong>Test inbox receipts</strong>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Refresh delivery status"
          disabled={busy}
          onClick={() => handleRefresh()}
        >
          <RefreshCw className={busy ? "motion-safe:animate-spin" : ""} />
        </Button>
      </header>
      {error && <p role="alert">{error}</p>}
      {results?.deliveries.map((d) => (
        <div key={d.recipient} className="grid gap-1 wrap-anywhere">
          <span>{d.recipient}</span>
          <small>
            Delivered {new Date(d.created).toLocaleString()}
            {d.pdf ? " with PDF" : ""}
          </small>
        </div>
      ))}
      {results &&
        !results.deliveries.length &&
        (job?.state === "dead" ? (
          <div className="flex items-center justify-between gap-2">
            <span>Delivery failed after {job.attempts} attempts.</span>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => handleRefresh(job.id)}>
              Retry delivery
            </Button>
          </div>
        ) : (
          <span>{job?.state === "pending" || job?.state === "running" ? pendingText : "No receipts yet."}</span>
        ))}
    </section>
  )
}
