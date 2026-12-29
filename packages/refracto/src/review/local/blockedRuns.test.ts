import { expect, it } from "vite-plus/test"
import { imagesIn } from "../../adapters/objectStorage.ts"
import type { Decision } from "../../contracts/runRecord.ts"
import { saveAnswer } from "../../engine/answers.ts"
import { changedCards } from "../../fixtures/changedCards.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import type { Conversation } from "../model.ts"
import type { AskedReviewer } from "../reviewerStore.ts"
import { createLocalSource } from "./createLocalSource.ts"

const OLD = { card: "old", icon: "old" }
const BLOCKED = "A comment blocks this approval. Resolve it first."

const required = (personId: string): AskedReviewer => ({ personId, name: personId, isOptional: false, askedBy: null })

const blocking: Conversation = {
  id: "comment",
  place: null,
  messages: [],
  isUnread: false,
  isBlocking: true,
  isPartMissing: false,
  oldPicture: null,
  resolved: null,
  verdict: null
}

/** Ada looks at a run where two pictures changed, and a comment blocks it. */
async function openBlockedRun(asked: readonly AskedReviewer[] = []) {
  const { records, run, readImages } = await changedCards()
  const conversations = [blocking]
  const unused = () => Promise.reject(new Error("Nothing here writes a comment."))

  const source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    blobs: imagesIn(memoryObjects()),
    records,
    readCheckout: async () => run,
    me: { name: "ada", email: "ada@example.com" },
    findStorybook: async () => ({ state: "missing" }),
    comments: {
      list: async () => conversations,
      start: unused,
      update: unused,
      addMessage: unused,
      updateMessage: unused
    },
    reviewers: {
      myId: "ada",
      list: async (runs) => new Map(runs.map(({ id }) => [id, asked])),
      check: () => Promise.resolve(),
      save: () => Promise.resolve(),
      remove: () => Promise.resolve(),
      checkApprover: () => Promise.resolve()
    }
  })

  return {
    readImages,
    readOutcome: async () => (await source.loadRun(run.id))?.outcome,
    markFlaky: (...storyIds: readonly string[]) => source.setFlaky(run.id, storyIds, true),
    takeBack: () => source.withdrawReview(run.id),
    resolve: () => conversations.pop(),
    answer: (personId: string, choices: Readonly<Record<string, Decision>>) =>
      saveAnswer(
        records,
        run,
        Object.entries(choices).map(([story, decision]) => ({ key: `${story}/default`, part: "image", decision })),
        { reviewer: { name: personId, email: "" }, submittedAt: "2026-01-01T00:00:00.000Z", note: "" },
        run,
        { personId, asked }
      )
  }
}

it("refuses to mark the last rejected picture as flaky while a comment blocks the approvals", async () => {
  const { answer, markFlaky, readImages, readOutcome, resolve } = await openBlockedRun([
    required("ada"),
    required("ben")
  ])

  await answer("ada", { card: "rejected", icon: "accepted" })
  await answer("ben", { card: "accepted", icon: "accepted" })

  await expect(markFlaky("card")).rejects.toThrow(BLOCKED)
  expect(await readImages()).toEqual(OLD)
  expect(await readOutcome()).toBe("rejected")

  resolve()
  await markFlaky("card")
  expect(await readImages()).toEqual({ card: "new", icon: "new" })
})

it("refuses to mark everything as flaky before anyone has answered", async () => {
  const { markFlaky, resolve } = await openBlockedRun()

  await expect(markFlaky("card", "icon")).rejects.toThrow(BLOCKED)

  // The other picture still waits, so this lets nothing pass.
  await markFlaky("card")
  await expect(markFlaky("icon")).rejects.toThrow(BLOCKED)

  resolve()
  await expect(markFlaky("icon")).resolves.toBeUndefined()
})

it("refuses to take back the only rejection while a comment blocks the approvals", async () => {
  const { answer, readImages, readOutcome, resolve, takeBack } = await openBlockedRun()
  await answer("ben", { card: "accepted", icon: "accepted" })
  await answer("ada", { card: "rejected" })
  expect(await readImages()).toEqual({ card: "old", icon: "new" })

  await expect(takeBack()).rejects.toThrow(BLOCKED)
  expect(await readImages()).toEqual({ card: "old", icon: "new" })
  expect(await readOutcome()).toBe("rejected")

  resolve()
  await takeBack()
  expect(await readImages()).toEqual({ card: "new", icon: "new" })
})
