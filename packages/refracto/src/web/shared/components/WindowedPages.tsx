import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import {
  Virtualizer,
  elementScroll,
  observeElementOffset,
  observeElementRect,
  type VirtualItem
} from "@tanstack/react-virtual"
import { useLayoutEffect, useEffectEvent, useRef, useState, type ReactNode } from "react"

type WindowedPagesProps = {
  count: number
  starts?: readonly number[] | undefined
  pageSize: number
  estimate: (size: number, width: number) => number
  render: (from: number, count: number, height: number) => ReactNode
  current?: number | undefined
}

/** Measure whole pages so that a grid can choose its own columns and rows can wrap at any zoom. */
export function WindowedPages({ count, pageSize, estimate, render, current, starts }: WindowedPagesProps) {
  const root = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState({ top: 0, width: 0 })
  const pages = starts?.length ?? Math.ceil(count / pageSize)
  const offset = (index: number) => (starts ? (starts[index] ?? count) : Math.min(count, index * pageSize))
  const size = (index: number) => offset(index + 1) - offset(index)

  // Keep the mutable virtualizer in the layout effect. React renders an immutable snapshot of each range.
  const list = useRef<Virtualizer<HTMLElement, HTMLDivElement> | null>(null)
  const [range, setRange] = useState<{ height: number; items: readonly VirtualItem[] }>({ height: 0, items: [] })
  const estimatePage = useEffectEvent((index: number) => estimate(size(index), space.width))
  useLayoutEffect(() => {
    const parent = scrollParent(root.current)

    const virtual = new Virtualizer<HTMLElement, HTMLDivElement>({
      count: pages,
      getScrollElement: () => parent,
      estimateSize: (index) => estimatePage(index),
      observeElementOffset,
      observeElementRect,
      scrollToFn: elementScroll,
      scrollMargin: space.top,
      overscan: 1,
      onChange: repaint
    })

    function repaint() {
      const items = virtual.getVirtualItems()
      const height = virtual.getTotalSize()
      setRange((old) => (old.items === items && old.height === height ? old : { items, height }))
    }

    list.current = virtual
    const cleanup = virtual._didMount()
    virtual._willUpdate()
    root.current?.querySelectorAll<HTMLDivElement>("[data-index]").forEach(virtual.measureElement)
    repaint()

    return () => {
      list.current = null
      cleanup()
    }
  }, [pages, space.top, space.width, count])

  function measurePage(node: HTMLDivElement | null) {
    list.current?.measureElement(node)
  }

  useLayoutEffect(() => {
    const node = root.current
    const parent = scrollParent(node)

    if (!node || !parent) {
      return
    }

    function measure() {
      if (!node || !parent) {
        return
      }

      const top = node.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop
      const width = node.clientWidth
      setSpace((old) => (old.top === top && old.width === width ? old : { top, width }))
    }

    measure()
    const observer = new ResizeObserver(measure)

    for (let element: HTMLElement | null = node; element && element !== parent; element = element.parentElement) {
      observer.observe(element)
    }

    observer.observe(parent)

    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (current === undefined || current < 0 || !space.width) {
      return
    }

    const page = starts ? starts.findLastIndex((start) => start <= current) : Math.floor(current / pageSize)

    if (list.current && !list.current.getVirtualItems().some((item) => item.index === page)) {
      list.current.scrollToIndex(page, { align: "start" })
    }
  }, [current, pageSize, space.width, starts])

  return (
    <div ref={root} style={{ position: "relative", height: range.height, flexShrink: 0 }}>
      {range.items
        .filter((item) => item.index < pages)
        .map(({ index, start }) => (
          <div
            key={index}
            ref={measurePage}
            data-index={index}
            style={{ position: "absolute", top: 0, width: "100%", transform: `translateY(${start - space.top}px)` }}
          >
            {render(offset(index), size(index), estimate(size(index), space.width))}
          </div>
        ))}
    </div>
  )
}

function scrollParent(node: HTMLElement | null) {
  let parent = node?.parentElement

  while (parent && !["auto", "scroll"].includes(getComputedStyle(parent).overflowY)) {
    parent = parent.parentElement
  }

  return parent ?? document.documentElement
}

export function PagePlaceholder({ height }: { height: number }) {
  return (
    <Skeleton aria-label="Loading more results" style={{ height, overflow: "hidden" }}>
      {Array.from({ length: Math.ceil(height / 56) }, (_, index) => (
        <div key={index} style={{ display: "flex", alignItems: "center", gap: 12, height: 56, paddingInline: 10 }}>
          <SkeletonItem style={{ height: 40, width: 52 }} />
          <SkeletonItem style={{ height: 14, width: 80 + (index % 3) * 22 }} />
        </div>
      ))}
    </Skeleton>
  )
}
