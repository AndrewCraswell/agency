import { CircleCheck, Clock, Mail } from "lucide-react"
import { ChannelMark } from "../compose/ChannelMark"

type RequestProgressProps = {
  title: string
  recipient?: string
  rows: { platform: string; connected: boolean; account?: string }[]
  pending?: string
}

export function RequestProgress({ title, recipient, rows, pending = "Waiting for the client" }: RequestProgressProps) {
  return (
    <>
      <div className="flex items-center gap-4 py-5 mt-2 border-b mb-4">
        <span className="grid size-10 place-items-center rounded-lg bg-secondary text-primary">
          <Mail className="size-5" />
        </span>
        <div className="min-w-0 wrap-anywhere">
          <h2 className="text-sm">{title}</h2>
          <p className="text-muted-foreground">{recipient || "No recipient selected"}</p>
        </div>
      </div>
      <div className="grid gap-1">
        {rows.map(({ platform: c, connected, account }) => {
          const connectedLabel = account ? "Connected to " + account : "Connected"

          return (
            <div className="flex gap-4 items-center min-h-[68px]" key={c}>
              <ChannelMark channel={c} decorative />
              <div className="grow">
                <b>{c}</b>
                <p className="text-muted-foreground">{connected ? connectedLabel : pending}</p>
              </div>
              <span className="size-5 text-muted-foreground [&>svg]:size-4" aria-hidden>
                {connected ? <CircleCheck className="text-primary" /> : <Clock />}
              </span>
            </div>
          )
        })}
      </div>
    </>
  )
}
