import type { SearchResult } from "../../../../../review/model.ts"

/** The line that people read first. */
export function nameResult(result: SearchResult): string {
  switch (result.kind) {
    case "projects":
      return result.project.name
    case "teams":
      return result.team.name ?? ""
    case "pullRequests":
      return result.run.title
    case "commits":
      return result.run.commit.title
    case "components":
      return result.component.name
    case "stories":
      return `${result.story.component.name} ${result.story.name}`
  }
}
