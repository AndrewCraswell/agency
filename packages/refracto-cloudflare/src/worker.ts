import { githubAccounts } from "@better-apps/refracto/adapters/github/accounts"
import { githubHost } from "@better-apps/refracto/adapters/github/host"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import { publishing } from "@better-apps/refracto/adapters/publishing"
import { accessByRepository } from "./accessByRepository.ts"
import { comments } from "./comments.ts"
import { offerConnection, withConnectedAccounts } from "./connectedAccounts.ts"
import { connectWorkos } from "./connectWorkos.ts"
import { createDashboard, type DashboardOptions } from "./dashboard.ts"
import { deletedFiles } from "./deletedFiles.ts"
import { findOwnDomain } from "./emailDomains.ts"
import { fingerprintWith } from "./fingerprint.ts"
import { githubSignIn } from "./githubSignIn.ts"
import { hostedProjects } from "./hostedProjects.ts"
import { newOrganizations } from "./newOrganizations.ts"
import { newPeople } from "./newPeople.ts"
import { newProjects } from "./newProjects.ts"
import { notices } from "./notices.ts"
import { novuMessenger } from "./novuMessenger.ts"
import { organizationPages } from "./organizationPages.ts"
import { organizationRecords, type D1Database, type Person } from "./organizationRecords.ts"
import { projectDetails } from "./projectDetails.ts"
import { projectLists, type DoLater } from "./projectLists.ts"
import { openProject } from "./projectPages.ts"
import { projectPeople } from "./projectPeople.ts"
import { projectSetups } from "./projectSetups.ts"
import { r2Binding, type R2Bucket } from "./r2Binding.ts"
import { reviewers } from "./reviewers.ts"
import { runRows } from "./runRows.ts"
import { sharedRenewals } from "./sharedRenewals.ts"
import { storybookSite, type StorybookSite, type StorybookSiteOptions } from "./storybookSite.ts"
import { withTerminals } from "./terminalSignIn.ts"
import { workosMembers } from "./workosMembers.ts"
import { workosSignIn } from "./workosSignIn.ts"

/** What every dashboard is connected to, and its settings. */
interface Settings {
  ASSETS: DashboardOptions["assets"]
  BUCKET: R2Bucket
  FARM_ADDRESS?: string
  /** The dashboard's own address, such as `https://refracto.example.com`. */
  ADDRESS: string
  /** Another address of this Worker, which shows the Storybooks. With `*.` in front, each run gets its own. */
  STORYBOOK_ADDRESS: string
  /** Encrypts the cookies. It is a secret. */
  SIGN_IN_SECRET: string
  /** From a GitHub App. */
  GITHUB_CLIENT_ID: string
  /** It is a secret. */
  GITHUB_CLIENT_SECRET: string
}

/** For the dashboard of one project, where people sign in with GitHub. */
interface OneProjectSettings {
  /** The ID of the organization or team that the project belongs to. */
  ORGANIZATION: string
  PROJECT_ID: string
  /** The project's name in its Refracto config, or in its `package.json`. */
  PROJECT: string
  /** The owner and the name on GitHub, such as `ada/shop`. */
  REPOSITORY: string
  REPOSITORY_ID: string
  /** The project's folder in the repository. */
  FOLDER: string
}

/** For the dashboard of many organizations, where people sign in with WorkOS. */
interface OrganizationsSettings {
  /** Knows the organizations and their projects, and which connections were just renewed. */
  DATABASE: D1Database
  WORKOS_CLIENT_ID: string
  /** It is a secret. */
  WORKOS_API_KEY: string
  /** The name of the GitHub App in its address, such as `refracto` in `github.com/apps/refracto`. */
  GITHUB_APP: string
}

/** Without a key, nobody gets notifications, and everything else works. */
interface NotificationSettings {
  /** It is a secret. */
  NOVU_SECRET_KEY: string
  /** Novu's address for data outside the United States, such as `https://eu.api.novu.co`. */
  NOVU_SERVER: string
}

interface Environment extends Partial<Settings & OneProjectSettings & OrganizationsSettings & NotificationSettings> {
  /** Who signs people in: `github`, or `workos`. Without it, GitHub does. */
  SIGN_IN?: string
}

