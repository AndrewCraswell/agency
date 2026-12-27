import type { DemoConversation } from "./demoConversations.ts"
import type { DemoRun } from "./fixtures.ts"

const ID = "1041b"

/** The newest changes of the run that replaced it weren't there yet. */
const CHANGE_COUNT = 14

/** An earlier run of the same branch, from before its latest commit. */
export function createReplacedRun(newest: DemoRun): DemoRun {
  return {
    ...newest,
    id: ID,
    title: "Try rounder dialog corners",
    startedAt: "2026-12-22T22:09:48.000Z",
    changes: newest.changes
      .slice(0, CHANGE_COUNT)
      .map((change) => ({ ...change, shots: change.shots.map((shot) => ({ ...shot, verdict: null })) }))
  }
}

export const replacedRunConversation: DemoConversation = {
  runId: ID,
  id: "replaced",
  place: { changeId: "button--primary", shotId: "light-d", x: 0.92, y: 0.1, area: null, part: "Button" },
  messages: [
    {
      id: "replaced-1",
      author: { id: "mona", name: "Mona Kane", email: "mona@contoso.com" },
      createdAt: "2026-12-22T22:21:48.000Z",
      text: "Do the other buttons get these corners too?",
      mentions: [],
      pictures: [],
      reactions: [],
      isEdited: false,
      isDeleted: false,
      isNew: false,
      isEmailed: false
    },
    {
      id: "replaced-2",
      author: { id: "lydia", name: "Lydia Bauer", email: "lydia@contoso.com" },
      createdAt: "2026-12-22T22:26:48.000Z",
      text: "Yes, they’re in my next commit.",
      mentions: [],
      pictures: [],
      reactions: [],
      isEdited: false,
      isDeleted: false,
      isNew: false,
      isEmailed: false
    }
  ],
  isUnread: false,
  isBlocking: false,
  isPartMissing: false,
  resolved: null,
  verdict: null,
  oldPicture: null
}
