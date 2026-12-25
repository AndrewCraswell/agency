import { MessageCircle, Check, Clock, Pencil, TriangleAlert, Pause } from "lucide-react"

const markers = new Map([
  ["Draft", { icon: Pencil, tone: "bg-slate-500", ink: "text-slate-500" }],
  ["On hold", { icon: Pause, tone: "bg-red-600", ink: "text-red-600" }],
  ["Changes requested", { icon: TriangleAlert, tone: "bg-red-600", ink: "text-red-600" }],
  ["Scheduled", { icon: Clock, tone: "bg-indigo-600", ink: "text-indigo-600" }],
  ["In review", { icon: MessageCircle, tone: "bg-amber-700", ink: "text-amber-700" }]
])

export function PostMarker({ status, subtle = false, label }: { subtle?: boolean; status: string; label?: string }) {
  const {
    icon: Icon,
    tone,
    ink
  } = markers.get(status) ?? { icon: Check, tone: "bg-emerald-700", ink: "text-emerald-700" }

  if (subtle) {
    return (
      <span aria-label={status} className={label ? "inline-flex items-center gap-2 " + ink : ink}>
        <Icon size={14} />
        {label}
      </span>
    )
  }

  return (
    <span aria-hidden="true" className={"grid place-items-center size-4 rounded-full text-white " + tone}>
      <Icon size={12} />
    </span>
  )
}
