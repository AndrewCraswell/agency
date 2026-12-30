import { chunk, limitAsync } from "es-toolkit"
import { z } from "zod"
import { checkAnswer, githubApi, type GithubApiOptions, githubRequest } from "./api.ts"

/** GitHub stops a question that takes it more than ten seconds. */
const FILES_AT_ONCE = 100

/** A Cloudflare Worker keeps six connections open at once, and other parts of a page need some too. */
const QUESTIONS_AT_ONCE = 4

const textsSchema = z.object({
  data: z.object({
    repository: z.record(
      z.string(),
      z.object({ text: z.string().nullish(), isTruncated: z.boolean().nullish() }).nullable()
    )
  }),
  errors: z.undefined().optional()
})

/** The newest commit of the main branch, which an empty repository doesn't have. */
export const HEAD = "HEAD"

/** Encodes each part of a path for GitHub's addresses, and leaves the slashes. */
export const encodePath = (path: string): string =>
  path
    .split("/")
    .flatMap((part) => (part ? [encodeURIComponent(part)] : []))
    .join("/")

/**
 * Reads the text of files at a commit, in the order of their paths. Has null for one that is missing or isn't text. One
 * question gets many files, because reading them one by one takes a request for each.
 */
export async function readTexts(
  options: GithubApiOptions,
  commit: string,
  paths: readonly string[]
): Promise<(string | null)[]> {
  const read = limitAsync((some: readonly string[]) => readSome(options, commit, some), QUESTIONS_AT_ONCE)

  return (await Promise.all(chunk(paths, FILES_AT_ONCE).map(read))).flat()
}

async function readSome(
  options: GithubApiOptions,
  commit: string,
  paths: readonly string[]
): Promise<(string | null)[]> {
  const { repository } = options
  const [owner, name] = repository.split("/")
  const expressions = paths.map((path, index) => [`path${index}`, `${commit}:${path}`] as const)

  const query = `query($owner: String!, $name: String!, $commit: String!, ${expressions.map(([key]) => `$${key}: String!`).join(", ")}) {
    repository(owner: $owner, name: $name) {
      commit: object(expression: $commit) { id }
      ${expressions.map(([key]) => `${key}: object(expression: $${key}) { ... on Blob { text isTruncated } }`).join("\n")}
    }
  }`

  const response = await githubRequest(options)("/graphql", {
    method: "POST",
    body: JSON.stringify({ query, variables: { owner, name, commit, ...Object.fromEntries(expressions) } })
  })

  await checkAnswer(response)

  const answer = textsSchema.safeParse(await response.json())

  // GitHub leaves out a file when something went wrong, or when it doesn't know a new commit yet. Neither may look like a
  // file that doesn't exist, because an approval would then replace it.
  if (!answer.success || (!answer.data.data.repository.commit && commit !== HEAD)) {
    throw new Error(`GitHub didn't send the files of ${repository}.`)
  }

  const found = answer.data.data.repository

  return Promise.all(
    paths.map(async (path, index) => {
      const file = found[`path${index}`]

      return file?.isTruncated ? readLarge(options, commit, path) : (file?.text ?? null)
    })
  )
}

/** GitHub cuts off a large file, unless someone asks for that one only. */
async function readLarge(options: GithubApiOptions, commit: string, path: string): Promise<string> {
  const response = await githubApi(options)(`contents/${encodePath(path)}?ref=${encodeURIComponent(commit)}`, {
    accept: "application/vnd.github.raw+json"
  })

  await checkAnswer(response)

  return response.text()
}
