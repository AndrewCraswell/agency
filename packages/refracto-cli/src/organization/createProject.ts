import { CommandError } from "@better-apps/refracto/commandError"
import { readProjectFolder } from "@better-apps/refracto/project/processes"
import { z } from "zod"
import { openAccount, type DashboardAccount } from "../project/openAccount.ts"
import { readRemotes } from "../project/readRemotes.ts"
import { quoteName } from "../repeatOption.ts"
import { saveChange } from "../saveChange.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { firstLine } from "../viewRun.ts"
import { findTeams } from "./openOrganization.ts"
import type { JsonFlag } from "./projects.ts"

const optionsSchema = z.object({
  organizations: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      canCreate: z.boolean(),
      teams: z.array(z.object({ id: z.string(), name: z.string() }))
    })
  )
})

const storybooksSchema = z.array(
  z.object({
    folder: z.string(),
    name: z.string(),
    /** The project that already shows it. */
    project: z.object({ id: z.string(), name: z.string() }).nullable()
  })
)

type Storybook = z.infer<typeof storybooksSchema>[number]

interface CreateFlags extends JsonFlag {
  name?: string | undefined
  /** Such as `contoso/shop`, if it isn't the one of this folder. */
  repository?: string | undefined
  /** The Storybook's folder in the repository. */
  folder?: string | undefined
  organization?: string | undefined
  /** The names of teams, with commas in between. */
  teams?: string | undefined
  openTo?: "everyone" | "teams" | undefined
}

/** Creates a project for the Storybook of this folder, or for another one. */
export async function createProject(flags: CreateFlags, keys = systemKeys): Promise<void> {
  const { json, teams, openTo } = flags

  // Nobody should open a private project to everyone by accident.
  if (teams === undefined && openTo !== "everyone") {
    throw new CommandError("Choose who can open the project: --teams with the names of teams, or --open-to everyone.", {
      code: "choiceNeeded"
    })
  }

  await saveChange({ json }, async () => {
    const account = await openAccount(keys)
    const organization = await findOrganization(account, flags.organization)
    const { repository, place } = await findRepository(flags.repository)

    const storybooks = await account.read(
      `/api/repositories/${encodeURIComponent(repository)}/storybooks`,
      storybooksSchema
    )

    const storybook = chooseStorybook(storybooks, { folder: flags.folder, place, repository })

    if (storybook.project) {
      throw new CommandError(
        `This Storybook has a project already. It's called ${firstLine(storybook.project.name)}.`,
        {
          code: "invalidOption",
          next: `refracto projects show ${storybook.project.id}`
        }
      )
    }

    const name = flags.name?.trim() || storybook.name

    const response = await account.ask("/api/projects", {
      method: "POST",
      body: {
        organizationId: organization.id,
        repository,
        folder: storybook.folder,
        name,
        teamIds: teams === undefined ? [] : findTeams(organization.teams, teams).map(({ id }) => id),
        isOpenToEveryone: openTo === "everyone"
      }
    })

    const { projectId: id } = z.object({ projectId: z.string() }).parse(await response.json())
    const address = `${account.address}/projects/${id}`

    return {
      answer: { project: { id, name, repository, folder: storybook.folder || null, address } },
      view: {
        title: `Created ${firstLine(name)}`,
        items: [{ name: "Address", detail: address }],
        next: [{ command: `refracto projects setup ${id}`, reason: "Open a pull request with the workflow" }]
      }
    }
  })
}

async function findOrganization({ read }: DashboardAccount, name: string | undefined) {
  const { organizations } = await read("/api/new-project", optionsSchema)
  const possible = organizations.filter(({ canCreate }) => canCreate)
  const wanted = name?.toLowerCase()

  const found =
    wanted === undefined ? possible : possible.filter((one) => one.name.toLowerCase() === wanted || one.id === name)

  const [first] = found

  if (!first) {
    throw new CommandError(
      name === undefined
        ? "You aren't in an organization where you can create projects."
        : `You can't create projects in an organization called ${name}, or there is none.`,
      { code: "notAllowed" }
    )
  }

  if (found.length > 1) {
    const list = found.map((one) => `${one.id}  ${firstLine(one.name)}`).join("\n")

    throw new CommandError(`Choose the organization with --organization:\n${list}`, { code: "choiceNeeded" })
  }

  return first
}

/** Finds the repository of this folder, and where in it someone is. */
async function findRepository(name: string | undefined): Promise<{ repository: string; place: string | null }> {
  if (name !== undefined) {
    return { repository: name, place: null }
  }

  const [[remote], place] = await Promise.all([readRemotes(process.cwd()), readProjectFolder(process.cwd())])

  if (!remote) {
    throw new CommandError(
      "This folder isn't in a repository with an address. Name one with --repository, such as contoso/shop.",
      {
        code: "repositoryNeeded"
      }
    )
  }

  return { repository: remote.path, place }
}

/** Takes the Storybook that someone named, or the one around this folder, or the only one. */
function chooseStorybook(
  storybooks: readonly Storybook[],
  { folder, place, repository }: { folder: string | undefined; place: string | null; repository: string }
): Storybook {
  const named = folder
    ?.replace(/^\.?\//, "")
    .replace(/\/$/, "")
    .replace(/^\.$/, "")

  if (named !== undefined) {
    // A Storybook can be new, or on another branch.
    return (
      storybooks.find((storybook) => storybook.folder === named) ?? {
        folder: named,
        name: named.split("/").at(-1) || (repository.split("/").at(-1) ?? repository),
        project: null
      }
    )
  }

  const around = storybooks
    .filter((storybook) => place !== null && storybook.folder !== "" && place.startsWith(`${storybook.folder}/`))
    .toSorted((one, other) => other.folder.length - one.folder.length)

  const [only, ...others] = storybooks
  const chosen = around[0] ?? (others.length === 0 ? only : undefined)

  if (chosen) {
    return chosen
  }

  if (!only) {
    throw new CommandError(`Refracto found no Storybook in ${repository}. Name its folder with --folder.`, {
      code: "storybookNeeded"
    })
  }

  const list = storybooks.map((storybook) => storybook.folder || ".").join("\n")

  throw new CommandError(`${repository} has several Storybooks. Name the folder of one with --folder:\n${list}`, {
    code: "choiceNeeded",
    next: `refracto projects create --folder ${quoteName(only.folder || ".")}`
  })
}
