import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import type { StreamedSource } from "@better-apps/refracto/review/streamedSource"
import { describe, expect, it } from "vite-plus/test"
import { approveThere, rejectThere, takeBackThere } from "../decideInDashboard.ts"
import { prepareProject } from "../fixtures/dashboard.ts"
import { memoryReviewers } from "../fixtures/memoryReviewers.ts"
import { readOtherRun } from "../otherRun.ts"
import { reportOtherRun } from "../status.ts"
import { addReviewers, listReviewers, removeReviewers } from "./reviewers.ts"

const NAMES = { alex: "Alex Kim", lydia: "Lydia Bauer", mona: "Mona Kane", vic: "Vic Lee" }

const buttons: RunRecord = {
  ...createRun([
    createResult({
      key: "button--primary/light",
      storyId: "button--primary",
      mode: "light",
      baseline: null,
      outcome: {
        status: "captured",
        content: null,
        visual: { status: "new", image: "abc", previous: null },
        accessibility: { status: "off" }
      }
    })
  ]),
  id: "2026-03-02T10-00-00-5123-1Z",
  startedAt: "2026-03-02T10:00:00Z",
  branch: "buttons",
  title: "New buttons",
  pullRequest: { number: 142, url: "https://github.com/contoso/shop/pull/142", title: "New buttons" }
}

const here = { run: "142" }

async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const records = memoryRecords()
  await records.saveRun(buttons)
  const openReviewers = memoryReviewers(NAMES, ["vic"])

  const openSource = (id: keyof typeof NAMES): StreamedSource => ({
    ...createLocalSource({
      project: "shop",
      projectDir: ".",
      configFile: null,
      blobs: imagesIn(memoryObjects()),
      records,
      readCheckout: async ({ branch, commit }) => ({ branch, commit }),
      me: { name: NAMES[id], email: `${id}@contoso.com` },
      findStorybook: async () => ({ state: "missing" }),
      reviewers: openReviewers(id)
    }),
    findPeople: async (text) => ({
      people: Object.entries(NAMES)
        .map(([personId, name]) => ({ id: personId, name, email: `${personId}@contoso.com` }))
        .filter(({ name, email }) => `${name} ${email}`.toLowerCase().includes(text.toLowerCase()))
        .map((person) => ({ ...person, job: null, group: null, owns: null, components: [], canOpenProject: true })),
      groups: [{ id: "design", name: "Design", memberCount: 3 }].filter(({ name }) => name.includes(text)),
      count: 1
    })
  })

  dashboard.source = openSource("alex")

  const read = async (command: () => Promise<number | void>) => {
    clearOutput()
    await command()

    return readOutput()
  }

  return {
    keys,
    parts: { keys, now: () => new Date("2026-03-02T12:00:00Z") },
    read,
    readJson: async (command: () => Promise<number | void>) => JSON.parse(await read(command)),
    signInAs: (id: keyof typeof NAMES) => {
      dashboard.source = openSource(id)
    },
    listChanges: () => dashboard.requests.filter((name) => /^(PUT|DELETE) \/projects/.test(name))
  }
}

describe("refracto reviewers", () => {
  it("asks people, and lists them", async () => {
    const { keys, parts, read } = await prepare()
    const asked = await read(() => addReviewers(["lydia", "mona@contoso.com"], { ...here, required: true }, keys))
    expect(asked).toContain("Asked 2 people to review this run")
    expect(asked).toMatch(/Lydia Bauer +Required\n +Mona Kane +Required/)

    await addReviewers(["Mona Kane"], here, keys)
    const text = await read(() => listReviewers(here, parts))
    expect(text).toMatch(/New buttons +2 hours ago/)
    expect(text).toMatch(/Required\nLydia Bauer +Asked by you +Waiting\n\nOptional\nMona Kane +Asked by you +Waiting/)
    expect(text).toContain(`refracto reviewers add <name> --run ${buttons.id}`)
  })

  it("tells a script everything", async () => {
    const { keys, readJson } = await prepare()

    expect(await readJson(() => addReviewers(["lydia"], { ...here, required: true, json: true }, keys))).toMatchObject({
      run: { id: buttons.id, state: "review" },
      reviewers: [
        {
          id: "lydia",
          name: "Lydia Bauer",
          email: null,
          state: "waiting",
          answeredAt: null,
          optional: false,
          reason: "Asked by you"
        }
      ]
    })
  })

  it("changes nothing when one of the names is wrong", async () => {
    const { keys, listChanges } = await prepare()
    await expect(addReviewers([], here, keys)).rejects.toThrow("Name at least one person.")
    await expect(addReviewers(["lydia", "nobody"], here, keys)).rejects.toThrow("Nobody is called nobody")
    await expect(addReviewers(["Design"], here, keys)).rejects.toThrow("Design is a team.")
    await expect(removeReviewers(["mona"], here, keys)).rejects.toThrow("mona doesn't review this run.")
    expect(listChanges()).toEqual([])

    await expect(addReviewers(["vic"], here, keys)).rejects.toThrow("Vic Lee can only look at this project.")
  })

  it("says whom an approved run waits for", async () => {
    const { keys, read, readJson, signInAs } = await prepare()
    await addReviewers(["lydia"], { ...here, required: true }, keys)

    const approved = await read(() => approveThere(["button--primary"], here, keys))
    expect(approved).toContain("Approved 1 picture")
    expect(approved).toContain("Still waiting for Lydia Bauer.")

    const readStatus = (json = false) => readOtherRun(here, (other) => reportOtherRun(other, { json }), keys)
    expect(await read(() => readStatus())).toContain("Still waiting for Lydia Bauer.")
    expect(await readJson(() => readStatus(true))).toMatchObject({ passed: false, left: 0, state: "review" })

    signInAs("lydia")
    expect(await readJson(() => readStatus(true))).toMatchObject({ passed: false, left: 1 })

    const last = await readJson(() => approveThere(["button--primary"], { ...here, json: true }, keys))
    expect(last).toMatchObject({ run: { state: "approved" }, left: 0, approvalsWait: false })
  })

  it("says when removing someone ends the wait", async () => {
    const { keys, read } = await prepare()
    await addReviewers(["lydia"], { ...here, required: true }, keys)
    await approveThere(["button--primary"], here, keys)

    expect(await read(() => removeReviewers(["Lydia Bauer"], here, keys))).toContain(
      "Removed 1 reviewer. The run is approved now"
    )
  })

  it("changes everyone, even when one of them ends the wait", async () => {
    for (const change of [removeReviewers, addReviewers]) {
      const { keys, listChanges, read } = await prepare()
      await addReviewers(["lydia"], { ...here, required: true }, keys)
      await addReviewers(["mona"], here, keys)
      await approveThere(["button--primary"], here, keys)

      const text = await read(() => change(["lydia", "mona"], here, keys))
      expect(listChanges()).toHaveLength(3)
      expect(text).toMatch(/2 (reviewers|people).*The run is approved now/)
      expect(text).toMatch(/Lydia Bauer.*\n +Mona Kane/)
    }
  })

  it("takes the opinion of an optional reviewer back", async () => {
    const { keys, read, signInAs, parts } = await prepare()
    await addReviewers(["lydia"], here, keys)
    signInAs("lydia")
    await rejectThere(["button--primary"], { ...here, note: "Too large." }, keys)
    expect(await read(() => listReviewers(here, parts))).toMatch(/Optional\nLydia Bauer .*Rejected/)

    expect(await read(() => takeBackThere(here, keys))).toContain("Took your review back")
    expect(await read(() => listReviewers(here, parts))).toMatch(/Optional\nLydia Bauer .*Waiting/)
  })
})
