import type { ProjectPlace } from "@better-apps/refracto/adapters/projectObjects"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"

export interface AccessOptions {
  /** The farm's own address. A proof that a run got for another service doesn't work here. */
  audience: string
  key: string | undefined
  /** Where the repositories are. */
  host: Pick<RepositoryHost, "checkProof">
  projects: readonly FarmProject[]
}

export interface FarmProject extends ProjectPlace {
  /** The one whose runs can use the farm for this project, such as `ada/shop`. */
  repository: string | null
}

/**
 * Reads the list of projects from the farm's settings, such as `acme/shop=ada/shop, acme/blog=ada/shop`. Returns null when it
 * can't be read.
 */
export function readProjects(text: string): FarmProject[] | null {
  const projects = text.split(",").map((entry) => {
    const [, organization, project, repository = null] =
      /^([a-z\d]{1,20})\/([a-z\d]{1,20})(?:=([\w.-]+\/[\w.-]+))?$/.exec(entry.trim()) ?? []

    return organization && project ? { organization, project, repository } : null
  })

  return projects.every((project) => project !== null) ? projects : null
}

/**
 * Says who can use the farm for a project: who has the farm's key, and the runs of the project's own repository. Anyone can ask
 * for any project, so what counts is the farm's list and what the host confirms.
 */
export function createAccessCheck({ audience, key, host, projects }: AccessOptions) {
  return async (authorization: string | null, { organization, project }: ProjectPlace): Promise<boolean> => {
    const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : ""
    const found = projects.filter((one) => one.organization === organization && one.project === project)

    if (token === "" || found.length === 0) {
      return false
    }

    if (key && (await isSame(token, key))) {
      return true
    }

    const mayProve = found.some(({ repository }) => repository !== null)
    const proven = mayProve ? await host.checkProof(token, audience).catch(() => null) : null

    return proven !== null && found.some(({ repository }) => repository === proven.path)
  }
}

/** Compares the hashes, so that the time it takes says nothing about the key. */
export async function isSame(a: string, b: string): Promise<boolean> {
  const [first, second] = await Promise.all(
    [a, b].map(async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", Buffer.from(text))))
  )

  return first!.every((byte, index) => byte === second![index])
}
