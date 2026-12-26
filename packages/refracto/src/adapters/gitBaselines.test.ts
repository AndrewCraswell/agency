import { expect, it } from "vite-plus/test"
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
  const baselines = gitBaselines(memoryBranchFiles().files, { folder, mainBranch: "trunk" })

  return { ...runsIn(memoryObjects(), "shop"), ...baselines }
})

it("commits to the pull request's own branch", async () => {
  const { commits, files } = memoryBranchFiles()
  const baselines = gitBaselines(files, { folder })
  await baselines.updateBaselines(scope, [added])

  expect(commits).toEqual(["feature/buttons: Approve 1 change in Refracto"])
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({ "button/default": added.to })
  expect(await baselines.loadBaselines({ ...scope, branch: "feature/cards" })).toBeNull()
})

it("says in the commit when stories were only marked as flaky", async () => {
  const { commits, files } = memoryBranchFiles()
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
  const { commits, files } = memoryBranchFiles()
  const baselines = gitBaselines(files, { folder })

  await expect(baselines.updateBaselines({ ...scope, branch: "main" }, [added])).rejects.toThrow("main branch")
  await expect(baselines.updateBaselines({ ...scope, branch: "eve:main" }, [added])).rejects.toThrow("fork")
  expect(commits).toEqual([])
})

it("gives the host's reason when a commit is refused every time", async () => {
  const files: BranchFiles = {
    ...memoryBranchFiles().files,
    commit: async () => ({ isSaved: false, reason: "Only signed commits are allowed here." })
  }

  await expect(gitBaselines(files, { folder }).updateBaselines(scope, [added])).rejects.toThrow(
    "Only signed commits are allowed here."
  )
})
