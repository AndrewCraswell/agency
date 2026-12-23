import type { Box } from "../../../../review/model.ts"
import { findFrame, moveInto, moveOutOf } from "../../frame.ts"
import type { Evidence } from "../Rings/Rings.tsx"
import type { Spot, StageProps } from "./Stage.types.ts"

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
  const moveRings = (evidence: Evidence): Evidence => ({
    ...evidence,
    rings: evidence.rings.map((ring) => ({ ...ring, box: move(ring.box) }))
  })

  return {
    pictures: { ...pictures, areas: pictures.areas.map(move) },
    marks: marks?.map((mark) => ({ ...mark, boxes: mark.boxes.map(move) })),
    comments: comments && {
      ...comments,
      list: comments.list.map((comment) => ({ ...comment, ...moveSpot(comment) })),
      onAdd: (spot, text) => comments.onAdd(moveSpotBack(spot), text)
    },
    proof: proof && { ...proof, evidence: [moveRings(proof.evidence[0]), moveRings(proof.evidence[1])] },
    onIgnoreArea: onIgnoreArea && ((area) => onIgnoreArea(moveOutOf(frame, area)))
  }
}
