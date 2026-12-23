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
  /** Another address of this Worker, which shows the Storybooks. */
  STORYBOOK_ADDRESS: string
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

let answer: ((request: Request) => Promise<Response>) | undefined

/** The hosted dashboard, as a Cloudflare Worker. */
export default {
  fetch(request: Request, environment: Environment): Promise<Response> {
    answer ??= connect(environment)

    return answer(request)
  }
}

function connect(environment: Environment): (request: Request) => Promise<Response> {
  const { ADDRESS: address, STORYBOOK_ADDRESS: siteUrl, PROJECT: project, SIGN_IN_SECRET: secret } = environment
  const objects = r2Binding(environment.BUCKET)
  const storybooks = storybookSite({ objects, project, dashboardUrl: address, siteUrl, secret })
  const dashboard = createDashboard({
    assets: environment.ASSETS,
    objects,
    signIn: githubSignIn({
      address,
      clientId: environment.GITHUB_CLIENT_ID,
      clientSecret: environment.GITHUB_CLIENT_SECRET,
      secret
    }),
    storybooks,
    project,
    repository: environment.REPOSITORY,
    folder: environment.FOLDER
  })

  return (request) =>
    new URL(request.url).host === new URL(siteUrl).host ? storybooks.answer(request) : dashboard(request)
}
