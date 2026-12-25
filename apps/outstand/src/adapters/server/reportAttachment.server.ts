import { Buffer } from "node:buffer"
import type { ClientCopy } from "../../domain/clientCopy"

declare const __REPORT_RENDER_TOKEN__: string

export async function renderAttachment(copy: ClientCopy) {
  if (!import.meta.env.DEV) {
    throw new Error("The test renderer requires the local sandbox.")
  }

  const response = await fetch("http://127.0.0.1:4137/dev/report.pdf", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json", "X-Outstand-Render": __REPORT_RENDER_TOKEN__ },
    body: JSON.stringify(copy),
    signal: AbortSignal.timeout(12000)
  })

  if (!response.ok || response.headers.get("content-type") !== "application/pdf") {
    throw new Error("Couldn’t render the PDF.")
  }

  return Buffer.from(await response.arrayBuffer()).toString("base64")
}
