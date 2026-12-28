import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import { z } from "zod"
import { findTextStream, print, printJson } from "./output.ts"
import { askProject, openDashboard } from "./project/openDashboard.ts"
import { repeatOption, repeatProject } from "./repeatOption.ts"
import { drawProblems } from "./screens/drawProblems.ts"
import { systemKeys, type KeyStore } from "./signIn/keyStore.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { firstLine } from "./viewRun.ts"
import { whileAsking } from "./whileAsking.ts"

const issueSchema = z.object({
  storyId: z.string(),
  file: z.string().nullable(),
  rule: z.string(),
  html: z.string(),
  /** Such as "3.79:1". */
  result: z.string().nullable()
})

const overviewSchema = z.object({
  problems: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      level: z.string(),
      standard: z.string(),
      need: z.string(),
      url: z.string(),
      issues: z.array(issueSchema)
    })
  ),
  stopped: z.object({ count: z.number(), runId: z.string(), runTitle: z.string(), changeId: z.string() }).nullable()
})

type Overview = z.infer<typeof overviewSchema>

export interface AccessibilityFlags {
  json?: boolean
  project?: string | undefined
  /** Only what breaks this rule, with every element. */
  rule?: string | undefined
}

/** Lists the accessibility issues that are open on the main branch of a project in the dashboard. */
export async function listProblems(flags: AccessibilityFlags, keys: KeyStore = systemKeys): Promise<void> {
  const { json = false, project, rule } = flags
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function find() {
    const dashboard = await openDashboard(project, keys)

    return { dashboard, overview: await askProject(dashboard, "accessibility", overviewSchema) }
  }

  const { dashboard, overview } = await whileAsking("Getting the accessibility issues", terminal, output, find())
  const { stopped } = overview
  const problems = rule === undefined ? overview.problems : [findProblem(overview, rule, repeatProject(project))]

  if (json) {
    printJson({
      project: { id: dashboard.project.id, name: dashboard.project.name },
      problems: problems.map(({ id, title, level, standard, need, url, issues }) => ({
        rule: id,
        title,
        level: level.toLowerCase(),
        standard,
        need,
        helpUrl: url || null,
        places: issues.map(({ storyId, file, html, result }) => ({
          story: storyId,
          file,
          elements: html.split("\n"),
          result
        }))
      })),
      waiting: stopped && { count: stopped.count, run: stopped.runId, story: stopped.changeId }
    })

    return
  }

  const [first] = problems
  const place = repeatProject(project)

  const view = {
    project: firstLine(dashboard.project.name),
    showsEveryPlace: rule !== undefined,
    waiting:
      stopped && rule === undefined
        ? `${plural(stopped.count, "new issue")} in “${firstLine(stopped.runTitle)}” ${stopped.count === 1 ? "waits" : "wait"} for a review.`
        : "",
    problems: problems.map(({ id, title, level, standard, need, issues }) => ({
      rule: firstLine(id),
      title: firstLine(title),
      impact: level.toLowerCase(),
      standard: firstLine(standard),
      need: firstLine(need),
      places: issues.map(({ storyId, html, result }) => ({
        story: firstLine(storyId),
        html: firstLine(html),
        result: firstLine(result ?? "")
      }))
    })),
    next: [
      ...(first && rule === undefined
        ? [{ command: `refracto accessibility --rule ${first.id}${place}`, reason: "" }]
        : []),
      ...(stopped && rule === undefined
        ? [
            {
              command: `refracto accessibility ${stopped.changeId}${repeatOption("run", stopped.runId)}${place}`,
              reason: ""
            }
          ]
        : [])
    ]
  }

  print(drawProblems(view, terminal))
}

function findProblem({ problems }: Overview, rule: string, place: string): Overview["problems"][number] {
  const problem = problems.find(({ id }) => id === rule)

  if (!problem) {
    const [closest] = findClosestNames(
      rule,
      problems.map(({ id }) => id)
    )

    throw new CommandError(`No story breaks the rule ${rule}.${closest ? ` Did you mean ${closest}?` : ""}`, {
      code: "invalidOption",
      next: `refracto accessibility${place}`
    })
  }

  return problem
}
