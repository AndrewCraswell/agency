import type { Box, Conversation, NamedPart } from "../../../../../review/model.ts"
import type { Spot, StagePlace } from "../Stage.types.ts"
import type { Size } from "../Stage.utils.ts"

/** The width and height of a pin. */
export const PIN_SIZE = 36
const PIN_GAP = 6

export interface PinnedConversation {
  conversation: Conversation
  place: StagePlace
}

/** Pins that would cover each other become one, until someone zooms in. The open one always stands alone. */
export function groupPins(
  conversations: readonly Conversation[],
  picture: Size,
  openId: string | null
): [PinnedConversation, ...PinnedConversation[]][] {
  const groups: [PinnedConversation, ...PinnedConversation[]][] = []

  for (const conversation of conversations) {
    const { place } = conversation

    if (!place) {
      continue
    }

    const near = groups.find(
      ([first]) =>
        conversation.id !== openId &&
        first.conversation.id !== openId &&
        Math.hypot((first.place.x - place.x) * picture.width, (first.place.y - place.y) * picture.height) <
          PIN_SIZE + PIN_GAP
    )

    if (near) {
      near.push({ conversation, place })
    } else {
      groups.push([{ conversation, place }])
    }
  }

  return groups
}

/** Finds the smallest part around a spot, which is the one that people mean. */
export function findPart(parts: readonly NamedPart[], { x, y }: Spot, sheet: Size): NamedPart | null {
  const around = parts.filter(({ box: [left, top, width, height] }) => {
    const pointX = x * sheet.width
    const pointY = y * sheet.height

    return pointX >= left && pointX <= left + width && pointY >= top && pointY <= top + height
  })

  return around.toSorted((one, other) => sizeOf(one.box) - sizeOf(other.box))[0] ?? null
}

function sizeOf([, , width, height]: Box): number {
  return width * height
}

/** The area between two corners, as shares of the picture. */
export function spanArea(one: Spot, other: Spot): Box {
  const left = clamp(Math.min(one.x, other.x))
  const top = clamp(Math.min(one.y, other.y))

  return [left, top, clamp(Math.max(one.x, other.x)) - left, clamp(Math.max(one.y, other.y)) - top]
}

function clamp(share: number): number {
  return Math.max(0, Math.min(1, share))
}

/** Turns shares of the picture into pixels on it. */
export function toPixels([left, top, width, height]: Box, sheet: Size): Box {
  return [left * sheet.width, top * sheet.height, width * sheet.width, height * sheet.height]
}
