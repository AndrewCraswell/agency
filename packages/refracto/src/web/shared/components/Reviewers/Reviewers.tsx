import { Button, Popover, PopoverSurface, PopoverTrigger, Tooltip } from "@fluentui/react-components"
import { PersonAdd20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { RunDetails, RunSummary } from "../../../../review/model.ts"
import { useAge } from "../../hooks/useAge.ts"
import { useMe } from "../../hooks/useMe.ts"
import { AvatarStack } from "../AvatarStack/AvatarStack.tsx"
import { ReviewerList } from "./components/ReviewerList.tsx"
import { useReviewersStyles } from "./Reviewers.styles.ts"
import { describeReviewers, sortReviewers } from "./Reviewers.utils.ts"

export interface ReviewersProps {
  run: RunDetails | RunSummary
  most?: number
  /** In a list of runs, people who haven't answered yet show too. */
  showsEveryone?: boolean
}

/** The people who answered, with what they said. Everyone else is one click away. */
export function Reviewers({ run, most = 3, showsEveryone = false }: ReviewersProps) {
  const classes = useReviewersStyles()
  const ageOf = useAge()
  const { me } = useMe()
  const [isOpen, setIsOpen] = useState(false)
  const all = sortReviewers(run.reviewers, me?.id)
  const shown = showsEveryone ? all : all.filter(({ state }) => state !== "waiting")
  const isEmpty = all.length === 0
  const label = isEmpty ? "Choose reviewers" : describeReviewers(all, me?.id, ageOf)

  return (
    <Popover
      trapFocus
      open={isOpen}
      positioning="below-end"
      onOpenChange={({ target }, { open }) => {
        // An option or a menu item that is gone by now was still inside.
        if (open || !(target instanceof Node) || target.isConnected) {
          setIsOpen(open)
        }
      }}
    >
      <PopoverTrigger disableButtonEnhancement>
        <Tooltip content={isEmpty ? label : "Reviewers"} relationship="description">
          <Button
            appearance="subtle"
            aria-label={label}
            icon={isEmpty ? <PersonAdd20Regular /> : undefined}
            className={shown.length > 0 ? classes.stack : classes.text}
            onClick={(event) => event.stopPropagation()}
          >
            {shown.length > 0 ? (
              <AvatarStack
                size={32}
                most={most}
                people={shown.map(({ person, state }) => ({
                  ...person,
                  mark: state === "waiting" ? undefined : state
                }))}
              />
            ) : (
              <span aria-hidden>{isEmpty ? label : "Reviewers"}</span>
            )}
          </Button>
        </Tooltip>
      </PopoverTrigger>
      <PopoverSurface
        aria-label="Reviewers"
        className={classes.surface}
        // It can open from a card or a row that opens something itself.
        onClick={(event) => event.stopPropagation()}
      >
        <ReviewerList run={run} />
      </PopoverSurface>
    </Popover>
  )
}
