import { z } from "zod"
import { applyFiles, listNames } from "./memoryBranchFiles.ts"

const START = "commit-start"

const treeSchema = z.object({
  base_tree: z.string(),
  tree: z.array(z.object({ path: z.string(), content: z.string().optional() }))
})

const commitSchema = z.object({ message: z.string(), tree: z.string(), parents: z.tuple([z.string()]) })
const moveSchema = z.object({ sha: z.string(), force: z.literal(false) })
const questionSchema = z.object({ variables: z.record(z.string(), z.string()) })

interface GitRequest {
  method: string
  /** Starts after the repository's name, such as `git/ref/heads/main`, or is `/graphql`. */
  path: string
  body: string
}

interface GitAnswer {
  status: number
  body: string
}

interface GitCommit {
  tree: string
  parent: string | null
  message: string
}

/**
 * Stands in for the part of GitHub that keeps files. Each branch starts with a commit that has no files. Texts with more
 * than `mostCharacters` are cut off in a list of files, and folders after `mostNames`, as GitHub does.
 */
export function fakeGit(branches: readonly string[], { mostCharacters = 500_000, mostNames = 100_000 } = {}) {
  const trees = new Map<string, ReadonlyMap<string, string>>([["tree-start", new Map()]])
  const commits = new Map<string, GitCommit>([[START, { tree: "tree-start", parent: null, message: "Start" }]])
  const newest = new Map(branches.map((branch) => [branch, START]))
  /** Every commit that a branch moved to. */
  const saved: { branch: string; message: string; files: ReadonlyMap<string, string> }[] = []
  const filesOf = (commit: string) => trees.get(commits.get(commit)?.tree ?? "")
  const notFound = () => answerWith(404, { message: "Not Found" })

  function addTree(body: string): GitAnswer {
    const { base_tree: base, tree } = treeSchema.parse(JSON.parse(body))
    const before = trees.get(base)

    if (!before || tree.some(({ path, content }) => content === undefined && !before.has(path))) {
      return answerWith(422, { message: "GitRPC::BadObjectState" })
    }

    const sha = `tree-${trees.size}`
    trees.set(sha, applyFiles(before, new Map(tree.map(({ path, content }) => [path, content ?? null]))))

    return answerWith(201, { sha })
  }

  function addCommit(body: string): GitAnswer {
    const { message, tree, parents } = commitSchema.parse(JSON.parse(body))
    const sha = `commit-${commits.size}`
    commits.set(sha, { tree, parent: parents[0], message })

    return answerWith(201, { sha })
  }

  function moveBranch(branch: string, body: string): GitAnswer {
    const { sha } = moveSchema.parse(JSON.parse(body))
    const { parent = null, message = "" } = commits.get(sha) ?? {}

    if (parent !== newest.get(branch)) {
      return answerWith(422, { message: "Update is not a fast forward" })
    }

    newest.set(branch, sha)
    saved.push({ branch, message, files: filesOf(sha)! })

    return answerWith(200, { object: { sha } })
  }

  function readTexts(body: string): GitAnswer {
    const { owner: _, name: __, commit = "", ...expressions } = questionSchema.parse(JSON.parse(body)).variables
    const files = filesOf(commit)

    const found = Object.entries(expressions).map(([key, expression]) => {
      const text = files?.get(expression.slice(commit.length + 1))

      return [
        key,
        text === undefined ? null : { text: text.slice(0, mostCharacters), isTruncated: text.length > mostCharacters }
      ] as const
    })

    return answerWith(200, {
      data: { repository: { commit: files ? { id: commit } : null, ...Object.fromEntries(found) } }
    })
  }

  /** Returns null for a request about something else. */
  function answer({ method, path, body }: GitRequest): GitAnswer | null {
    const [address = "", query] = path.split("?")
    const decoded = decodeURIComponent(address)

    const [, kind, rest = ""] =
      /^(git\/ref\/heads|git\/refs\/heads|git\/trees|git\/commits|contents)\/(.+)$/.exec(decoded) ?? []

    switch (`${method} ${kind ?? decoded}`) {
      case "POST /graphql":
        return readTexts(body)
      case "POST git/trees":
        return addTree(body)
      case "POST git/commits":
        return addCommit(body)
      case "PATCH git/refs/heads":
        return moveBranch(rest, body)
      case "GET git/ref/heads": {
        const sha = newest.get(rest)

        return sha === undefined ? notFound() : answerWith(200, { object: { sha } })
      }

      case "GET git/commits": {
        const commit = commits.get(rest)

        return commit ? answerWith(200, { tree: { sha: commit.tree } }) : notFound()
      }

      case "GET git/trees": {
        const [commit = "", folder = ""] = rest.split(":")
        const names = listNames([...(filesOf(commit)?.keys() ?? [])], folder)

        return names.length > 0
          ? answerWith(200, {
              truncated: names.length > mostNames,
              tree: names
                .toSorted()
                .slice(0, mostNames)
                .map((name) => ({ path: name }))
            })
          : notFound()
      }

      case "GET contents": {
        const text = filesOf(new URLSearchParams(query).get("ref") ?? "")?.get(rest)

        return text === undefined ? notFound() : { status: 200, body: text }
      }

      default:
        return null
    }
  }

  return { answer, saved }
}

const answerWith = <Body extends object>(status: number, body: Body): GitAnswer => ({
  status,
  body: JSON.stringify(body)
})
