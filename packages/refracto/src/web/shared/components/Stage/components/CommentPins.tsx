import { Popover, PopoverSurface, PopoverTrigger, type PositioningShorthand } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import { useState } from "react"
import { COVERING_QUERY } from "../../../media.ts"
import { Pin } from "../../Pin/Pin.tsx"
import type { StageComments, StagePlace } from "../Stage.types.ts"
import type { Size } from "../Stage.utils.ts"
import { useCommentPinsStyles } from "./CommentPins.styles.ts"
import { findPart, groupPins, PIN_SIZE, toPixels } from "./CommentPins.utils.ts"
import { PartBox } from "./PartBox.tsx"
import { PinButton } from "./PinButton.tsx"
import { PinGroup } from "./PinGroup.tsx"
import { PlacingSurface } from "./PlacingSurface.tsx"

export interface CommentPinsProps {
  comments: StageComments
  sheet: Size
  scale: number
  /** Where the sheet's right edge is in its pane, which can be outside. */
  sheetEnd: number
  paneWidth: number
  /** Whether the next click places a comment. */
  isPlacing: boolean
  /** Where someone is writing a new comment. */
  draftPlace: StagePlace | null
  onPlace: (place: StagePlace) => void
  onDraftEnd: () => void
}

/** From this close to the right edge on, a pin turns around, so that the pane doesn't cut it off. */
const TURNING_SPACE = 72

/** Conversations, each on the part of the picture that it is about. */
export function CommentPins(props: CommentPinsProps) {
  const { comments, sheet, scale, sheetEnd, paneWidth, isPlacing, draftPlace, onPlace, onDraftEnd } = props
  const { list, parts, writer, openId, isBeside, onOpen, renderConversation, renderNew } = comments
  const classes = useCommentPinsStyles()
  const isNarrow = useMediaQuery(COVERING_QUERY, false, { getInitialValueInEffect: false })
  const [body, setBody] = useState<HTMLElement | null>(null)
  const shown = { width: sheet.width * scale, height: sheet.height * scale }
  const open = list.find(({ id }) => id === openId)
  // Conversations open beside the picture or over the details, never over the page's header.
  const positioning: PositioningShorthand = {
    position: isNarrow ? "below" : "after",
    align: "center",
    offset: 6,
    fallbackPositions: isNarrow ? ["above"] : ["before", "above", "below"],
    flipBoundary: body,
    overflowBoundary: body
  }
  const placePin = ({ x, y }: StagePlace) => {
    const left = x * shown.width

    return { left, top: y * shown.height, isTurned: sheetEnd - shown.width + left > paneWidth - TURNING_SPACE }
  }
  const draftPart = draftPlace && !draftPlace.area ? findPart(parts, draftPlace, sheet) : null

  return (
    <>
      <span ref={(element) => setBody(element?.closest<HTMLElement>("[data-part=compare]") ?? null)} hidden />
      {isPlacing && <PlacingSurface parts={parts} writer={writer} sheet={sheet} scale={scale} onPlace={onPlace} />}
      {open?.place?.area && <PartBox isDashed box={toPixels(open.place.area, sheet)} scale={scale} />}
      {groupPins(list, shown, openId).map(([first, ...others]) => {
        const { conversation, place } = first
        const position = placePin(place)
        const isOpen = conversation.id === openId

        if (others.length > 0) {
          const group = [first, ...others].map((pinned) => pinned.conversation)

          return (
            <PinGroup
              key={group.map(({ id }) => id).join()}
              conversations={group}
              position={position}
              onOpen={onOpen}
            />
          )
        }

        return isBeside ? (
          <PinButton
            key={conversation.id}
            conversation={conversation}
            position={position}
            isOpen={isOpen}
            isCurrent={isOpen}
            onClick={() => onOpen(conversation.id)}
          />
        ) : (
          <Popover
            key={conversation.id}
            trapFocus
            open={isOpen}
            positioning={positioning}
            onOpenChange={(_, data) => onOpen(data.open ? conversation.id : null)}
          >
            <PopoverTrigger disableButtonEnhancement>
              <PinButton conversation={conversation} position={position} isOpen={isOpen} />
            </PopoverTrigger>
            <PopoverSurface aria-label={place.part ?? "Conversation"} className={classes.card}>
              {renderConversation(conversation.id, () => onOpen(null))}
            </PopoverSurface>
          </Popover>
        )
      })}
      {draftPlace && (
        <>
          {draftPlace.area && <PartBox isDashed box={toPixels(draftPlace.area, sheet)} scale={scale} />}
          {draftPart && <PartBox box={draftPart.box} scale={scale} />}
          <Popover open trapFocus positioning={positioning} onOpenChange={(_, data) => !data.open && onDraftEnd()}>
            <PopoverTrigger disableButtonEnhancement>
              <span
                className={classes.draft}
                style={{ left: draftPlace.x * shown.width, top: draftPlace.y * shown.height - PIN_SIZE }}
              >
                <Pin isOpen conversations={[]} writer={writer} />
              </span>
            </PopoverTrigger>
            <PopoverSurface aria-label="New comment" className={classes.card}>
              {renderNew(draftPlace, onDraftEnd)}
            </PopoverSurface>
          </Popover>
        </>
      )}
    </>
  )
}
