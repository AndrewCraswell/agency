export function workspaceShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey) {
    return
  }

  const target = event.target

  if (
    target instanceof Element &&
    target.closest('[role="menu"],[role="dialog"],[role="alertdialog"],[role="listbox"]')
  ) {
    return
  }

  if (event.metaKey || event.ctrlKey) {
    return event.key.toLowerCase() === "k" ? "search" : undefined
  }

  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input,textarea,select,[role="textbox"],[role="combobox"]'))
  ) {
    return
  }

  if (event.key === "/") {
    return "search"
  }

  return event.key === "c" ? "format" : undefined
}
