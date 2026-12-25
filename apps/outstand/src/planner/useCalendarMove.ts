import { type DragEvent, type KeyboardEvent, useState } from "react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { canReschedule } from "../domain/scheduling"

type Move = { post: Post; initial?: string }

export function useCalendarMove(hourly: boolean, first: number, last: number) {
  const { account } = useOrganization()
  const [moving, setMoving] = useState<Move>()
  const [source, setSource] = useState<Post>()
  const [target, setTarget] = useState("")

  function finish() {
    setSource(undefined)
    setTarget("")
  }

  function dragProps(post: Post) {
    if (!canReschedule(post, account.session)) {
      return {}
    }

    return {
      draggable: true,
      "data-dragging": source?.id === post.id ? "" : undefined,
      title: "Drag to another day or press M to reschedule",
      "aria-keyshortcuts": "M",
      onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        if (event.key.toLowerCase() === "m" && !event.altKey && !event.metaKey && !event.ctrlKey) {
          event.preventDefault()
          setMoving({ post })
        }
      },
      onDragStart(event: DragEvent<HTMLButtonElement>) {
        event.dataTransfer.setData("application/x-outstand-post", post.id)
        event.dataTransfer.effectAllowed = "move"
        setSource(post)
      },
      onDragEnd: finish
    }
  }

  function slot(event: DragEvent<HTMLElement>, date: string, post: Post) {
    const grid = hourly && event.currentTarget.querySelector("[data-planner-hours]")

    if (!grid) {
      return date + "T" + (post.date.slice(11, 16) || "09:00")
    }

    const quarter = Math.floor(((event.clientY - grid.getBoundingClientRect().top) / 66) * 4)
    const minute = Math.min((last + 1) * 60 - 15, Math.max(first * 60, first * 60 + quarter * 15))

    return date + "T" + String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0")
  }

  function dropProps(date: string) {
    if (!source) {
      return {}
    }

    return {
      onDragOver(event: DragEvent<HTMLElement>) {
        event.preventDefault()
        event.dataTransfer.dropEffect = "move"
        setTarget(slot(event, date, source))
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setTarget((current) => (current.startsWith(date) ? "" : current))
        }
      },
      onDrop(event: DragEvent<HTMLElement>) {
        event.preventDefault()

        if (event.dataTransfer.getData("application/x-outstand-post") === source.id) {
          setMoving({ post: source, initial: slot(event, date, source) })
        }

        finish()
      }
    }
  }

  return { dragProps, dropProps, moving, close: () => setMoving(undefined), target }
}
