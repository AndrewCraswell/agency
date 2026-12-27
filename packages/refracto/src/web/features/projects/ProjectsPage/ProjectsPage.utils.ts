import type { CompanyProjects, ProjectSummary } from "../../../../review/model.ts"
import { afterVerb, inSentence } from "../../../shared/format.ts"

/** Says what happened last in a project, such as "2 runs, newest 8 min ago". */
export function describeActivity(
  { waiting, newestRun, repository }: ProjectSummary,
  ageOf: (time: string) => string
): string {
  if (waiting) {
    const age = inSentence(ageOf(waiting.startedAt))

    return waiting.count === 1 ? `1 run, ${age}` : `${waiting.count} runs, newest ${age}`
  }

  if (newestRun) {
    return `${newestRun.outcome === "capturing" ? "Started" : "Last run"} ${afterVerb(ageOf(newestRun.startedAt))}`
  }

  return repository ? "Waiting for the pull request" : "No runs yet"
}

/** Keeps the projects with a name, a repository, or a folder that has this text. Leaves out companies without any. */
export function findProjects(companies: readonly CompanyProjects[], text: string): CompanyProjects[] {
  const wanted = text.trim().toLowerCase()

  return companies.flatMap((company) => {
    const projects = company.projects.filter(({ name, repository, folder }) =>
      [name, repository, folder].some((words) => words?.toLowerCase().includes(wanted))
    )

    return projects.length > 0 ? [{ ...company, projects }] : []
  })
}
