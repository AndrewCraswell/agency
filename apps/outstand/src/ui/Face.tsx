import { Avatar, AvatarFallback, AvatarImage } from "@buildkitgg/shadcn/avatar"
import { Coffee, Croissant, BookOpen, Leaf, Wine, Sun } from "lucide-react"
import { useOrganization } from "../context"
import type { Workspace } from "../domain/model"

const marks = {
  coffee: [Coffee, "bg-[#653e30] text-white"],
  bakery: [Croissant, "bg-[#c05628] text-white"],
  books: [BookOpen, "bg-[#245a8d] text-white"],
  tea: [Leaf, "bg-[#537547] text-white"],
  wine: [Wine, "bg-[#793b58] text-white"],
  market: [Sun, "bg-[#e4ad35] text-black"]
} as const

export function Face({ name, compact = false, large = false }: { compact?: boolean; name: string; large?: boolean }) {
  const { data } = useOrganization()
  const mark = data.workspaces.find((c) => c.name === name)?.mark

  return <WorkspaceMark mark={mark} name={name} compact={compact} large={large} />
}

export function WorkspaceMark({
  name,
  mark,
  compact = false,
  large = false
}: {
  name: string
  mark?: Workspace["mark"]
  compact?: boolean
  large?: boolean
}) {
  if (mark) {
    const [Icon, colors] = marks[mark]

    const size = compact ? "size-4 " : "size-6 "

    return (
      <span
        className={"inline-grid shrink-0 place-items-center rounded-lg " + (large ? "size-[30px] " : size) + colors}
        aria-hidden="true"
      >
        <Icon size={compact ? 11 : 15} />
      </span>
    )
  }

  return <Initials name={name} large={large} />
}

export function ProfileAvatar({ name, photo }: { name: string; photo?: string }) {
  const { data, account } = useOrganization()
  const id = photo ?? data.preferences.sampleProfilePhoto
  const src = account.demo && id ? data.media.find((m) => m.id === id)?.src : undefined

  return <Initials name={name} large src={src} />
}

export function Initials({ name, large = false, src }: { name: string; large?: boolean; src?: string }) {
  return (
    <Avatar size={large ? "default" : "sm"}>
      {src && <AvatarImage src={src} alt="" className="object-cover" />}
      <AvatarFallback>
        {name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .slice(0, 2)}
      </AvatarFallback>
    </Avatar>
  )
}
