import { z } from "zod"
import { findProject, type FoundProject } from "./project/findProject.ts"
import { drawHome, type HomeRun, type HomeView } from "./screens/drawHome.ts"
import { readAccount } from "./signIn/account.ts"
import { askAs } from "./signIn/askAs.ts"
import { readAnswer } from "./signIn/askDashboard.ts"
import { systemKeys } from "./signIn/keyStore.ts"
import { readSignIn, type SavedSignIn } from "./signIn/savedSignIn.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { describeAge, firstLine } from "./viewRun.ts"

/** Someone who only typed `refracto` doesn't wait long. */
const TIMEOUT_MS = 5000

const runsSchema = z.array(
  z.object({
    title: z.string(),
    branch: z.string(),
    pullRequest: z.object({ number: z.number() }).nullable(),
    author: z.object({ name: z.string() }).nullable(),
    outcome: z.string(),
    startedAt: z.string()
  })
)

type DashboardRun = z.infer<typeof runsSchema>[number]

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/**
 * Shows what waits in this folder's project. Returns null for a file or another program, for someone who isn't signed in, and
 * wherever there is no project or no answer. The list of commands helps more there.
 */
export async function openHome(
  output: Parameters<typeof readTerminal>[0],
  parts: typeof PARTS = PARTS
): Promise<string | null> {
  if (!output.isTTY) {
    return null
  }

  const view = await readHome(parts).catch(() => null)

  return view && drawHome(view, await readTerminal(output))
}

async function readHome({ keys, now }: typeof PARTS): Promise<HomeView | null> {
  const signIn = await readSignIn(keys)

  if (!signIn) {
    return null
  }

  const [account, found] = await Promise.all([readAccount(signIn, { timeoutMs: TIMEOUT_MS }), findWithRuns(signIn)])

  if (!found) {
    return null
  }

  const { project, runs } = found

  const describe = (outcome: string) =>
    runs.flatMap((run) => (run.outcome === outcome ? [describeRun(run, now())] : []))

  return {
    project: firstLine(project.name),
    person: firstLine(project.organization === null ? account.name : `${account.name}, ${project.organization}`),
    waiting: describe("review"),
    capturing: describe("capturing"),
    hasRuns: runs.length > 0,
    address: `${signIn.address}/projects/${project.id}/runs`
  }
}

async function findWithRuns(
  signIn: SavedSignIn
): Promise<{ project: FoundProject; runs: readonly DashboardRun[] } | null> {
  const project = await findProject(signIn, process.cwd(), TIMEOUT_MS)

  if (!project) {
    return null
  }

  const { address } = signIn
  const path = `/projects/${project.id}/api/runs`
  const response = await askAs(signIn, path, { timeoutMs: TIMEOUT_MS })

  return { project, runs: await readAnswer(response, runsSchema, address) }
}

function describeRun({ title, branch, pullRequest, author, startedAt }: DashboardRun, now: Date): HomeRun {
  return {
    name: pullRequest ? `#${pullRequest.number}` : firstLine(branch),
    title: firstLine(title),
    author: firstLine(author?.name ?? ""),
    age: describeAge(startedAt, now)
  }
}
