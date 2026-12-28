import { CommandError } from "@better-apps/refracto/commandError"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import { z } from "zod"
import { checkAccess } from "../signIn/account.ts"
import { askAs } from "../signIn/askAs.ts"
import { nameDashboard, readAnswer, type DashboardQuestion } from "../signIn/askDashboard.ts"
import { systemKeys, type KeyStore } from "../signIn/keyStore.ts"
import { readSignIn, type SavedSignIn } from "../signIn/savedSignIn.ts"
import { findProject, listProjects, type FoundProject } from "./findProject.ts"

const TIMEOUT_MS = 15_000

/** Reading many runs or a large picture takes the dashboard a while. */
const DATA_TIMEOUT_MS = 30_000

/** Leave it out to read something. */
export type ProjectQuestion = Pick<DashboardQuestion, "body" | "method">

/** A project in the dashboard, and the way to ask about it as the person who is signed in. */
export interface DashboardProject {
  project: FoundProject
  /** Where people find it, such as `https://app.refracto.dev/projects/k3v9x2m7q4w8r1t6y5z0`. */
  address: string
  /** Asks below the project's own address. Returns null when there is nothing. */
  ask(this: void, path: string, question?: ProjectQuestion): Promise<Response | null>
  read<Answer>(this: void, response: Response, schema: z.ZodType<Answer>): Promise<Answer>
}

/**
 * Opens the project of this folder, or the one with this name or ID. Fails when nobody is signed in, or when there is no
 * such project.
 */
export async function openDashboard(
  name = process.env.REFRACTO_PROJECT || undefined,
  keys: KeyStore = systemKeys
): Promise<DashboardProject> {
  const signIn = await readSignIn(keys)

  if (!signIn) {
    throw new CommandError("Sign in to see the runs in the dashboard.", {
      code: "signInNeeded",
      next: "refracto login",
      nextReason: "Sign in with your browser"
    })
  }

  const project = name === undefined ? await findHere(signIn) : await findNamed(signIn, name)
  const place = `/projects/${project.id}`

  return {
    project,
    address: signIn.address + place,
    async ask(path, question) {
      const response = await askAs(signIn, `${place}/api/${path}`, { ...question, timeoutMs: DATA_TIMEOUT_MS }, keys)

      if (response.status === 404) {
        return null
      }

      await checkAccess(signIn, response)

      return response
    },
    read: (response, schema) => readAnswer(response, schema, signIn.address)
  }
}

/** Asks for something that every project has. */
export async function askProject<Answer>(
  { ask, read }: DashboardProject,
  path: string,
  schema: z.ZodType<Answer>
): Promise<Answer> {
  const response = await ask(path)

  if (!response) {
    throw missingProject()
  }

  return read(response, schema)
}

export const missingProject = () =>
  new CommandError("You can't open this project anymore, or it's gone.", { code: "projectNotFound" })

/** Reads pictures from the dashboard, each one when someone needs it. */
export function picturesIn({ ask }: DashboardProject): BlobStore {
  return {
    name: "the dashboard",
    async read(hash) {
      const response = await ask(`pictures/${hash}`)

      return response && new Uint8Array(await response.arrayBuffer())
    },
    write: () => Promise.reject(new Error("Only a run can add pictures to the dashboard."))
  }
}

async function findHere(signIn: SavedSignIn): Promise<FoundProject> {
  const project = await findProject(signIn, process.cwd(), TIMEOUT_MS)

  if (!project) {
    throw new CommandError(
      `This folder has no project at ${nameDashboard(signIn.address)} that you can open. To use another one, add --project with its name.`,
      { code: "projectNotFound" }
    )
  }

  return project
}

async function findNamed(signIn: SavedSignIn, name: string): Promise<FoundProject> {
  const wanted = name.toLowerCase()
  const listed = await listProjects(signIn, new URLSearchParams({ text: name }), TIMEOUT_MS)
  const found = listed.filter((project) => project.name.toLowerCase() === wanted || project.id === name)
  const [first] = found

  if (found.length > 1) {
    const names = found.map(
      ({ id, organization, folder }) => `${id}  ${[organization, folder].filter(Boolean).join(", ")}`
    )

    throw new CommandError(`Several projects are called ${name}. Use the ID of one:\n${names.join("\n")}`, {
      code: "projectNotFound"
    })
  }

  const project = first ?? (await findById(signIn, name))

  if (!project) {
    throw new CommandError(`You can't open a project called ${name}, or there is none.`, { code: "projectNotFound" })
  }

  return project
}

/** The search only knows names. */
async function findById(signIn: SavedSignIn, id: string): Promise<FoundProject | null> {
  if (!/^[a-z\d]{1,20}$/.test(id)) {
    return null
  }

  const response = await askAs(signIn, `/projects/${id}/api/project`, { timeoutMs: TIMEOUT_MS })

  if (!response.ok) {
    return null
  }

  const { name } = await readAnswer(response, z.object({ name: z.string() }), signIn.address)

  return { id, name, folder: null, organization: null }
}
