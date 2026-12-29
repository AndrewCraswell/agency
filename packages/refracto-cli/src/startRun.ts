import { CommandError } from "@better-apps/refracto/commandError"
import { runCommand } from "@better-apps/refracto/project/processes"
import { z } from "zod"
import { findRunId, missingRun, readProjectOfRun } from "./project/findRun.ts"
import { askAdmin, needPullRequest, notAllowedSchema, pullRequestSchema } from "./project/needPullRequest.ts"
import { askProject, missingProject, openDashboard, type DashboardProject } from "./project/openDashboard.ts"
import { searchRuns } from "./project/searchRuns.ts"
import { quoteName, repeatProject } from "./repeatOption.ts"
import { saveChange, type Changed } from "./saveChange.ts"
import type { ChangeView } from "./screens/drawChange.ts"
import { systemKeys } from "./signIn/keyStore.ts"
import { firstLine } from "./viewRun.ts"

const branchesSchema = z.array(z.object({ name: z.string(), title: z.string() }))

const startedSchema = z.object({ kind: z.literal("started"), runId: z.string() })

const againSchema = z.discriminatedUnion("kind", [startedSchema, notAllowedSchema])

const startSchema = z.discriminatedUnion("kind", [
  startedSchema,
  notAllowedSchema,
  z.object({
    kind: z.literal("needsTrigger"),
    pullRequest: z.object({ number: z.number(), url: z.string() }).nullable()
  }),
  z.object({ kind: z.literal("outdatedBranch"), mainBranch: z.string() })
])

interface StartFlags {
  json?: boolean | undefined
  /** The name or the ID of a project, if it isn't the one of this folder. */
  project?: string | undefined
}

/** Starts the workflow for a branch, or for the one that is checked out here. */
export async function startRun(typed: string | undefined, flags: StartFlags, keys = systemKeys): Promise<void> {
  const { json, project } = flags
  const branch = typed ?? (await readCurrentBranch(project))

  await saveChange({ json }, async () => {
    const dashboard = await openDashboard(project, keys)
    const place = repeatProject(project)

    const [branches, going] = await Promise.all([
      askProject(dashboard, `branches?${new URLSearchParams({ text: branch })}`, branchesSchema),
      searchRuns(dashboard, { limit: 1, branch, states: ["capturing"] })
    ])

    // The search has only the first few branches with this text, so only an empty one says that there is none.
    if (branches.length === 0) {
      throw new CommandError(`The repository has no branch ${branch}. Push it first.`, { code: "branchNotFound" })
    }

    if (going.runs.length > 0) {
      throw new CommandError(`${branch} has a run going already.`, {
        code: "runNotFinished",
        next: `refracto runs --branch ${quoteName(branch)}${place}`,
        nextReason: "See how it stands"
      })
    }

    const response = await dashboard.ask("runs", { method: "POST", body: { branch } })

    if (!response) {
      throw missingProject()
    }

    const id = needStarted(await dashboard.read(response, startSchema), branch, place)
    const title = firstLine(branches.find(({ name }) => name === branch)?.title ?? "")

    return describeStarted(dashboard, id, {
      title: `Started a run of ${firstLine(branch)}`,
      items: title === "" ? [] : [{ name: "Newest commit", detail: title }],
      next: [{ command: `refracto runs --branch ${quoteName(branch)}${place}`, reason: "See how it stands" }]
    })
  })
}

/** Opens a pull request, after which people can start runs by hand. */
export async function allowStarting({ json, project }: StartFlags, keys = systemKeys): Promise<void> {
  await saveChange({ json }, async () => {
    const dashboard = await openDashboard(project, keys)
    const response = await dashboard.ask("branches/pull-request", { method: "POST" })

    if (!response) {
      throw missingProject()
    }

    const { number, url } = needPullRequest(await dashboard.read(response, pullRequestSchema))
    const { id, name } = dashboard.project

    return {
      answer: { project: { id, name }, pullRequest: { number, url } },
      view: {
        title: "Opened a pull request that lets people start runs",
        items: [{ name: `#${number}`, detail: url }],
        next: []
      }
    }
  })
}

/** Starts a run again, such as one that stopped. */
export async function runAgain(run: string, { json, project }: StartFlags, keys = systemKeys): Promise<void> {
  await saveChange({ json }, async () => {
    const dashboard = await openDashboard(project ?? readProjectOfRun(run), keys)
    const old = await findRunId(dashboard, run)
    const response = await dashboard.ask(`runs/${encodeURIComponent(old)}/again`, { method: "POST" })

    if (!response) {
      throw missingRun(run)
    }

    const result = await dashboard.read(response, againSchema)

    if (result.kind === "notAllowed") {
      throw askAdmin(result)
    }

    return describeStarted(dashboard, result.runId, {
      title: "Started the run again",
      items: [],
      next: [{ command: `refracto runs --state capturing${repeatProject(project)}`, reason: "See how it stands" }]
    })
  })
}

function needStarted(result: z.infer<typeof startSchema>, branch: string, place: string): string {
  switch (result.kind) {
    case "started":
      return result.runId
    case "notAllowed":
      throw askAdmin(result)
    case "outdatedBranch":
      throw new CommandError(`${branch} has an older workflow. Merge ${result.mainBranch} into it first.`, {
        code: "notStarted"
      })
    case "needsTrigger":
      if (result.pullRequest) {
        const { number, url } = result.pullRequest

        throw new CommandError(`You can start runs once #${number} is merged: ${url}`, { code: "notStarted" })
      }

      throw new CommandError("Refracto's workflow can't be started by hand yet.", {
        code: "notStarted",
        next: `refracto runs start --set-up${place}`,
        nextReason: "Open a pull request that changes this"
      })
  }
}

/** The README explains every field. */
function describeStarted({ project, address }: DashboardProject, id: string, view: ChangeView): Changed<object> {
  const page = `${address}/runs/${id}`

  return {
    answer: { project: { id: project.id, name: project.name }, run: { id, address: page } },
    view: { ...view, items: [...view.items, { name: "Address", detail: page }] }
  }
}

/** The branch of this folder says nothing about another project. */
async function readCurrentBranch(project = process.env.REFRACTO_PROJECT || undefined): Promise<string> {
  const { output } =
    project === undefined ? await runCommand("git", ["branch", "--show-current"], process.cwd()) : { output: "" }

  const branch = output.trim()

  if (branch === "") {
    throw new CommandError("Name the branch to start a run for.", {
      code: "valueNeeded",
      next: "refracto runs start --help"
    })
  }

  return branch
}
