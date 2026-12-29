import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import type { CommentOnScreen, MessageOnScreen } from "../screens/drawComments.ts"
import { cleanText, describeAge, firstLine } from "../viewRun.ts"
import type { Comment, OpenComments, Place, SavedMessage } from "./openComments.ts"
import { findPictureSize } from "./readPlace.ts"

const numberOf = ({ number }: Comment, index: number) => (index === 0 ? String(number) : `${number}.${index}`)

/** What a script gets about a comment. The README explains every field. */
export function describeComment(comment: Comment, { dashboard, run }: OpenComments) {
  const { id, number, place, messages, isUnread, isBlocking, isPartMissing, resolved, verdict } = comment

  return {
    number,
    id,
    story: place?.changeId ?? null,
    mode: place?.shotId ?? null,
    at: place && readSpot(place, run),
    part: place?.part ?? null,
    blocking: isBlocking,
    unread: isUnread,
    outdated: isPartMissing,
    resolved: resolved && { by: resolved.by.name, at: resolved.resolvedAt },
    verdict,
    messages: messages.map((message, index) => ({
      number: numberOf(comment, index),
      id: message.id,
      author: message.author.name,
      createdAt: message.createdAt,
      text: message.text,
      pictures: message.pictures.map(({ url }) => new URL(url, dashboard.address).href),
      reactions: message.reactions.map(({ emoji, people }) => ({ emoji, people: people.map(({ name }) => name) })),
      new: message.isNew,
      edited: message.isEdited,
      deleted: message.isDeleted
    }))
  }
}

/** The spot or the area in pixels, or null for the whole picture and for one whose size nobody knows. */
function readSpot({ changeId, shotId, x, y, area }: Place, run: RunRecord): readonly number[] | null {
  const size = findPictureSize(run, { storyId: changeId, mode: shotId })
  const isWhole = area !== null && area[2] === 1 && area[3] === 1

  if (!size || isWhole) {
    return null
  }

  const [left, top, width, height] = area ?? [x, y]
  const start = [left * size[0], top * size[1]]
  const end = width === undefined || height === undefined ? [] : [width * size[0], height * size[1]]

  return [...start, ...end].map(Math.round)
}

/** Turns a comment into what the terminal shows. Other people wrote it, so nothing in it may control the terminal. */
export function viewComment(comment: Comment, run: RunRecord, now: Date): CommentOnScreen {
  const { place, messages, isBlocking, isPartMissing, resolved, verdict } = comment
  const spot = place && readSpot(place, run)

  return {
    about: place ? firstLine(place.changeId) : "The whole run",
    details: place
      ? [
          firstLine(place.shotId),
          ...(spot ? [`at ${spot.join(",")}`] : []),
          ...(place.part === null ? [] : [firstLine(place.part)])
        ]
      : [],
    marks: [
      ...(isPartMissing ? [{ label: "Not in this run", tone: "changed" } as const] : []),
      ...(verdict === "approved" ? [{ label: "Approved", tone: "good" } as const] : []),
      ...(verdict === "rejected" ? [{ label: "Rejected", tone: "failed" } as const] : []),
      ...(isBlocking && !resolved ? [{ label: "Blocks approval", tone: "failed" } as const] : []),
      ...(resolved ? [{ label: `Resolved by ${firstLine(resolved.by.name)}`, tone: "good" } as const] : [])
    ],
    messages: messages.map((message, index) => viewMessage(message, numberOf(comment, index), now))
  }
}

const viewMessage = (message: SavedMessage, number: string, now: Date): MessageOnScreen => ({
  number,
  author: firstLine(message.author.name),
  age: describeAge(message.createdAt, now),
  isNew: message.isNew,
  isEdited: message.isEdited,
  lines: message.isDeleted ? null : listLines(message.text),
  pictures: message.pictures.length,
  reactions: message.reactions.map(({ emoji, people }) => ({ emoji: firstLine(emoji), count: people.length }))
})

const listLines = (text: string) =>
  text === ""
    ? []
    : cleanText(text)
        .split("\n")
        .map((line) => line.replaceAll(/\p{Cc}/gu, ""))
