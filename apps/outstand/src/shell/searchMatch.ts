function focusMatch(row: HTMLElement | null) {
  if (!row) {
    return
  }

  const frame = requestAnimationFrame(() => {
    row.focus({ preventScroll: true })
    row.scrollIntoView({ block: "nearest" })
  })

  return () => cancelAnimationFrame(frame)
}

export function searchMatch(selected: boolean) {
  return selected ? { tabIndex: -1, ref: focusMatch, "data-state": "selected" } : {}
}
