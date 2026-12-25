import { Badge } from "@buildkitgg/shadcn/badge"
import { Check, Clock, MessageCircle, Pause, FileText } from "lucide-react"
import { type Post } from "../domain/model"

export const statusColor = {
  Scheduled: "bg-indigo-50 text-indigo-700",
  "In review": "bg-amber-50 text-amber-800",
  "Changes requested": "bg-orange-50 text-orange-800",
  Draft: "bg-muted text-muted-foreground",
  Published: "bg-secondary text-secondary-foreground",
  Approved: "bg-secondary text-secondary-foreground",
  "On hold": "bg-red-50 text-red-800"
}

export function Status({ post }: { post: Post }) {
  const Icon = {
    Published: Check,
    "In review": MessageCircle,
    Scheduled: Clock,
    "Changes requested": MessageCircle,
    Approved: Check,
    "On hold": Pause,
    Draft: FileText
  }[post.status]

  return (
    <Badge className={statusColor[post.status]} variant={post.status === "On hold" ? "destructive" : "secondary"}>
      <Icon />
      {post.status}
    </Badge>
  )
}
