import { Button } from "@buildkitgg/shadcn/button"
import { Mail } from "lucide-react"
import { useState } from "react"
import { z } from "zod"
import { organizationHeaders, postJson, readJson } from "../adapters/httpClient"
import { useReportContext } from "./useReportContext"

type TestReportProps = { recipient: string; pdf: boolean; disabled: boolean; onCreated: () => void }

export function TestReport({ recipient, pdf, disabled, onCreated }: TestReportProps) {
  const {
    account,
    report,
    queries: { reportMetrics },
    version,
    status
  } = useReportContext()

  const available = report.snapshot || reportMetrics.length > 0
  const [busy, wait] = useState(false)
  const [message, announce] = useState("")
  const [error, fail] = useState("")

  if (!import.meta.env.DEV || (!account.demo && account.session?.role !== "Owner")) {
    return null
  }

  async function preview() {
    wait(true)
    announce("")
    fail("")

    try {
      const response = await postJson(
        "/api/report-test",
        { recipient, pdf, revision: version, report: report.id, id: crypto.randomUUID() },
        organizationHeaders(account)
      )

      const { copies } = z.object({ copies: z.number() }).parse(await readJson(response))
      onCreated()
      announce(copies === 1 ? "One copy is in the test inbox." : copies + " copies are in the test inbox.")
    } catch {
      fail("Couldn’t create a test copy. Check the saved results and try again.")
    } finally {
      wait(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={preview}
        disabled={disabled || !available || busy || status !== "Saved"}
      >
        <Mail />
        {busy ? "Preparing…" : "Create test copy"}
      </Button>
      <small className="text-muted-foreground">
        {!available ? "Save results before creating a test copy." : "Test inbox only."}
      </small>
      {message && <output className="text-sm text-primary">{message}</output>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
