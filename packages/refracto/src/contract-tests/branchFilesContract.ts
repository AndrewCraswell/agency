import { describe, expect, it } from "vite-plus/test"
import type { BranchFiles } from "../contracts/branchFiles.ts"

export const BRANCH = "feature/buttons"
const FOLDER = "apps/my shop/.refracto/baselines"
const ONE = `${FOLDER}/linux/one.json`
const TWO = `${FOLDER}/linux/two.json`

const saved = { isSaved: true, commit: expect.stringMatching(/\w/) }

async function commit(files: BranchFiles, changed: Record<string, string | null>, parent?: string) {
  return files.commit({
    branch: BRANCH,
    parent: parent ?? (await findNewest(files)),
    files: new Map(Object.entries(changed)),
    describe: () => "Approve"
  })
}

async function findNewest(files: BranchFiles): Promise<string> {
  return (await files.findNewestCommit(BRANCH))!
}

/**
 * Checks the promises that every host's branch files make. Each call of `createFiles` returns a repository whose only branch
 * is `BRANCH`, without the folder that the tests write to.
 */
export function testBranchFiles(name: string, createFiles: () => Promise<BranchFiles>): void {
  describe(`${name} as branch files`, () => {
    it("lists and reads what was committed to a branch", async () => {
      const files = await createFiles()

      expect(await files.list(await findNewest(files), FOLDER)).toEqual([])
      expect(await commit(files, { [ONE]: "Größe ✓", [TWO]: "second" })).toEqual(saved)

      const newest = await findNewest(files)

      expect(await files.list(newest, FOLDER)).toEqual(["linux"])
      expect((await files.list(newest, `${FOLDER}/linux`)).toSorted()).toEqual(["one.json", "two.json"])
      expect(await files.read(newest, [TWO, `${FOLDER}/none.json`, ONE])).toEqual(["second", null, "Größe ✓"])
      expect(await files.read(newest, [])).toEqual([])
    })

    it("changes, adds, and deletes files in one commit, and leaves the others alone", async () => {
      const files = await createFiles()
      await commit(files, { [ONE]: "first", [TWO]: "second", "README.md": "Read me" })
      const before = await findNewest(files)
      const three = `${FOLDER}/linux/three.json`

      expect(await commit(files, { [ONE]: "changed", [TWO]: null, [three]: "third" })).toEqual({
        isSaved: true,
        commit: await files.findNewestCommit(BRANCH)
      })

      const paths = [ONE, TWO, three, "README.md"]

      expect(await files.read(await findNewest(files), paths)).toEqual(["changed", null, "third", "Read me"])
      expect(await files.read(before, paths)).toEqual(["first", "second", null, "Read me"])
    })

    it("refuses to delete a file that isn't there, and saves nothing", async () => {
      const files = await createFiles()
      await commit(files, { [ONE]: "first" })
      const before = await findNewest(files)

      await expect(commit(files, { [ONE]: "changed", [TWO]: null })).rejects.toThrow(/\w/)
      expect(await findNewest(files)).toBe(before)
    })

    it("saves nothing once the branch has a newer commit than the one that the change started from", async () => {
      const files = await createFiles()
      const before = await findNewest(files)
      await commit(files, { [ONE]: "first" })

      expect(await commit(files, { [TWO]: "too late" }, before)).toEqual({
        isSaved: false,
        reason: expect.stringMatching(/\w/)
      })
      expect(await files.read(await findNewest(files), [ONE, TWO])).toEqual(["first", null])
    })

    it("knows a branch that doesn't exist", async () => {
      expect(await (await createFiles()).findNewestCommit("feature/cards")).toBeNull()
    })

    it("commits and reads more files than fit in one request", async () => {
      const files = await createFiles()

      const many = Object.fromEntries(
        Array.from({ length: 1100 }, (_, index) => [`${FOLDER}/linux/${index}.json`, `${index}`])
      )

      expect(await commit(files, many)).toEqual(saved)

      const newest = await findNewest(files)

      expect(await files.list(newest, `${FOLDER}/linux`)).toHaveLength(1100)
      expect(await files.read(newest, Object.keys(many))).toEqual(Object.values(many))
    })
  })
}
