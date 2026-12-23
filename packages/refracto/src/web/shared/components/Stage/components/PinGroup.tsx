import {
  Body1,
  Body1Strong,
  Button,
  List,
  ListItem,
  mergeClasses,
  Popover,
  PopoverSurface,
  PopoverTrigger
} from "@fluentui/react-components"
import { useState } from "react"
import type { Conversation } from "../../../../../review/model.ts"
import { useAge } from "../../../hooks/useAge.ts"
import { MarkedAvatar } from "../../MarkedAvatar/MarkedAvatar.tsx"
import { Pin } from "../../Pin/Pin.tsx"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { PIN_SIZE } from "./CommentPins.utils.ts"
import { usePinButtonStyles } from "./PinButton.styles.ts"
import type { PinPosition } from "./PinButton.tsx"
import { usePinGroupStyles } from "./PinGroup.styles.ts"

export interface PinGroupProps {
  conversations: readonly Conversation[]
  position: PinPosition
  onOpen: (id: string) => void
}

/** Several conversations in one place. It opens into a short list of them. */
export function PinGroup({ conversations, position, onOpen }: PinGroupProps) {
  const classes = usePinGroupStyles()
  const pinClasses = usePinButtonStyles()
  const ageOf = useAge()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Popover
      trapFocus
      withArrow
      open={isOpen}
      positioning={{ position: "after", align: "center", fallbackPositions: ["before", "above", "below"] }}
      onOpenChange={(_, { open }) => setIsOpen(open)}
    >
      <PopoverTrigger disableButtonEnhancement>
        <Button
          appearance="transparent"
          aria-label={`${conversations.length} conversations here`}
          className={mergeClasses(pinClasses.button, position.isTurned && pinClasses.turned)}
          style={{ left: position.left, top: position.top - PIN_SIZE }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <Pin conversations={conversations} />
        </Button>
      </PopoverTrigger>
      <PopoverSurface aria-label="Conversations here" className={classes.surface}>
        <List navigationMode="items" aria-label="Conversations here" className={classes.list}>
          {conversations.map(({ id, messages: [first], isBlocking, resolved }) => (
            <ListItem
              key={id}
              className={classes.item}
              onAction={() => {
                setIsOpen(false)
                onOpen(id)
              }}
            >
              <MarkedAvatar name={first?.author.name ?? ""} mark={isBlocking && !resolved ? "blocking" : undefined} />
              <span className={classes.words}>
                <span className={classes.heading}>
                  <Body1Strong truncate wrap={false}>
                    {first?.author.name}
                  </Body1Strong>
                  <Quiet isSmall className={classes.age}>
                    {first && ageOf(first.createdAt)}
                  </Quiet>
                </span>
                <Body1 truncate wrap={false}>
                  {first?.text}
                </Body1>
              </span>
            </ListItem>
          ))}
        </List>
      </PopoverSurface>
    </Popover>
  )
}
