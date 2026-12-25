import { Button } from "@buildkitgg/shadcn/button"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useRef, useState, type ReactNode } from "react"
import type { Post } from "../domain/model"

type Props = {
  posts: Post[]
  label: string
  renderHeader?: (controls?: ReactNode) => ReactNode
  children: (page: Post[]) => ReactNode
}

const pageSize = 24

export function PostPages({ posts, label, renderHeader, children }: Props) {
  const [requested, setRequested] = useState(0)
  const start = useRef<HTMLOutputElement>(null)

  if (posts.length <= pageSize) {
    return (
      <>
        {renderHeader?.()}
        {children(posts)}
      </>
    )
  }

  const last = Math.floor((posts.length - 1) / pageSize)
  const page = Math.min(requested, last)
  const first = page * pageSize
  const end = Math.min(first + pageSize, posts.length)

  function move(next: number) {
    setRequested(next)
    start.current?.focus({ preventScroll: true })
    start.current?.scrollIntoView({ block: "nearest" })
  }

  const controls = (
    <nav aria-label={label} className="col-span-full flex items-center justify-end gap-1 text-muted-foreground text-xs">
      <output ref={start} tabIndex={-1} className="mr-2 rounded focus-visible:outline-ring">
        {first + 1}–{end} of {posts.length}
      </output>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Previous page"
        disabled={!page}
        onClick={() => move(page - 1)}
      >
        <ChevronLeft />
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Next page"
        disabled={page === last}
        onClick={() => move(page + 1)}
      >
        <ChevronRight />
      </Button>
    </nav>
  )

  return (
    <>
      {renderHeader ? renderHeader(controls) : controls}
      {children(posts.slice(first, end))}
    </>
  )
}
