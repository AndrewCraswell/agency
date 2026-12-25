import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@buildkitgg/shadcn/popover"
import { Mail, RefreshCw, Download } from "lucide-react"
import { useState } from "react"
import { z } from "zod"
import { organizationHeaders, readJson } from "../adapters/httpClient"
import type { Account } from "../application/organizationSession"

const mail = z.object({
  messages: z.array(
    z.object({
      id: z.string(),
      subject: z.string(),
      recipient: z.string(),
      topic: z.string(),
      content: z.string(),
      created: z.number(),
      attachment: z.string().startsWith("JVBERi0").nullish()
    })
  )
})

export function TestMailbox({ account }: { account: Account }) {
  const [items, show] = useState<z.infer<typeof mail>["messages"]>([])
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)

  async function refresh() {
    wait(true)
    fail(false)

    try {
      const request = await fetch("/api/local/mail", {
        headers: { ...organizationHeaders(account), "X-Outstand-Local": "simulate" },
        cache: "no-store"
      })

      show(mail.parse(await readJson(request)).messages)
    } catch {
      show([])
      fail(true)
    } finally {
      wait(false)
    }
  }

  if (!import.meta.env.DEV || (!account.demo && account.session?.role !== "Owner")) {
    return null
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) {
          void refresh()
        } else {
          show([])
        }
      }}
    >
      <PopoverTrigger render={<Button type="button" variant="outline" size="sm" />}>
        <Mail />
        Test inbox
      </PopoverTrigger>
      <PopoverContent className="w-96 max-w-[calc(100vw-2rem)] gap-3">
        <div className="flex items-center justify-between">
          <PopoverTitle>Test inbox</PopoverTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            aria-label="Refresh test inbox"
            onClick={refresh}
          >
            <RefreshCw className={busy ? "motion-safe:animate-spin" : ""} />
          </Button>
        </div>
        <small>Local messages only. Nothing was sent externally.</small>
        <div className="max-h-[50vh] overflow-y-auto divide-y" aria-live="polite" aria-busy={busy}>
          {failed && <p>Couldn’t load messages. Refresh to try again.</p>}
          {!busy && !failed && !items.length && <p>No messages yet.</p>}
          {items.map((item) => (
            <article key={item.id} className="grid gap-1 py-3 wrap-anywhere">
              <strong>{item.subject}</strong>
              <small>{item.recipient}</small>
              <small>{new Date(item.created).toLocaleString()}</small>
              {item.topic === "verification" && (
                <strong className="text-xl tracking-widest tabular-nums">{item.content}</strong>
              )}
              {item.topic === "connection" && <small>Account invitation</small>}
              {item.topic !== "verification" && item.topic !== "connection" && (
                <p className="whitespace-pre-wrap text-sm">{item.content}</p>
              )}
              {item.attachment && (
                <a
                  className="inline-flex items-center gap-2 text-sm text-primary underline"
                  href={"data:application/pdf;base64," + item.attachment}
                  download="Report.pdf"
                >
                  <Download size={16} />
                  Download PDF
                </a>
              )}
            </article>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
