import { describe, expect, it } from "vite-plus/test"
import type { BranchFile, BranchFiles } from "../contracts/branchFiles.ts"

const FOLDER = "apps/my shop/.refracto/baselines"

const change = {
  branch: "feature/buttons",
  path: `${FOLDER}/one.json`,
  text: "first",
  message: "Approve",
  replaces: null
}

const saved = { isSaved: true, commit: expect.stringMatching(/\w/) }

async function findFile(files: BranchFiles, path = change.path): Promise<BranchFile> {
  const listed = await files.list(change.branch, FOLDER)

  return listed.find((file) => file.path === path)!
}

/**
 * Checks the promises that every host's branch files make. Each call of `createFiles` returns a repository without the
 * folder that the tests write to.
 */
export function testBranchFiles(name: string, createFiles: () => Promise<BranchFiles>): void {
  describe(`${name} as branch files`, () => {
    it("lists and reads what was committed to a branch", async () => {
      const files = await createFiles()

      expect(await files.list(change.branch, FOLDER)).toEqual([])

      expect(await files.commit({ ...change, text: "Größe ✓" })).toEqual(saved)
      await files.commit({ ...change, path: `${FOLDER}/two.json`, text: "second" })

      const listed = await files.list(change.branch, FOLDER)

      expect(listed.map(({ path }) => path).toSorted()).toEqual([`${FOLDER}/one.json`, `${FOLDER}/two.json`])
      expect(await files.read(await findFile(files))).toBe("Größe ✓")
      expect(await files.list("feature/cards", FOLDER)).toEqual([])
    })

    it("replaces a file only while it has the version that the change started from", async () => {
      const files = await createFiles()
      await files.commit(change)
      const { version } = await findFile(files)

      expect(await files.commit({ ...change, text: "second", replaces: version })).toEqual(saved)

      for (const replaces of [version, null]) {
        expect(await files.commit({ ...change, text: "too late", replaces })).toEqual({
          isSaved: false,
          reason: expect.stringMatching(/\w/)
        })
      }

      expect(await files.read(await findFile(files))).toBe("second")
    })

    it("finds the newest commit of a branch", async () => {
      const files = await createFiles()

      expect(await files.findNewestCommit(change.branch)).toBeNull()

      const first = await files.commit(change)
      expect(first).toEqual({ isSaved: true, commit: await files.findNewestCommit(change.branch) })

      await files.commit({ ...change, path: `${FOLDER}/two.json` })
      expect(first).not.toEqual({ isSaved: true, commit: await files.findNewestCommit(change.branch) })
      expect(await files.findNewestCommit("feature/cards")).toBeNull()
    })

    it("still reads the version that it listed after the file has changed", async () => {
      const files = await createFiles()
      await files.commit(change)
      const before = await findFile(files)
      await files.commit({ ...change, text: "second", replaces: before.version })

      expect(await files.read(before)).toBe("first")
    })
  })
}