const SETTINGS = [
  "ASSETS",
  "BUCKET",
  "ADDRESS",
  "STORYBOOK_ADDRESS",
  "SIGN_IN_SECRET",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET"
] as const

const ONE_PROJECT_SETTINGS = ["ORGANIZATION", "PROJECT_ID", "PROJECT", "REPOSITORY", "REPOSITORY_ID", "FOLDER"] as const

const ORGANIZATIONS_SETTINGS = ["DATABASE", "WORKOS_CLIENT_ID", "WORKOS_API_KEY", "GITHUB_APP"] as const

type Answer = (request: Request, doLater: DoLater) => Promise<Response>

/** The part of what Cloudflare tells about a request that Refracto uses. */
interface RequestContext {
  /** Cloudflare stops everything else after the answer. */
  waitUntil(work: Promise<void>): void
}

let answer: Answer | undefined

/** The hosted dashboard, as a Cloudflare Worker. */
export default {
  async fetch(request: Request, environment: Environment, context: RequestContext): Promise<Response> {
    answer ??= connect(environment) ?? undefined

    return answer
      ? answer(request, (work) => context.waitUntil(work))
      : new Response(listMissing(environment), { status: 503 })
  }
}

/** Returns null when a setting is missing. */
function connect(environment: Environment): Answer | null {
  if (!hasAll(environment, SETTINGS)) {
    return null
  }

  if (environment.SIGN_IN === "workos") {
    return hasAll(environment, ORGANIZATIONS_SETTINGS) ? connectOrganizations(environment) : null
  }

  return hasAll(environment, ONE_PROJECT_SETTINGS) ? connectOneProject(environment) : null
}

function listMissing(environment: Environment): string {
  const needed = [...SETTINGS, ...(environment.SIGN_IN === "workos" ? ORGANIZATIONS_SETTINGS : ONE_PROJECT_SETTINGS)]
  const missing = needed.filter((name) => !environment[name]).join(", ")

  return `This dashboard isn’t set up yet. Its Worker still needs: ${missing}.`
}

function hasAll<Name extends keyof Environment>(
  environment: Environment,
  names: readonly Name[]
): environment is Environment & Required<Pick<Environment, Name>> {
  return names.every((name) => environment[name])
}

function connectOneProject(environment: Settings & OneProjectSettings): Answer {
  const { ADDRESS: address, SIGN_IN_SECRET: secret, PROJECT_ID: id, REPOSITORY: repository } = environment
  const place = { organization: environment.ORGANIZATION, project: id }
  const host = githubHost()
  const site = openSite(environment, async (asked) => (asked === id ? place : null))

  const project = openProject({
    id,
    name: environment.PROJECT,
    objects: projectObjects(r2Binding(environment.BUCKET), place),
    access: accessByRepository({ host, repository }),
    storybooks: site.forProject(place),
    host,
    repository,
    folder: environment.FOLDER,
    hideAddress: fingerprintWith(secret)
  })

  const dashboard = createDashboard({
    assets: environment.ASSETS,
    signIn: githubSignIn({
      address,
      secret,
      clientId: environment.GITHUB_CLIENT_ID,
      clientSecret: environment.GITHUB_CLIENT_SECRET
    }),
    findProject: async (asked) => (asked === null || asked === id ? project : null)
  })

  const publish = publishing(
    address,
    r2Binding(environment.BUCKET),
    async (asked) =>
      asked === null || asked === id
        ? {
            ...place,
            repository,
            folder: environment.FOLDER,
            repositoryId: environment.REPOSITORY_ID
          }
        : null,
    environment.FARM_ADDRESS,
    host.checkProof
  )

  return answerBoth(site, dashboard, publish)
}

