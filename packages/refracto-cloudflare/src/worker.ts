import { githubHost } from "@better-apps/refracto/adapters/github/host"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import { accessByRepository } from "./accessByRepository.ts"
import { createDashboard, type DashboardOptions } from "./dashboard.ts"
import { githubSignIn } from "./githubSignIn.ts"
import { r2Binding, type R2Bucket } from "./r2Binding.ts"
import { storybookSite } from "./storybookSite.ts"

/** What the Worker is connected to, and its settings. The last three are secrets. */
interface Environment {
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
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
  SIGN_IN_SECRET: string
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
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "SIGN_IN_SECRET"
] as const satisfies (keyof Environment)[]

let answer: ((request: Request) => Promise<Response>) | undefined

/** The hosted dashboard, as a Cloudflare Worker. */
export default {
  async fetch(request: Request, environment: Partial<Environment>): Promise<Response> {
    if (!isComplete(environment)) {
      const missing = SETTINGS.filter((name) => !environment[name]).join(", ")

      return new Response(`This dashboard isn’t set up yet. Its Worker still needs: ${missing}.`, { status: 503 })
    }

    answer ??= connect(environment)

    return answer(request)
  }
}

function isComplete(environment: Partial<Environment>): environment is Environment {
  return SETTINGS.every((name) => environment[name])
}

function connect(environment: Environment): (request: Request) => Promise<Response> {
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
    signIn: githubSignIn({
      address,
      clientId: environment.GITHUB_CLIENT_ID,
      clientSecret: environment.GITHUB_CLIENT_SECRET,
      secret
    }),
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
