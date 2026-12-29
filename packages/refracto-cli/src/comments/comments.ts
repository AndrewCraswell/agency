import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import type { ConversationChange, MessageChange } from "@better-apps/refracto/review/source"
import { z } from "zod"
import type { OtherRunFlags } from "../otherRun.ts"
import { findTextStream, print, printJson } from "../output.ts"
import { repeatProject } from "../repeatOption.ts"
import { drawComments } from "../screens/drawComments.ts"
import type { NextCommand } from "../screens/page.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { describeOrigin } from "../viewRun.ts"
import { describeComment, viewComment } from "./describeComments.ts"
import {
  findComment,
  findMessage,
  openComments,
  type Comment,
  type MessagePlace,
  type OpenComments
} from "./openComments.ts"
import { readMessage, type MessageFlags } from "./readMessage.ts"
import { readPlace, readSpot } from "./readPlace.ts"

export interface CommentFlags extends OtherRunFlags {
  json?: boolean | undefined
}

interface Saved {
  title: string
  /** The IDs of the comments that changed. */
  ids: readonly string[]
  notes?: readonly string[]
  next?: readonly NextCommand[]
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Lists what people say about a run. Without a run, about the newest one. */
export async function listComments(
  { json = false, all = false, ...flags }: CommentFlags & { all?: boolean | undefined },
  { keys, now }: typeof PARTS = PARTS
): Promise<void> {
  const open = await openComments(flags, keys)
  const { comments, options, run, describedRun } = open
  const shown = comments.filter(({ resolved }) => all || !resolved)

  if (json) {
    return printJson({ run: describedRun, comments: shown.map((comment) => describeComment(comment, open)) })
  }

  const hidden = comments.length - shown.length
  const first = shown.find(({ verdict }) => verdict === null) ?? shown[0]

  await show(open, {
    now: now(),
    done: null,
    comments: shown,
    notes: [
      ...(shown.length === 0 ? [hidden === 0 ? "No comments yet." : "No open comments."] : []),
      ...(hidden > 0 ? [`${plural(hidden, "resolved comment")} left out.`] : [])
    ],
    next: [
      first
        ? { command: `refracto comments reply ${first.number} "<text>"${options}`, reason: "Answer" }
        : { command: `refracto comments add "<text>"${options}`, reason: `Say something about ${run.branch}` },
      ...(hidden > 0 ? [{ command: `refracto comments --all${options}`, reason: "See the resolved ones" }] : [])
    ]
  })
}

export async function addComment(
  text: string,
  {
    story,
    at,
    block = false,
    ...flags
  }: CommentFlags & MessageFlags & { story?: string | undefined; at?: string | undefined; block?: boolean | undefined },
  parts: typeof PARTS = PARTS
): Promise<void> {
  if (at !== undefined && story === undefined) {
    throw new CommandError("--at needs --story, because it is a spot in the picture of a story.", {
      code: "invalidOption"
    })
  }

  await change(flags, parts, async (open) => {
    const place = story === undefined ? null : readPlace(open, story, at)
    const message = await readMessage(open.dashboard, text, flags)
    const response = await open.send("", { method: "POST", body: { place, isBlocking: block, message } })
    const { conversationId } = await open.dashboard.read(response, z.object({ conversationId: z.string() }))

    return { title: block ? "Added a comment that blocks approval" : "Added a comment", ids: [conversationId] }
  })
}

/** Answers a comment. A resolved one is open again after that. */
export async function replyToComment(
  name: string,
  text: string,
  flags: CommentFlags & MessageFlags,
  parts: typeof PARTS = PARTS
): Promise<void> {
  await change(flags, parts, async (open) => {
    const { id, resolved } = findComment(open, name)
    const message = await readMessage(open.dashboard, text, flags)
    await open.send(`/${id}/messages`, { method: "POST", body: message })

    return { title: resolved ? "Answered, and opened the comment again" : "Answered", ids: [id] }
  })
}

/** Resolves or blocks comments, marks them as read, or takes that back. */
export async function updateComments(
  names: readonly string[],
  { title, update, ...flags }: CommentFlags & { title: (count: string) => string; update: ConversationChange },
  parts: typeof PARTS = PARTS
): Promise<void> {
  if (names.length === 0) {
    throw new CommandError("Name each comment by its number.", {
      code: "namesNeeded",
      next: `refracto comments${repeatProject(flags.project)}`
    })
  }

  await change(flags, parts, async (open) => {
    // Nothing is saved when one of the names is wrong.
    const ids = [...new Set(names.map((name) => findComment(open, name).id))]

    for (const id of ids) {
      await open.send(`/${id}`, { method: "PATCH", body: update })
    }

    return { title: title(plural(ids.length, "comment")), ids }
  })
}

/** Changes the words of a comment, or where it is. */
export async function editComment(
  name: string,
  text: string | undefined,
  { at, ...flags }: CommentFlags & Pick<MessageFlags, "mention"> & { at?: string | undefined },
  parts: typeof PARTS = PARTS
): Promise<void> {
  if (text === undefined && at === undefined) {
    throw new CommandError("Write the new text, or add --at with the new place.", { code: "valueNeeded" })
  }

  await change(flags, parts, async (open) => {
    const target = findMessage(open, name)

    if (at !== undefined) {
      await movePin(open, target, at)
    }

    if (text !== undefined) {
      const { text: words, mentions } = await readMessage(open.dashboard, text, { mention: flags.mention })
      await updateMessage(open, target, { text: words, mentions })
    }

    return { title: text === undefined ? "Moved the comment" : "Changed the comment", ids: [target.commentId] }
  })
}

async function movePin(open: OpenComments, { commentId }: MessagePlace, at: string): Promise<void> {
  const { place } = findComment(open, commentId)

  if (!place) {
    throw new CommandError("This comment is about the whole run, so it has no place in a picture.", {
      code: "invalidOption"
    })
  }

  const spot = readSpot(open.run, { storyId: place.changeId, mode: place.shotId }, at)
  await open.send(`/${commentId}`, { method: "PATCH", body: { place: { ...place, ...spot, part: null } } })
}

/** Deletes a message that this person wrote. They can bring it back for ten minutes. */
export async function deleteComment(
  name: string,
  { undo = false, ...flags }: CommentFlags & { undo?: boolean | undefined },
  parts: typeof PARTS = PARTS
): Promise<void> {
  await change(flags, parts, async (open) => {
    const target = findMessage(open, name)
    const { commentId, messageId } = target
    await updateMessage(open, target, { isDeleted: !undo })

    return {
      title: undo ? "Brought the comment back" : "Deleted the comment",
      ids: [commentId],
      ...(!undo && {
        notes: ["You can bring it back for 10 minutes."],
        next: [{ command: `refracto comments delete ${commentId}/${messageId} --undo${open.options}`, reason: "" }]
      })
    }
  })
}

export async function reactToComment(
  name: string,
  emoji: string,
  { off = false, ...flags }: CommentFlags & { off?: boolean | undefined },
  parts: typeof PARTS = PARTS
): Promise<void> {
  await change(flags, parts, async (open) => {
    const target = findMessage(open, name)
    await updateMessage(open, target, { reaction: { emoji, isOn: !off } })

    return { title: off ? `Took ${emoji} back` : `Reacted with ${emoji}`, ids: [target.commentId] }
  })
}

const updateMessage = (open: OpenComments, { commentId, messageId }: MessagePlace, update: MessageChange) =>
  open.send(`/${commentId}/messages/${messageId}`, { method: "PATCH", body: update })

/** Changes something in the comments on a run, and shows how they are now. */
async function change(
  { json = false, run, project }: CommentFlags,
  { keys, now }: typeof PARTS,
  save: (open: OpenComments) => Promise<Saved>
): Promise<void> {
  // Without it, a comment could end up at a run that started a moment ago.
  if (run === undefined) {
    throw new CommandError("Add --run to say which run you mean.", {
      code: "invalidOption",
      next: `refracto comments${repeatProject(project)}`,
      nextReason: "See the comments on the newest run"
    })
  }

  const open = await openComments({ run, project }, keys)
  const { title, ids, notes = [], next = [] } = await save(open)
  const comments = (await open.reload()).filter(({ id }) => ids.includes(id))

  if (json) {
    return printJson({ run: open.describedRun, comments: comments.map((comment) => describeComment(comment, open)) })
  }

  await show(open, { now: now(), done: title, comments, notes, next })
}

interface Shown {
  now: Date
  done: string | null
  comments: readonly Comment[]
  notes: readonly string[]
  next: readonly NextCommand[]
}

async function show({ run }: OpenComments, { now, comments, ...view }: Shown): Promise<void> {
  const terminal = await readTerminal(findTextStream())

  print(
    drawComments(
      {
        ...view,
        origin: describeOrigin(run, now),
        comments: comments.map((comment) => viewComment(comment, run, now))
      },
      terminal
    )
  )
}
