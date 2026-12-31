import { ChannelMark } from "../compose/ChannelMark"

const variants = {
  tile: "size-7 bg-muted group-has-checked:bg-background [&_img]:size-3.5 [&_svg]:size-3.5",
  list: "size-8 border bg-background",
  checklist: "size-8 sm:size-9 border bg-background"
}

export function PlatformIcon({ platform, variant = "list" }: { platform: string; variant?: keyof typeof variants }) {
  return (
    <span
      aria-hidden="true"
      className={
        "grid shrink-0 place-items-center rounded-lg text-foreground [&_img]:brightness-0 [&_svg]:text-foreground dark:[&_img]:invert " +
        variants[variant]
      }
    >
      <ChannelMark channel={platform} decorative />
    </span>
  )
}
