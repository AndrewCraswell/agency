import { useEffect, useRef } from "react"

/**
 * Keeps the place of people who use the keyboard. When something opens or closes, the button that did it can disappear or
 * end up below something else. The element with this ref then takes the focus.
 *
 * @param place What shows now. Nothing happens while it is null.
 * @param start What someone who just opened the page already expects.
 */
export function useLostFocus<T extends HTMLElement>(place: string | null, start: string | null) {
  const element = useRef<T>(null)
  const last = useRef(start)

  useEffect(() => {
    const isNew = place !== null && place !== last.current
    const focused = document.activeElement
    last.current = place

    if (isNew && (!focused || focused === document.body || focused.closest("[inert]"))) {
      element.current?.focus({ preventScroll: true })
    }
  }, [place])

  return element
}
