import { expect, it } from "vite-plus/test"
import type { Asked } from "../../engine/answers.ts"
import { sharedRun } from "../../fixtures/sharedRun.ts"
import type { Conversation } from "../model.ts"

const OLD = { card: "old", icon: "old" }
const BLOCKED = "A comment blocks this approval. Resolve it first."

const required = (personId: string): Asked => ({ personId, isOptional: false })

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
async function openBlockedRun(asked: readonly Asked[] = []) {
  const conversations = [blocking]
  const { answer, openAs, readImages, run } = await sharedRun(asked, { conversations })
  const source = openAs("ada")

  return {
    answer,
    readImages,
    readOutcome: async () => (await source.loadRun(run.id))?.outcome,
    markFlaky: (...storyIds: readonly string[]) => source.setFlaky(run.id, storyIds, true),
    takeBack: () => source.withdrawReview(run.id),
    resolve: () => conversations.pop()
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
