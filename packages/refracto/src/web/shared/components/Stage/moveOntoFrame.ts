import type { Box } from "../../../../review/model.ts"
import { findFrame, moveInto, moveOutOf } from "../../frame.ts"
import type { Evidence } from "../Rings/Rings.tsx"
import type { Spot, StagePlace, StageProps } from "./Stage.types.ts"

type OnPicture = Pick<StageProps, "comments" | "marks" | "onIgnoreArea" | "pictures" | "proof">

/**
 * The stage shows only the part of the pictures that a story fills. This moves everything that lies on the pictures to
 * its place on that part, and whatever people add back to its place on the whole picture.
 */
export function moveOntoFrame(props: OnPicture, frame: Box): OnPicture {
  const { pictures, marks, comments, proof, onIgnoreArea } = props
  const [, , wholeWidth, wholeHeight] = findFrame([pictures.after, pictures.before], true)
  const [left, top, width, height] = frame

  const move = (box: Box) => moveInto(frame, box)
  const moveSpot = ({ x, y }: Spot): Spot => ({
    x: (x * wholeWidth - left) / width,
    y: (y * wholeHeight - top) / height
  })
  const moveSpotBack = ({ x, y }: Spot): Spot => ({
    x: (x * width + left) / wholeWidth,
    y: (y * height + top) / wholeHeight
  })
  const movePlace = <T extends StagePlace>(place: T): T => ({
    ...place,
    ...moveSpot(place),
    area: place.area && resize(moveCorner(place.area, moveSpot), wholeWidth / width, wholeHeight / height)
  })
  const movePlaceBack = (place: StagePlace): StagePlace => ({
    ...place,
    ...moveSpotBack(place),
    area: place.area && resize(moveCorner(place.area, moveSpotBack), width / wholeWidth, height / wholeHeight)
  })
  const moveRings = (evidence: Evidence): Evidence => ({
    ...evidence,
    rings: evidence.rings.map((ring) => ({ ...ring, box: move(ring.box) }))
  })

  return {
    pictures: { ...pictures, areas: pictures.areas.map(move) },
    marks: marks?.map((mark) => ({ ...mark, boxes: mark.boxes.map(move) })),
    comments: comments && {
      ...comments,
      list: comments.list.map((conversation) => ({
        ...conversation,
        place: conversation.place && movePlace(conversation.place)
      })),
      parts: comments.parts.map((part) => ({ ...part, box: move(part.box) })),
      onMove: (place) => comments.onMove(place && movePlaceBack(place)),
      renderNew: (place, onClose) => comments.renderNew(movePlaceBack(place), onClose)
    },
    proof: proof && { ...proof, evidence: [moveRings(proof.evidence[0]), moveRings(proof.evidence[1])] },
    onIgnoreArea: onIgnoreArea && ((area) => onIgnoreArea(moveOutOf(frame, area)))
  }
}

function moveCorner([left, top, width, height]: Box, move: (spot: Spot) => Spot): Box {
  const { x, y } = move({ x: left, y: top })

  return [x, y, width, height]
}

/** Shares of a small picture are larger than the same distances as shares of a large one. */
function resize([left, top, width, height]: Box, wider: number, higher: number): Box {
  return [left, top, width * wider, height * higher]
}
