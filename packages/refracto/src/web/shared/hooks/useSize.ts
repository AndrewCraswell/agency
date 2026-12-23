import { useLayoutEffect, useState } from "react"

/** Measures an element, however late it appears or whether React swaps it for another one. */
export function useSize<Element extends HTMLElement>() {
  const [element, ref] = useState<Element | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useLayoutEffect(() => {
    if (!element) {
      return
    }

    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)

    return () => observer.disconnect()
  }, [element])

  return [ref, size] as const
}
