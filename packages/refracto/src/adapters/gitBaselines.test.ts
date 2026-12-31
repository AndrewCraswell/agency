import { expect, it, vi } from "vite-plus/test"
import { testRecordStore } from "../contract-tests/recordStoreContract.ts"
import type { BaselineScope } from "../contracts/baselines.ts"
import type { BranchFiles } from "../contracts/branchFiles.ts"
import { memoryBranchFiles } from "../fixtures/memoryBranchFiles.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { gitBaselines } from "./gitBaselines.ts"
import { runsIn } from "./objectStorage.ts"

const folder = "apps/shop/.refracto/baselines"

const scope: BaselineScope = {
  project: "shop",
  branch: "feature/buttons",
  commit: "abc",
  environment: { id: "linux-a", os: "linux", browser: "chromium", browserVersion: "151" }
}

const added = { key: "button/default", from: null, to: { image: "one", violations: {} } }

testRecordStore("gitBaselines", async () => {
  // The contract tests use the main branch, which this store refuses to change.
  const baselines = gitBaselines(memoryBranchFiles("main").files, { folder, mainBranch: "trunk" })

  return { ...runsIn(memoryObjects()), ...baselines }
})

it("commits to the pull request's own branch", async () => {
  const { commits, files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })
  await baselines.updateBaselines(scope, [added])

  expect(commits).toEqual(["feature/buttons: Approve 1 change in Refracto"])
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({ "button/default": added.to })
  expect(await baselines.loadBaselines({ ...scope, branch: "feature/cards" })).toBeNull()
})

it("commits a mixed review once and reads each browser's approvals independently", async () => {
  const { commits, files } = memoryBranchFiles(scope.branch)
  const baselines = gitBaselines(files, { folder })
  const firefox = { ...scope.environment, id: "linux-b", browser: "firefox" } as const

  const mixed = {
    ...scope,
    environment: { ...scope.environment, id: "mixed", browsers: [scope.environment, firefox] }
  }

  const chrome = { ...added, key: "button/default@chrome" }
  const other = { ...chrome, key: "button/default@firefox", to: { image: "two", violations: {} } }
  await baselines.updateBaselines(mixed, [chrome, other])

  expect(commits).toHaveLength(1)
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({ [chrome.key]: chrome.to })
  expect((await baselines.loadBaselines({ ...scope, environment: firefox }))?.entries).toEqual({
    [other.key]: other.to
  })
  expect((await baselines.loadBaselines(mixed))?.entries).toEqual({ [chrome.key]: chrome.to, [other.key]: other.to })
  expect(await baselines.findPreviousBaselines(mixed)).toEqual([])
})

it("refuses to save an unknown browser's approval in Chrome", async () => {
  const { commits, files } = memoryBranchFiles(scope.branch)
  const baselines = gitBaselines(files, { folder })

  await expect(baselines.updateBaselines(scope, [{ ...added, key: "button/default@typo" }])).rejects.toThrow(
    "Invalid browser"
  )
  expect(commits).toHaveLength(0)
})

it("says in the commit when stories were only marked as flaky", async () => {
  const { commits, files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })
  const approved = { image: "one", violations: {} }
  const marked = { ...approved, flaky: true } as const

  const light = { key: "button/light", from: null, to: approved }
  const dark = { ...light, key: "button/dark" }

  await baselines.updateBaselines(scope, [light, dark])
  await baselines.updateBaselines(
    scope,
    [light, dark].map(({ key }) => ({ key, from: approved, to: marked }))
  )
  await baselines.updateBaselines(scope, [{ key: light.key, from: marked, to: approved }])

  expect(commits.slice(1)).toEqual([
    "feature/buttons: Mark 1 story as flaky in Refracto",
    "feature/buttons: Take the flaky mark off 1 story in Refracto"
  ])
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({ [light.key]: approved, [dark.key]: marked })
})

it("doesn't commit to the main branch or to a fork", async () => {
  const { commits, files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })

  await expect(baselines.updateBaselines({ ...scope, branch: "main" }, [added])).rejects.toThrow("main branch")
  await expect(baselines.updateBaselines({ ...scope, branch: "eve:main" }, [added])).rejects.toThrow("fork")
  expect(commits).toEqual([])
})

it("gives the host's reason when a commit is refused every time", async () => {
  const files: BranchFiles = {
    ...memoryBranchFiles("feature/buttons").files,
    commit: async () => ({ isSaved: false, reason: "Only signed commits are allowed here." })
  }

  await expect(gitBaselines(files, { folder }).updateBaselines(scope, [added])).rejects.toThrow(
    "Only signed commits are allowed here."
  )
})

it("changes only the files of the components in the approval, and deletes one that has nothing left", async () => {
  const { changes, commits, files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })
  const to = { image: "one", violations: {} }
  const keys = ["button--small/default", "button--large/default", "card--plain/default", "icon--plain/default"]
  const fileOf = (name: string) => `${folder}/linux-a/${name}.json`

  await baselines.updateBaselines(
    scope,
    keys.map((key) => ({ key, from: null, to }))
  )
  await baselines.updateBaselines(scope, [
    { key: "button--small/default", from: to, to: null },
    { key: "card--plain/default", from: to, to: null }
  ])

  expect(commits).toHaveLength(2)
  expect(Array.from(changes[0]!.keys())).toEqual(["button", "card", "icon"].map(fileOf))
  expect(Object.fromEntries(changes[1]!)).toEqual({
    [fileOf("button")]: expect.stringContaining("button--large"),
    [fileOf("card")]: null
  })
  expect(Object.keys((await baselines.loadBaselines(scope))?.entries ?? {})).toEqual([
    "button--large/default",
    "icon--plain/default"
  ])
})

