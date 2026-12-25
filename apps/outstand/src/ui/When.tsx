import { CalendarDays } from "lucide-react"
import { type Post } from "../domain/model"

export function When({ post }: { post: Post }) {
  if (!post.date) {
    return <small>Unscheduled</small>
  }

  return (
    <span className="inline-flex items-center gap-2">
      <CalendarDays size={15} />
      {new Date(post.date).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      })}
    </span>
  )
}
