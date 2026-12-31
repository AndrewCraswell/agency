import {
  Button,
  DrawerBody,
  DrawerHeader,
  DrawerHeaderTitle,
  OverlayDrawer,
  SearchBox
} from "@fluentui/react-components"
import { Dismiss24Regular, DocumentSearch32Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { RunDetails, Verdict } from "../../../../../../review/model.ts"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { formatNumber } from "../../../../../shared/format.ts"
import { groupByComponent } from "../../../changeGroups.ts"
import { useDecidedList } from "../../../useDecidedList.ts"
import type { Review } from "../../../useReview.ts"
import { DecidedComponent } from "./DecidedComponent.tsx"
import { useDecidedDrawerStyles } from "./DecidedDrawer.styles.ts"
import { DecidedPages } from "./DecidedPages.tsx"

export interface DecidedDrawerProps {
  run: RunDetails
  review: Review
}

/** While someone searches, this many components show their stories right away. */
const OPEN_WHILE_SEARCHING = 4

/** Every story with one decision, by component. Search finds one, and undo opens it again. */
export function DecidedDrawer({ run, review }: DecidedDrawerProps) {
  const classes = useDecidedDrawerStyles()
  const [verdict, setVerdict] = useDecidedList()
  // The words stay while the drawer closes.
  const [lastVerdict, setLastVerdict] = useState<Verdict>("approved")
  const [search, setSearch] = useState("")
  const shownVerdict = verdict ?? lastVerdict
  const text = search.trim().toLowerCase()
  const all = run.changes.filter((change) => review.verdictOf(change) === shownVerdict)
  const found = all.filter(({ title, subtitle }) => `${title} ${subtitle}`.toLowerCase().includes(text))
  const components = groupByComponent(found)

  if (verdict && verdict !== lastVerdict) {
    setLastVerdict(verdict)
  }

  const handleClose = () => void setVerdict(null)

  return (
    <OverlayDrawer
      open={verdict !== null}
      position="end"
      className={classes.drawer}
      onOpenChange={(_, { open }) => {
        if (!open) {
          handleClose()
        }
      }}
    >
      <DrawerHeader>
        <DrawerHeaderTitle
          id="decision-title"
          action={
            <Hint label="Close">
              <Button appearance="subtle" icon={<Dismiss24Regular />} onClick={handleClose} />
            </Hint>
          }
        >
          {formatNumber(run.overview ? review.counts[shownVerdict] : all.length)} {shownVerdict}
        </DrawerHeaderTitle>
        <SearchBox
          aria-label="Find a story"
          placeholder="Find a story"
          value={search}
          className={classes.search}
          onChange={(_, { value }) => setSearch(value)}
        />
      </DrawerHeader>
      <DrawerBody>
        {run.overview ? (
          <DecidedPages id={run.id} review={review} verdict={shownVerdict} text={text} onClear={() => setSearch("")} />
        ) : (
          <div className={classes.components}>
            {components.map((component, index) => (
              <DecidedComponent
                key={component.title}
                {...component}
                runId={run.id}
                review={review}
                startsOpen={index === 0 || (text !== "" && index < OPEN_WHILE_SEARCHING)}
              />
            ))}
            {components.length === 0 && (
              <Placeholder
                isSmall
                icon={<DocumentSearch32Regular />}
                title={text ? "Nothing matches" : "Nothing here anymore"}
                actions={text && <Button onClick={() => setSearch("")}>Clear search</Button>}
              />
            )}
          </div>
        )}
      </DrawerBody>
    </OverlayDrawer>
  )
}