it("reads only the components that someone asks for", async () => {
  const { files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })
  const keys = ["button--small/default", "card--plain/default"]

  await baselines.updateBaselines(
    scope,
    keys.map((key) => ({ ...added, key }))
  )

  const upgraded = { ...scope, environment: { ...scope.environment, id: "linux-b" } }
  const read = vi.spyOn(files, "read")

  expect(Object.keys((await baselines.loadBaselines(scope, ["card--plain/default"]))!.entries)).toEqual([
    "card--plain/default"
  ])
  expect(await baselines.loadBaselines(scope, ["icon--plain/default"])).toBeNull()
  expect(await baselines.findPreviousBaselines(upgraded, ["button--small/default"])).toHaveLength(1)
  expect(read.mock.calls.map(([, paths]) => paths)).toEqual(
    ["card", "icon", "button"].map((name) => [`${folder}/linux-a/${name}.json`])
  )
})

it("starts again when someone else commits to the branch in between", async () => {
  const { commits, files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })

  vi.spyOn(files, "read").mockImplementationOnce(async (commit, paths) => {
    await files.commit({
      branch: scope.branch,
      parent: commit,
      files: new Map([["a.ts", ""]]),
      describe: () => "Fix it"
    })

    return paths.map(() => null)
  })

  await baselines.updateBaselines(scope, [added])

  expect(commits).toEqual(["feature/buttons: Fix it", "feature/buttons: Approve 1 change in Refracto"])
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({ [added.key]: added.to })
})

it("doesn't commit when the branch already has the change", async () => {
  const { changes, commits, files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })
  const gone = { key: "card/default", from: null, to: null }
  await baselines.updateBaselines(scope, [added])

  expect(await baselines.updateBaselines(scope, [gone, { ...added, from: added.to }])).toBeNull()
  expect(commits).toHaveLength(1)

  const changed = { key: added.key, from: added.to, to: { ...added.to, image: "two" } }

  expect(await baselines.updateBaselines(scope, [gone, changed])).toBe("commit-2")
  expect([...changes[1]!.keys()]).toEqual([`${folder}/linux-a/button.json`])
})

it("says when the branch is gone", async () => {
  const baselines = gitBaselines(memoryBranchFiles().files, { folder })

  expect(await baselines.loadBaselines(scope)).toBeNull()
  await expect(baselines.updateBaselines(scope, [added])).rejects.toThrow("The branch feature/buttons no longer exists")
})

it("saves nothing from before when someone else commits between two groups of an approval", async () => {
  const { commits, files } = memoryBranchFiles("feature/buttons")
  const baselines = gitBaselines(files, { folder })
  const listKeys = (component: string) => Array.from({ length: 2000 }, (_, index) => `${component}--${index}/default`)
  const theirs = { image: "theirs", violations: {} }
  await baselines.updateBaselines(scope, [{ ...added, key: "card--0/default" }])

  /** Reads what is approved now for each group, as a decision does. */
  async function* listChanges() {
    for (const component of ["avatar", "button", "card"]) {
      // The approval has read the branch by now, because its first group is complete.
      if (component === "card") {
        await baselines.updateBaselines(scope, [
          { key: "card--0/default", from: added.to, to: theirs },
          { ...added, key: "card--own/default" }
        ])
      }

      const keys = listKeys(component)
      const entries = (await baselines.loadBaselines(scope, keys))?.entries ?? {}
      yield* keys.map((key) => ({ key, from: entries[key] ?? null, to: { image: "mine", violations: {} } }))
    }
  }

  const save = baselines.updateBaselines(scope, { [Symbol.asyncIterator]: listChanges })
  await expect(save).rejects.toThrow("card--0/default")

  expect(commits).toHaveLength(2)
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({
    "card--0/default": theirs,
    "card--own/default": added.to
  })
})

it("makes one commit of more approvals than it works on at once", async () => {
  const { commits, files } = memoryBranchFiles("feature/buttons")
  const read = vi.spyOn(files, "read")
  const baselines = gitBaselines(files, { folder })

  const changes = Array.from({ length: 5000 }, (_, index) => ({
    ...added,
    key: `component-${Math.floor(index / 10)}--story-${index % 10}/default`
  }))

  await baselines.updateBaselines(scope, changes)

  expect(commits).toEqual(["feature/buttons: Approve 5,000 changes in Refracto"])
  expect(Math.max(...read.mock.calls.map(([, paths]) => paths.length))).toBeLessThanOrEqual(200)

  const names = await files.list("commit-1", `${folder}/linux-a`)

  const texts = await files.read(
    "commit-1",
    names.map((name) => `${folder}/linux-a/${name}`)
  )

  expect(Object.keys((await baselines.loadBaselines(scope))?.entries ?? {})).toHaveLength(5000)
  // The newest of the earlier environments is found by this date, so all files have the same one.
  expect(new Set(texts.map((text) => /"createdAt": "(.+)"/.exec(text ?? "")?.[1])).size).toBe(1)
})
