import { AtSign, Cloud, Ghost, Globe, Hash, MessageSquare, MessagesSquare, Phone, Send } from "lucide-react"
import { logos } from "./channelLogos"

const symbols = new Map(
  Object.entries({
    Threads: <AtSign size={16} className="text-foreground" />,
    Bluesky: <Cloud size={16} className="text-blue-700 dark:text-blue-300" />,
    Reddit: <MessageSquare size={16} />,
    Snapchat: <Ghost size={16} />,
    Telegram: <Send size={16} />,
    WhatsApp: <Phone size={16} />,
    Discord: <MessagesSquare size={16} />,
    Slack: <Hash size={16} />
  })
)

export function ChannelMark({ channel, decorative = false }: { channel: string; decorative?: boolean }) {
  const logo = logos.get(channel)

  return (
    <span
      aria-hidden={decorative}
      title={decorative ? undefined : channel}
      className="relative inline-flex size-5 shrink-0 items-center justify-center"
    >
      {!decorative && <span className="sr-only">{channel}</span>}
      {logo ? (
        <img src={"/channels/" + logo + ".svg"} alt="" className="dark:invert dark:hue-rotate-180" />
      ) : (
        <span aria-hidden="true" className="text-muted-foreground">
          {symbols.get(channel) ?? <Globe size={16} />}
        </span>
      )}
    </span>
  )
}
