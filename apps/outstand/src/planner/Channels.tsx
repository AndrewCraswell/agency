import { ChannelMark } from "../compose/ChannelMark"

export function Channels({ names, limit = names.length }: { names: string[]; limit?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={names.join(", ")}>
      {names.slice(0, limit).map((channel) => (
        <ChannelMark key={channel} channel={channel} />
      ))}
      {names.length > limit && <small>+{names.length - limit}</small>}
    </span>
  )
}
