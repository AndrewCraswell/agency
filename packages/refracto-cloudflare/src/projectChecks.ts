import { CHECKS_FILE, ChecksFileError, formatChecks, parseChecks, type Checks } from "@better-apps/refracto/checks"
import type { PullRequestLink } from "@better-apps/refracto/contracts/proposals"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { ProjectChecks } from "@better-apps/refracto/review/model"
import { ReviewRefusedError } from "@better-apps/refracto/review/reviewRefused"
import type { ReviewSource } from "@better-apps/refracto/review/source"
import { ownAccount, refuseTask, type Task } from "./ownAccount.ts"
import { isRefusal, needRepositoryAccess, type ProjectAccess, type Refusal } from "./projectAccess.ts"
import { findSettingsUrl } from "./repositorySettings.ts"
import type { Reviewer } from "./signIn.ts"

/** The address that changes the settings. */
const CHANGES = "/api/checks/pull-request"

export const CHANGING_CHECKS: Task = {
  purpose: "to see and change these settings",
  viewer: "You can look at this project, but not change its settings."
}

export interface ProjectChecksPlace {
  id: string
  /** The project's name. */
  project: string
  repository: string
  /** The project's folder in the repository. Empty for the top. */
  folder: string
  host: Pick<RepositoryHost, "address" | "files" | "name" | "proposals" | "readAccess" | "repositories">
  access: Pick<ProjectAccess, "canReview">
}

/** Whether a request changes the settings, so that a refusal can say what the person wanted to do. */
export const changesChecks = ({ method, url }: Request): boolean =>
  method === "POST" && new URL(url).pathname === CHANGES

/** Reads the settings from the repository, and changes them in a pull request, with the person's own account. */
export function projectChecks(
  place: ProjectChecksPlace,
  reviewer: Reviewer
): Pick<ReviewSource, "loadChecks" | "openChecksPullRequest"> {
  const { id, project, repository, folder, host, access } = place
  const account = ownAccount(place, reviewer, CHANGING_CHECKS)
  const file = folder ? `${folder}/${CHECKS_FILE}` : CHECKS_FILE

  /** Each project has a branch of its own, so Refracto finds its pull request again. */
  const branch = `refracto-settings-${id}`

  /** Someone who can't push can still look, if their account opens the repository. */
  async function explainRefusal(refusal: Refusal): Promise<string> {
    if (refusal.reason !== "cannotPush" && refusal.reason !== "viewer") {
      return account.fail(refusal)
    }

    const found = await needRepositoryAccess(reviewer, host, { path: repository }, CHANGING_CHECKS.purpose)

    if (isRefusal(found)) {
      return account.fail(found)
    }

    if (!found.canRead) {
      throw new ReviewRefusedError(refusal.reason, `Your ${host.name} account can’t open ${repository}.`)
    }

    return refuseTask(refusal, CHANGING_CHECKS, place).message
  }

  async function readCurrent(token: string): Promise<Checks> {
    const [content = null] = await account.ask(host.repositories(token).openFiles(repository).read([file]))

    return parseChecks(content, file)
  }

  async function readProposed(token: string): Promise<string | null> {
    const files = host.files(token, repository)
    const listed = await files.list(branch, file.slice(0, file.lastIndexOf("/")))
    const found = listed.find(({ path }) => path === file)

    return found ? files.read(found) : null
  }

  async function findProposal(token: string): Promise<{ pullRequest: PullRequestLink; content: string | null } | null> {
    const pullRequest = await host.proposals(token, repository).find(branch)

    return pullRequest && { pullRequest, content: await readProposed(token) }
  }

  return {
    async loadChecks(): Promise<ProjectChecks> {
      const token = await account.findToken()
      const permission = await access.canReview(reviewer)
      const refusal = permission.isGranted ? null : await explainRefusal(permission)
      const [settings, proposal] = await Promise.all([readCurrent(token), account.ask(findProposal(token))])

      return {
        settings,
        repository,
        proposal: proposal && {
          pullRequest: proposal.pullRequest,
          settings: readOr(settings, proposal.content)
        },
        refusal
      }
    },
    async openChecksPullRequest(settings) {
      const token = await account.needPush()
      const repositories = host.repositories(token)

      const result = await account.ask(
        repositories.findPlace(repository).then(({ mainBranch }) =>
          host.proposals(token, repository).open({
            branch,
            mainBranch,
            path: file,
            write: () => formatChecks(settings),
            title: `Change the Refracto settings of ${project}`,
            description: "Refracto’s runs use these settings once this is merged."
          })
        )
      )

      switch (result.kind) {
        case "opened":
          return result
        case "branchRefused":
          return { kind: "branchRefused" }
        case "notAllowed":
          return { kind: "notAllowed", settingsUrl: await account.ask(findSettingsUrl(repositories, repository)) }
      }
    }
  }

  /** People can also change the file in the pull request, and leave it broken for a while. */
  function readOr(settings: Checks, content: string | null): Checks {
    if (content === null) {
      return settings
    }

    try {
      return parseChecks(content, file)
    } catch (error) {
      if (error instanceof ChecksFileError) {
        return settings
      }

      throw error
    }
  }
}
