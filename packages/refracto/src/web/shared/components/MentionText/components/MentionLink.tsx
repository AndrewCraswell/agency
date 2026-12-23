import {
  Link,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  type OnOpenChangeData,
  type OpenPopoverEvents
} from "@fluentui/react-components"
import { useRef, useState } from "react"
import type { Mention, RunDetails } from "../../../../../review/model.ts"
import { GroupCard } from "./GroupCard.tsx"
import { useMentionLinkStyles } from "./MentionLink.styles.ts"
import { PersonCard } from "./PersonCard.tsx"

export interface MentionLinkProps {
  mention: Mention
  run: RunDetails
  className: string
  children: string
}

/** A name that opens the card of that person or group. */
export function MentionLink({ mention, run, className, children }: MentionLinkProps) {
  const classes = useMentionLinkStyles()
  const name = useRef<HTMLButtonElement>(null)
  const [isOpen, setIsOpen] = useState(false)

  function handleOpenChange({ type, target }: OpenPopoverEvents, { open }: OnOpenChangeData) {
    // Pointing at a name or touching it opens the card before the click arrives, which would close it again.
    const isClickOnName = type === "click" && target instanceof Node && name.current?.contains(target)
    setIsOpen(open || isClickOnName === true)
  }

  return (
    <Popover
      openOnHover
      withArrow
      open={isOpen}
      positioning={{ position: "above", align: "start", fallbackPositions: ["below", "after", "before"] }}
      onOpenChange={handleOpenChange}
    >
      <PopoverTrigger disableButtonEnhancement>
        <Link ref={name} as="button" inline data-mention className={className}>
          {children}
        </Link>
      </PopoverTrigger>
      <PopoverSurface aria-label={mention.name} className={classes.card}>
        {mention.memberCount === null ? <PersonCard id={mention.id} run={run} /> : <GroupCard group={mention} />}
      </PopoverSurface>
    </Popover>
  )
}
