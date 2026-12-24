import { useWindowEvent } from "@mantine/hooks"

const BUSY = "input:not([type=checkbox]), textarea, [contenteditable], [role=dialog], [role=menu], [role=listbox]"

/** Listens for single-key shortcuts, except while someone types or has a dialog or menu open. */
export function useKeys(onKey: (key: string, event: KeyboardEvent) => void) {
  useWindowEvent("keydown", (event) => {
    const isBusy = event.target instanceof Element && event.target.closest(BUSY)

    if (!isBusy && !event.ctrlKey && !event.metaKey && !event.altKey) {
      onKey(event.key.toLowerCase(), event)
    }
  })
}
