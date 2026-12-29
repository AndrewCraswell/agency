import { z } from "zod"
import type { BranchFiles } from "../../contracts/branchFiles.ts"
import { checkAnswer, describeAnswer, githubApi, type GithubApiOptions } from "./api.ts"

const NOT_FOUND = 404

/** GitHub's answers when the file isn't the one that the change started from. */
const CONFLICTS = new Set([409, 422])

const savedSchema = z.object({ commit: z.object({ sha: z.string() }) })
const folderSchema = z.array(z.object({ name: z.string(), sha: z.string() }))

const refSchema = z.object({ object: z.object({ sha: z.string() }) })

const encodePath = (path: string) =>
  path
    .split("/")
    .flatMap((part) => (part ? [encodeURIComponent(part)] : []))
    .join("/")

const addressOf = (path: string) => `contents/${encodePath(path)}`

/** Reads and commits files through GitHub. A file's version is the hash that git gives its content. */
export function githubBranchFiles(options: GithubApiOptions): BranchFiles {
  const send = githubApi(options)

  return {
    async list(branch, folder) {
      const response = await send(`${addressOf(folder)}?ref=${encodeURIComponent(branch)}`)

      if (response.status === NOT_FOUND) {
        return []
      }

      await checkAnswer(response)

      return folderSchema
        .parse(await response.json())
        .map(({ name, sha }) => ({ path: `${folder}/${name}`, version: sha }))
    },
    async read({ version }) {
      // A folder's list leaves out the content, and this way there is no limit of 1 MB.
      const response = await send(`git/blobs/${version}`, { accept: "application/vnd.github.raw+json" })
      await checkAnswer(response)

      return response.text()
    },
    async findNewestCommit(branch) {
      const response = await send(`git/ref/heads/${encodePath(branch)}`)

      if (response.status === NOT_FOUND) {
        return null
      }

      await checkAnswer(response)

      return refSchema.parse(await response.json()).object.sha
    },
    async commit({ branch, path, text, message, replaces }) {
      const response = await send(addressOf(path), {
        method: "PUT",
        body: JSON.stringify({
          message,
          content: Buffer.from(text).toString("base64"),
          branch,
          ...(replaces !== null && { sha: replaces })
        })
      })

      if (CONFLICTS.has(response.status)) {
        return { isSaved: false, reason: await describeAnswer(response) }
      }

      await checkAnswer(response)

      return { isSaved: true, commit: savedSchema.parse(await response.json()).commit.sha }
    }
  }
}
