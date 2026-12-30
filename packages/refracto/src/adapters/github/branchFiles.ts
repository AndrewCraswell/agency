import { z } from "zod"
import type { BranchCommit, BranchFile, BranchFiles } from "../../contracts/branchFiles.ts"
import { checkAnswer, describeAnswer, githubApi, type GithubApiOptions } from "./api.ts"
import { encodePath, readTexts } from "./readTexts.ts"

const NOT_FOUND = 404

/** GitHub's answers when the branch has a newer commit, or when a rule protects it. */
const REFUSED = new Set([409, 422])

/** GitHub is slow with a request that has many or large files, and stops it after a while. */
const MOST_FILES = 500
const MOST_CHARACTERS = 1_000_000

const refSchema = z.object({ object: z.object({ sha: z.string() }) })
const createdSchema = z.object({ sha: z.string() })
const commitSchema = z.object({ tree: createdSchema })
const folderSchema = z.object({ truncated: z.boolean(), tree: z.array(z.object({ path: z.string() })) })

/** Reads and commits files through GitHub. */
export function githubBranchFiles(options: GithubApiOptions): BranchFiles {
  const send = githubApi(options)

  async function create<Body extends object>(path: string, body: Body): Promise<string> {
    const response = await send(path, { method: "POST", body: JSON.stringify(body) })
    await checkAnswer(response)

    return createdSchema.parse(await response.json()).sha
  }

  /** Sends the files in groups. Nobody sees any of them before the branch moves to the commit. */
  async function createTree({ parent, files }: BranchCommit): Promise<string> {
    const response = await send(`git/commits/${parent}`)
    await checkAnswer(response)
    let { sha } = commitSchema.parse(await response.json()).tree

    for await (const group of groupFiles(files)) {
      sha = await create("git/trees", {
        base_tree: sha,
        tree: group.map(([path, content]) => ({
          path,
          mode: "100644",
          type: "blob",
          ...(content === null ? { sha: null } : { content })
        }))
      })
    }

    return sha
  }

  return {
    async findNewestCommit(branch) {
      const response = await send(`git/ref/heads/${encodePath(branch)}`)

      if (response.status === NOT_FOUND) {
        return null
      }

      await checkAnswer(response)

      return refSchema.parse(await response.json()).object.sha
    },
    async list(commit, folder) {
      const response = await send(`git/trees/${commit}:${encodePath(folder)}`)

      if (response.status === NOT_FOUND) {
        return []
      }

      await checkAnswer(response)

      const { truncated, tree } = folderSchema.parse(await response.json())

      // Everything that the missing files have would count as never approved. GitHub has no way to ask for the rest.
      if (truncated) {
        throw new Error(`GitHub didn't send all the files in ${folder}, because there are too many.`)
      }

      return tree.map(({ path }) => path)
    },
    read: (commit, paths) => readTexts(options, commit, paths),
    async commit(change) {
      const { branch, parent, describe } = change
      const tree = await createTree(change)
      const commit = await create("git/commits", { message: describe(), tree, parents: [parent] })

      const response = await send(`git/refs/heads/${encodePath(branch)}`, {
        method: "PATCH",
        body: JSON.stringify({ sha: commit, force: false })
      })

      if (REFUSED.has(response.status)) {
        return { isSaved: false, reason: await describeAnswer(response) }
      }

      await checkAnswer(response)

      return { isSaved: true, commit }
    }
  }
}

async function* groupFiles(files: BranchCommit["files"]): AsyncIterable<readonly BranchFile[]> {
  let group: BranchFile[] = []
  let characters = 0

  for await (const file of files) {
    const [path, text] = file
    const added = path.length + (text?.length ?? 0)

    if (group.length === MOST_FILES || (group.length > 0 && characters + added > MOST_CHARACTERS)) {
      yield group
      group = []
      characters = 0
    }

    group.push(file)
    characters += added
  }

  if (group.length > 0) {
    yield group
  }
}
