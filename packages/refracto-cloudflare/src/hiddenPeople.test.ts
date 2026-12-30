import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import type {
  Author,
  BeforeReview,
  RunAnswer,
  RunRecord,
  RunReview,
  StoryResult
} from "@better-apps/refracto/contracts/runRecord"
import { briefRun } from "@better-apps/refracto/review/local/briefRun"
import { describeRunChanges } from "@better-apps/refracto/review/local/describeRunChanges"
import { joinRun, sliceRun } from "@better-apps/refracto/slicedRun"
import { expect, it } from "vite-plus/test"
import { fingerprintWith } from "./fingerprint.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { run } from "./fixtures/shopRun.ts"
import { hidePeople } from "./hiddenPeople.ts"
import { r2Binding } from "./r2Binding.ts"

const EVERYONE = ["author", "reviewer", "early", "answered", "before", "answered-before"]
const emailOf = (name: string) => `${name}@contoso.example`

const person = (name: string): Author => ({ name, email: emailOf(name) })

const review = (name: string): Required<RunReview> => ({
  reviewer: person(name),
  submittedAt: "2026-01-01T00:00:00.000Z",
  note: ""
})

const answer = (name: string): RunAnswer => ({
  ...review(name),
  personId: "user_1",
  verdict: "approved",
  decisions: {}
})

// Every field is required here, so a new one that names someone also gets an address in this test.
const beforeReview: Required<BeforeReview> = {
  review: review("before"),
  results: {},
  personId: "user_1",
  answer: answer("answered-before"),
  unowned: {}
}

const full: RunRecord = {
  ...run,
  author: person("author"),
  review: review("reviewer"),
  earlyApprovals: [review("early")],
  answers: [answer("answered")],
  beforeReview
}

/** Reads the run in every way that there is, as someone with this address. */
async function readAs(email: string): Promise<readonly string[]> {
  const runs = runsIn(r2Binding(memoryBucket()))
  await runs.saveRun(full)
  const { hideIn } = hidePeople({ projectId: "shop", email, fingerprint: fingerprintWith("only-for-this-test") })
  const hidden = hideIn(runs)
  const opened = [await hidden.openRun(full.id), ...(await hidden.openRuns(1))].filter((run) => run !== null)

  const found = [
    await hidden.loadRun(full.id),
    await hidden.listRuns(1),
    await hidden.findNewestRun(full.branch),
    ...(await Promise.all(opened.map(joinRun)))
  ]

  expect(opened).toHaveLength(2)

  return found.map((read) => JSON.stringify(read))
}

it("leaves out the address of everyone whom a run names", async () => {
  const saved = JSON.stringify(full)
  expect(EVERYONE.filter((name) => !saved.includes(emailOf(name)))).toEqual([])

  for (const text of await readAs("gwen@fabrikam.example")) {
    expect(text).toContain(full.id)
    expect(text).not.toContain("@contoso.example")
  }
})

it("still shows people their own address, wherever a run names them", async () => {
  for (const name of EVERYONE) {
    const others = EVERYONE.filter((other) => other !== name)

    for (const text of await readAs(emailOf(name))) {
      expect(text).toContain(`"${emailOf(name)}"`)
      expect(others.filter((other) => text.includes(`"${emailOf(other)}"`))).toEqual([])
    }
  }
})

it("does the same in what lists show of a run", async () => {
  const brief = await briefRun(sliceRun(full), async () => null)

  const results = full.results.map((result): StoryResult => ({
    ...result,
    decisions: { image: "accepted", violations: null }
  }))

  const changes = await Array.fromAsync(describeRunChanges(sliceRun({ ...full, results }), async () => null))
  const approved = changes.flatMap((change) => change.approved ?? [])
  const name = { id: brief.id, branch: brief.branch, title: brief.title, author: brief.author }
  const saved = JSON.stringify(brief)
  const named = EVERYONE.filter((name) => saved.includes(emailOf(name)))
  expect(named).toEqual(["author", "reviewer", "early", "answered"])
  expect(approved).toHaveLength(1)

  for (const reader of ["gwen", ...named]) {
    const { hideInBriefs } = hidePeople({
      projectId: "shop",
      email: emailOf(reader),
      fingerprint: fingerprintWith("only-for-this-test")
    })

    const { find, listApproved } = hideInBriefs({
      find: async () => ({ briefs: [brief], next: null }),
      listApproved: async () => approved.map((change) => ({ run: name, ...change })),
      listWaiting: async () => [],
      listWaitingStories: async () => [],
      findChangeDates: async () => new Map()
    })

    const history = await listApproved("button", 1)
    const text = JSON.stringify([await find(1), history])

    expect(history).toHaveLength(approved.length)

    expect(text).toContain(full.id)
    expect(named.filter((name) => text.includes(emailOf(name)))).toEqual(named.filter((name) => name === reader))
  }
})
