import { Button } from "@buildkitgg/shadcn/button"
import { Download, LoaderCircle } from "lucide-react"
import { useState } from "react"
import type { ClientCopy } from "../domain/clientCopy"

type DownloadReportProps = { copy: ClientCopy }

export function useReportDownload(source: () => ClientCopy) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  async function onDownload() {
    setPending(true)
    setError(false)

    try {
      const { reportPdf } = await import("./reportPdf")
      const copy = source()
      const blob = await reportPdf(copy)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = (copy.workspaceName + " " + copy.period + ".pdf").replaceAll(/[^\p{L}\d ._-]/gu, "")
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return { pending, error, onDownload }
}

export function DownloadReport({ copy }: DownloadReportProps) {
  const { pending, error, onDownload } = useReportDownload(() => copy)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button disabled={pending} onClick={onDownload}>
        {pending ? <LoaderCircle className="motion-safe:animate-spin" /> : <Download />}Download PDF
      </Button>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          Couldn’t create the PDF. Try printing instead.
        </p>
      )}
    </div>
  )
}
