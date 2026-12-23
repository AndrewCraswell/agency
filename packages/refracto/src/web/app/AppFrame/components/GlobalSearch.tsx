import { Caption1, Combobox, Option, OptionGroup } from "@fluentui/react-components"
import { Search20Regular } from "@fluentui/react-icons"
import { useWindowEvent } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { useDeferredValue, useRef, useState, type KeyboardEvent } from "react"
import type { SearchResults } from "../../../../review/model.ts"
import { useSearchQuery } from "../../../shared/api/reviewApi.ts"
import { useGlobalSearchStyles } from "./GlobalSearch.styles.ts"

/** Finds runs, stories to review, and components from anywhere. */
export function GlobalSearch() {
  const classes = useGlobalSearchStyles()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState("")
  const [isOpen, setIsOpen] = useState(false)
  const { data } = useSearchQuery(useDeferredValue(text.trim()), { skip: !isOpen && !text.trim() })
  const { runs = [], changes = [], components = [] } = data ?? {}

  function open(href: string) {
    void navigate({ href })
    setText("")
    input.current?.blur()
  }

  function handleKeyDown({ key, currentTarget }: KeyboardEvent<HTMLInputElement>) {
    const first = runs[0] ? `/runs/${runs[0].id}` : findFirst(changes, components)

    // Results arrive after the last key, so Enter can come before the list has picked one.
    if (key === "Enter" && text.trim() && first && !currentTarget.getAttribute("aria-activedescendant")) {
      open(first)
    }
  }

  useWindowEvent("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault()
      input.current?.focus()
    }
  })

  return (
    <div data-custom="search" className={classes.search}>
      <span className={classes.icon}>
        <Search20Regular />
      </span>
      <Combobox
        ref={input}
        freeform
        aria-label="Search"
        placeholder="Search runs, components and stories"
        value={text}
        selectedOptions={[]}
        className={classes.box}
        input={{ className: classes.input }}
        expandIcon={{
          "aria-label": "Open search, Ctrl K",
          className: classes.shortcut,
          children: <Caption1 className={classes.shortcutText}>Ctrl K</Caption1>
        }}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        onOpenChange={(_, { open: next }) => setIsOpen(next)}
        onOptionSelect={(_, { optionValue }) => {
          if (optionValue) {
            open(optionValue)
          }
        }}
      >
        {runs.length > 0 && (
          <OptionGroup label="Runs">
            {runs.map(({ id, title }) => (
              <Option key={id} value={`/runs/${id}`} text={title}>
                {title}
              </Option>
            ))}
          </OptionGroup>
        )}
        {changes.length > 0 && (
          <OptionGroup label="Stories to review">
            {changes.map(({ runId, changeId, name }) => (
              <Option key={`${runId}/${changeId}`} value={`/runs/${runId}/${changeId}`} text={name}>
                {name}
              </Option>
            ))}
          </OptionGroup>
        )}
        {components.length > 0 && (
          <OptionGroup label="Components">
            {components.map(({ id, name }) => (
              <Option key={id} value={`/library/${id}`} text={name}>
                {name}
              </Option>
            ))}
          </OptionGroup>
        )}
        {data && runs.length + changes.length + components.length === 0 && (
          <Option value="" disabled text="none">
            Nothing matches
          </Option>
        )}
      </Combobox>
    </div>
  )
}

function findFirst(changes: SearchResults["changes"], components: SearchResults["components"]): string | undefined {
  const [change] = changes
  const [component] = components

  return change ? `/runs/${change.runId}/${change.changeId}` : component && `/library/${component.id}`
}
