import { githubHost } from "@better-apps/refracto/adapters/github/host"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import { accessByRepository } from "./accessByRepository.ts"
import { createDashboard, type DashboardOptions } from "./dashboard.ts"
import { githubSignIn } from "./githubSignIn.ts"
import { r2Binding, type R2Bucket } from "./r2Binding.ts"
import type { SignIn } from "./signIn.ts"
import { storybookSite } from "./storybookSite.ts"
import { workosSignIn } from "./workosSignIn.ts"

/** What every dashboard is connected to, and its settings. */
interface Settings {
  ASSETS: DashboardOptions["assets"]
  BUCKET: R2Bucket
  /** The dashboard's own address, such as `https://refracto.example.com`. */
  ADDRESS: string
  /** Another address of this Worker, which shows the Storybooks. With `*.` in front, each run gets its own. */
  STORYBOOK_ADDRESS: string
  /** The ID of the company or team that the project belongs to. */
  ORGANIZATION: string
  PROJECT_ID: string
  /** The project's name in its Refracto config, or in its `package.json`. */
  PROJECT: string
  /** The owner and the name on GitHub, such as `ada/shop`. */
  REPOSITORY: string
  /** The project's folder in the repository. */
  FOLDER: string
  /** Encrypts the cookies. It is a secret. */
  SIGN_IN_SECRET: string
}

/** The second one is a secret. */
interface GithubSettings {
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
}

/** The second one is a secret. */
interface WorkosSettings {
  WORKOS_CLIENT_ID: string
  WORKOS_API_KEY: string
}

interface Environment extends Partial<Settings & GithubSettings & WorkosSettings> {
  /** Who signs people in: `github`, or `workos`. Without it, GitHub does. */
  SIGN_IN?: string
}

const SETTINGS = [
  "ASSETS",
  "BUCKET",
  "ADDRESS",
  "STORYBOOK_ADDRESS",
  "ORGANIZATION",
  "PROJECT_ID",
  "PROJECT",
  "REPOSITORY",
  "FOLDER",
  "SIGN_IN_SECRET"
] as const

const GITHUB_SETTINGS = ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"] as const
const WORKOS_SETTINGS = ["WORKOS_CLIENT_ID", "WORKOS_API_KEY"] as const

let answer: ((request: Request) => Promise<Response>) | undefined

/** The hosted dashboard, as a Cloudflare Worker. */
export default {
  async fetch(request: Request, environment: Environment): Promise<Response> {
    if (!answer) {
      const signIn = connectSignIn(environment)

      if (!signIn || !hasAll(environment, SETTINGS)) {
        const needed = [...SETTINGS, ...(environment.SIGN_IN === "workos" ? WORKOS_SETTINGS : GITHUB_SETTINGS)]
        const missing = needed.filter((name) => !environment[name]).join(", ")

        return new Response(`This dashboard isn’t set up yet. Its Worker still needs: ${missing}.`, { status: 503 })
      }

      answer = connect(environment, signIn)
    }

    return answer(request)
  }
}

function hasAll<Name extends keyof Environment>(
  environment: Environment,
  names: readonly Name[]
): environment is Environment & Required<Pick<Environment, Name>> {
  return names.every((name) => environment[name])
}

/** Returns null when a setting for it is missing. */
function connectSignIn(environment: Environment): SignIn | null {
  if (!hasAll(environment, ["ADDRESS", "SIGN_IN_SECRET"])) {
    return null
  }

  const { ADDRESS: address, SIGN_IN_SECRET: secret } = environment

  if (environment.SIGN_IN === "workos") {
    return hasAll(environment, WORKOS_SETTINGS)
      ? workosSignIn({ address, secret, clientId: environment.WORKOS_CLIENT_ID, apiKey: environment.WORKOS_API_KEY })
      : null
  }

  return hasAll(environment, GITHUB_SETTINGS)
    ? githubSignIn({
        address,
        secret,
        clientId: environment.GITHUB_CLIENT_ID,
        clientSecret: environment.GITHUB_CLIENT_SECRET
      })
    : null
}

function connect(environment: Settings, signIn: SignIn): (request: Request) => Promise<Response> {
  const { ADDRESS: address, STORYBOOK_ADDRESS: siteUrl, SIGN_IN_SECRET: secret } = environment
  const { ORGANIZATION: organization, PROJECT_ID: projectId, REPOSITORY: repository } = environment
  const place = { organization, project: projectId }
  const host = githubHost()
  const objects = r2Binding(environment.BUCKET)

  const site = storybookSite({
    objects,
    findProject: async (id) => (id === projectId ? place : null),
    dashboardUrl: address,
    siteUrl,
    secret
  })

  const dashboard = createDashboard({
    assets: environment.ASSETS,
    objects: projectObjects(objects, place),
    signIn,
    access: accessByRepository({ host, repository }),
    storybooks: site.forProject(place),
    projectId,
    project: environment.PROJECT,
    host,
    repository,
    folder: environment.FOLDER
  })

  return (request) => (site.isAt(new URL(request.url)) ? site.answer(request) : dashboard(request))
}