function connectOrganizations(environment: Environment & Settings & OrganizationsSettings): Answer {
  const { ADDRESS: address, SIGN_IN_SECRET: secret, PROJECT_ID: firstProject } = environment
  const github = githubHost()
  const workos = connectWorkos({ clientId: environment.WORKOS_CLIENT_ID, apiKey: environment.WORKOS_API_KEY })

  const records = organizationRecords(environment.DATABASE)
  const members = workosMembers(workos)

  const objects = r2Binding(environment.BUCKET)
  const hosts = new Map([github].map((host) => [host.address, host]))

  const people = newPeople({ workos, records })
  const saidAboutRuns = comments(environment.DATABASE)

  const { NOVU_SECRET_KEY: secretKey, NOVU_SERVER: server } = environment

  const told = secretKey
    ? notices({
        messenger: novuMessenger({ secretKey, server }),
        database: environment.DATABASE,
        comments: saidAboutRuns,
        members,
        records
      })
    : undefined

  const projects = hostedProjects({
    objects,
    records,
    members,
    hosts,
    findDomain: (organizationId) => findOwnDomain(workos, organizationId),
    comments: saidAboutRuns,
    reviewers: reviewers(environment.DATABASE),
    rows: runRows(environment.DATABASE),
    openPeople: projectPeople({ workos, records }),
    notices: told,
    hideAddress: fingerprintWith(secret)
  })

  async function onSignIn(person: Person & { name: string }) {
    await Promise.all([records.savePerson(person), people.letIn(person)])
  }

  const deleteFiles = deletedFiles({ objects, records })

  async function cleanUp() {
    await deleteFiles()
    await saidAboutRuns.cleanUp()
  }

  const site = openSite(environment, projects.findPlace)

  const dashboard = createDashboard({
    assets: environment.ASSETS,
    signIn: withConnectedAccounts({
      address,
      secret,
      signIn: withTerminals({
        address,
        secret,
        workos,
        database: environment.DATABASE,
        signIn: workosSignIn({
          address,
          secret,
          workos,
          onSignIn,
          afterGithub: (page) => offerConnection(address, github.address, page)
        })
      }),
      database: environment.DATABASE,
      renewOnce: sharedRenewals(environment.DATABASE),
      services: new Map([
        [
          github.address,
          githubAccounts({
            clientId: environment.GITHUB_CLIENT_ID,
            clientSecret: environment.GITHUB_CLIENT_SECRET
          })
        ]
      ])
    }),
    lists: projectLists({ members, records, checkRuns: (ids) => projects.checkRuns(ids, site), cleanUp }),
    newProjects: newProjects({
      host: github,
      addAccountUrl: `https://github.com/apps/${environment.GITHUB_APP}/installations/new`,
      members,
      records
    }),
    setups: projectSetups({
      address,
      objects,
      records,
      members,
      hosts,
      async onDelete(id) {
        projects.forget(id)
        await cleanUp()
      }
    }),
    details: projectDetails({ records, members, hosts, onChange: projects.forget }),
    notices: told,
    organizations: newOrganizations({ workos, records }),
    organization: organizationPages({
      workos,
      records,
      members,
      settleRuns: (places, admin) => projects.settleRuns(places, admin, site)
    }),
    async findProject(asked) {
      const id = asked ?? firstProject

      return id ? projects.findPages(id, site) : null
    }
  })

  const publish = publishing(
    address,
    objects,
    async (asked) => {
      const id = asked ?? firstProject
      const project = id && (await records.findProject(id))

      return project && project.host === github.address
        ? {
            organization: project.organizationId,
            project: project.id,
            repository: project.repository,
            repositoryId: project.repositoryId,
            folder: project.folder
          }
        : null
    },
    environment.FARM_ADDRESS,
    github.checkProof
  )

  return answerBoth(site, dashboard, publish)
}

function openSite(environment: Settings, findProject: StorybookSiteOptions["findProject"]): StorybookSite {
  return storybookSite({
    objects: r2Binding(environment.BUCKET),
    findProject,
    dashboardUrl: environment.ADDRESS,
    siteUrl: environment.STORYBOOK_ADDRESS,
    secret: environment.SIGN_IN_SECRET
  })
}

const answerBoth =
  (site: StorybookSite, dashboard: Answer, publish: ReturnType<typeof publishing>): Answer =>
  async (request, doLater) =>
    site.isAt(new URL(request.url)) ? site.answer(request) : ((await publish(request)) ?? dashboard(request, doLater))
