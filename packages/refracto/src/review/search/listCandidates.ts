import { uniqBy } from "es-toolkit"
import type { SearchResult } from "../model.ts"
import type { Searchable } from "../source.ts"

/** Something that a search can find, with the words that people know it by. */
export interface Candidate {
  result: SearchResult
  name: string
  /** What else finds it, such as a branch. */
  details: readonly string[]
  /** Only its beginning finds it, because any few letters are somewhere in a commit's ID. */
  commitId: string | null
}

export function listCandidates(searchable: Omit<Searchable, "findStoryPicture">): Candidate[] {
  const { projects, teams, runs, components, stories } = searchable

  return [
    ...projects.map((found): Candidate => ({
      result: { kind: "projects", ...found },
      name: found.project.name,
      details: [found.project.repository ?? ""],
      commitId: null
    })),
    ...teams.map((team): Candidate => ({
      result: { kind: "teams", team },
      name: team.name ?? "",
      details: [],
      commitId: null
    })),
    ...listPullRequests(runs),
    ...uniqBy(runs, ({ id, commit }) => commit.id ?? id).map((run): Candidate => ({
      result: { kind: "commits", run },
      name: run.commit.title,
      // A branch with a pull request finds that instead.
      details: [run.author?.name ?? "", run.pullRequest ? "" : run.branch],
      commitId: run.commit.id
    })),
    ...components.map(({ id, kind, name, picture, storyCount }): Candidate => ({
      result: { kind: "components", component: { id, kind, name, picture, storyCount } },
      name,
      details: [],
      commitId: null
    })),
    ...stories.map((story): Candidate => ({
      result: { kind: "stories", story, picture: null },
      name: `${story.component.name} ${story.name}`,
      details: [],
      commitId: null
    }))
  ]
}

/** A pull request shows what its newest run does. */
function listPullRequests(runs: Searchable["runs"]): Candidate[] {
  return uniqBy(
    runs.flatMap((run) => (run.pullRequest ? [{ run, number: run.pullRequest.number }] : [])),
    ({ number }) => number
  ).map(({ run, number }) => ({
    result: { kind: "pullRequests", run },
    name: run.title,
    details: [`PR #${number}`, run.branch, run.author?.name ?? ""],
    commitId: run.commit.id
  }))
}
