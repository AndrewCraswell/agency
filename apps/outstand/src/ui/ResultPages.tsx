import { Button } from "@buildkitgg/shadcn/button"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useRef, useState, type ReactNode } from "react"

type ResultPagesProps<T> = {
  active?: T
  onPageChange?: (first: T) => void
  items: T[]
  label: string
  renderHeader?: (controls?: ReactNode) => ReactNode
  children: (page: T[]) => ReactNode
}

const pageSize = 24

export function ResultPages<T>({ items, label, renderHeader, children, active, onPageChange }: ResultPagesProps<T>) {
  const [requested, setRequested] = useState(0)
  const start = useRef<HTMLOutputElement>(null)

  if (items.length <= pageSize) {
    return (
      <>
        {renderHeader?.()}
        {children(items)}
      </>
    )
  }

  const last = Math.floor((items.length - 1) / pageSize)
  const position = active === undefined ? -1 : items.indexOf(active)
  const page = position < 0 ? Math.min(requested, last) : Math.floor(position / pageSize)
  const first = page * pageSize
  const end = Math.min(first + pageSize, items.length)

  function move(next: number) {
    setRequested(next)
    onPageChange?.(items[next * pageSize])
    start.current?.focus({ preventScroll: true })
    start.current?.scrollIntoView({ block: "nearest" })
  }

  const controls = (
    <nav aria-label={label} className="col-span-full flex items-center justify-end gap-1 text-muted-foreground text-xs">
      <output ref={start} tabIndex={-1} className="mr-2 rounded focus-visible:outline-ring">
        {first + 1}–{end} of {items.length}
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
      {children(items.slice(first, end))}
    </>
  )
}
