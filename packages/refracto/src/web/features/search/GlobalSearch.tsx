import { Button, Input, Popover, PopoverSurface, Tag } from "@fluentui/react-components"
import { Dismiss20Regular, Search20Regular } from "@fluentui/react-icons"
import { useWindowEvent } from "@mantine/hooks"
import { useId, useRef, useState } from "react"
import { Keys } from "../../shared/components/Keys/Keys.tsx"
import { identifyResult } from "../../shared/state/recentlyOpened.ts"
import { SearchPanel } from "./components/SearchPanel.tsx"
import { useGlobalSearchStyles } from "./GlobalSearch.styles.ts"
import { KIND_LOOKS } from "./kindLooks.tsx"
import { useGlobalSearch } from "./useGlobalSearch.ts"

export interface GlobalSearchProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Finds projects, teams, runs, components, and stories from anywhere. */
export function GlobalSearch({ isOpen, onOpenChange }: GlobalSearchProps) {
  const classes = useGlobalSearchStyles()
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [box, setBox] = useState<HTMLSpanElement | null>(null)
  const root = useRef<HTMLElement>(null)
  // Otherwise, the shortcuts of the next page would be letters in the box.
  const search = useGlobalSearch({ isOpen, onOpenChange, onLeave: () => input.current?.blur() })
  const { text, kind, active } = search
  const hasList = isOpen && !search.isLoading

  useWindowEvent("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault()
      input.current?.focus()
      onOpenChange(true)
    } else if (event.key === "Escape" && isOpen) {
      onOpenChange(false)
    }
  })

  function closeFromOutside({ target }: Event) {
    if (isOpen && target instanceof Node && !root.current?.contains(target)) {
      onOpenChange(false)
    }
  }

  useWindowEvent("focusin", closeFromOutside)
  useWindowEvent("pointerdown", closeFromOutside)

  function handleClear() {
    // With nothing left to clear, the button closes the search.
    if (text === "" && !kind) {
      input.current?.blur()
      onOpenChange(false)
    } else {
      search.clear()
      input.current?.focus()
    }
  }

  return (
    <search ref={root} className={classes.search}>
      <Input
        ref={input}
        root={{ ref: setBox }}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- It is an `input`, and the role connects it to the list.
        role="combobox"
        aria-label="Search"
        aria-autocomplete="list"
        aria-expanded={hasList}
        aria-controls={hasList ? listId : undefined}
        aria-activedescendant={hasList && active ? `${listId}-${identifyResult(active)}` : undefined}
        placeholder={kind ? undefined : "Search Refracto"}
        autoComplete="off"
        value={text}
        className={classes.box}
        contentBefore={
          <span className={classes.before}>
            <Search20Regular />
            {kind && (
              <Tag
                as="button"
                size="small"
                appearance="brand"
                dismissible
                dismissIcon={{ "aria-label": "remove" }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  search.chooseKind(null)
                  input.current?.focus()
                }}
              >
                {KIND_LOOKS[kind].label}
              </Tag>
            )}
          </span>
        }
        contentAfter={
          isOpen ? (
            <Button
              size="small"
              appearance="transparent"
              icon={<Dismiss20Regular />}
              aria-label={text || kind ? "Clear" : "Close"}
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
            />
          ) : (
            <span className={classes.shortcut}>
              <Keys keys={["Ctrl", "K"]} />
            </span>
          )
        }
        onClick={() => onOpenChange(true)}
        onChange={(_, { value }) => search.changeText(value)}
        onKeyDown={search.handleKeyDown}
      />
      <Popover
        inline
        unstable_disableAutoFocus
        open={isOpen}
        positioning={{
          target: box,
          position: "below",
          align: "start",
          offset: 4,
          pinned: true,
          matchTargetSize: "width"
        }}
      >
        {/* The caret stays in the box, whatever someone clicks. */}
        <PopoverSurface aria-label="Search" className={classes.panel} onMouseDown={(event) => event.preventDefault()}>
          <SearchPanel listId={listId} search={search} />
        </PopoverSurface>
      </Popover>
    </search>
  )
}
