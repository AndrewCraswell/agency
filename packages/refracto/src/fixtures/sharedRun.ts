import type { BlobStore } from "../contracts/blobStore.ts"
import type { Decision } from "../contracts/runRecord.ts"
import { saveAnswer, saveSharedFlakyMark, type Asked } from "../engine/answers.ts"
import { createLocalSource } from "../review/local/createLocalSource.ts"
import type { Conversation } from "../review/model.ts"
import type { ReviewSource } from "../review/source.ts"
import { changedCards } from "./changedCards.ts"
import { wholeSource } from "./wholeSource.ts"

/** Every picture is there, so people can approve all of them. */
const blobs: BlobStore = { name: "memory", read: async () => new Uint8Array(24), write: async () => undefined }

/** A run whose pictures changed, which several people review. Everything that they say about it is in `conversations`. */
export async function sharedRun(
  asked: readonly Asked[],
  { pictures, conversations = [] }: { pictures?: readonly string[]; conversations?: readonly Conversation[] } = {}
) {
  const { records, run, readImages } = await changedCards(pictures)
  const unused = () => Promise.reject(new Error("Nothing here writes a comment."))
  const reviewers = asked.map((person) => ({ ...person, name: person.personId, askedBy: null }))

  /** The dashboard as this person sees it. */
  const openAs = (personId: string): ReviewSource =>
    wholeSource(
      createLocalSource({
        project: "shop",
        projectDir: ".",
        configFile: null,
        blobs,
        records,
        readCheckout: async () => run,
        me: { name: personId, email: `${personId}@example.com` },
        findStorybook: async () => ({ state: "missing" }),
        comments: {
          list: async () => conversations,
          start: unused,
          update: unused,
          addMessage: unused,
          updateMessage: unused
        },
        reviewers: {
          myId: personId,
          list: async (runs) => new Map(runs.map(({ id }) => [id, reviewers])),
          check: () => Promise.resolve(),
          save: () => Promise.resolve(),
          remove: () => Promise.resolve(),
          checkApprover: () => Promise.resolve()
        }
      })
    )

  return {
    run,
    openAs,
    readImages,
    /** Someone can also decide on some of the pictures only, from the terminal. */
    answer: (personId: string, choices: Readonly<Record<string, Decision>>) =>
      saveAnswer(
        records,
        run,
        Object.entries(choices).map(([story, decision]) => ({ key: `${story}/default`, part: "image", decision })),
        { reviewer: { name: personId, email: "" }, submittedAt: "2026-01-01T00:00:00.000Z", note: "" },
        run,
        { personId, asked }
      ),
    markFlaky: (storyId: string, isFlaky: boolean) =>
      saveSharedFlakyMark(records, run, { storyIds: [storyId], isFlaky }, run, asked)
  }
}
