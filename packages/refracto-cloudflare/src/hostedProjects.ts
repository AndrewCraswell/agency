import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects, type ProjectPlace } from "@better-apps/refracto/adapters/projectObjects"
import { createRunMemory } from "@better-apps/refracto/adapters/runMemory"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { accessByRole } from "./accessByRole.ts"
import { attempted } from "./attempted.ts"
import type { Comments } from "./comments.ts"
import type { Fingerprint } from "./fingerprint.ts"
import type { Members } from "./members.ts"
import { createMemory } from "./memory.ts"
import type { Notices } from "./notices.ts"
import type { AwaitedPlace, OrganizationRecords, Project } from "./organizationRecords.ts"
import { MOST_RUNS, openProject, type ProjectPages } from "./projectPages.ts"
import type { OpenPeople } from "./projectPeople.ts"
import { fingerprint } from "./projectStates.ts"
import type { Reviewers } from "./reviewers.ts"
import type { Reviewer } from "./signIn.ts"
import type { StorybookSite } from "./storybookSite.ts"

/** Every picture on a page asks for its project, so this doesn't read the database each time. */
const PROJECT_LIFE_MS = 60_000

/** How long new runs can stay unnoticed while someone looks at the list again and again. */
const CHECK_PAUSE_MS = 60_000

/**
 * How much the runs of all projects can have, measured as text. In memory, that is up to twice as much. A Worker has
 * 128 MB, and also needs room for the runs that it reads and for its answers.
 */
const MOST_RUN_BYTES = 30_000_000

/** One look at the list checks this many projects. Each one costs a request to the storage. */
const MOST_CHECKS = 200

type Site = Pick<StorybookSite, "forProject">

export interface HostedProjectsOptions {
  /** The files of all projects. */
  objects: ObjectStore
  records: Pick<
    OrganizationRecords,
    "findGrants" | "findProject" | "findRemoved" | "findState" | "saveState" | "takeUnchecked"
  >
  members: Members
  /** The services that keep repositories, by the name that the database has for them. */
  hosts: ReadonlyMap<string, RepositoryHost>
  /** Finds an email domain of an organization, by its ID at WorkOS. Everyone with an address there can join. */
  findDomain(this: void, workosOrganizationId: string): Promise<string | null>
  comments: Comments
  reviewers: Reviewers
  openPeople: OpenPeople
  /** Without this, nobody hears about what others want from them. */
  notices?: Pick<Notices, "tell"> | undefined
  /** Stands for the address of someone that not everyone may learn. */
  hideAddress: Fingerprint
}

/** Finds the projects of all organizations in the database. Each one only gets its own files. */
export function hostedProjects(options: HostedProjectsOptions) {
  const { objects, records, members, hosts, findDomain, comments, reviewers, openPeople, notices, hideAddress } =
    options

  const recent = createMemory<Project>({ lifeMs: PROJECT_LIFE_MS })
  const runMemory = createRunMemory(MOST_RUN_BYTES)
  const opened = createMemory<ProjectPages>({ lifeMs: Number.POSITIVE_INFINITY, most: 100 })

  async function findProject(id: string): Promise<Project | null> {
    const known = recent.read(id)

    if (known) {
      return known
    }

    const project = await records.findProject(id)

    return project && recent.keep(id, project)
  }

  const placeOf = ({ id, organizationId }: Project): ProjectPlace => ({ organization: organizationId, project: id })

  const versionOf = (project: Project) => JSON.stringify(project)

  function open(project: Project, host: RepositoryHost, site: Site): ProjectPages {
    const place = placeOf(project)

    return openProject({
      ...project,
      audience: async () => ({
        organization: project.organizationName,
        isOpenToEveryone: project.isOpenToEveryone,
        domain: await findDomain(project.workosOrganizationId)
      }),
      host,
      objects: projectObjects(objects, place),
      runMemory,
      access: accessByRole({ project, host, members, records }),
      storybooks: site.forProject(place),
      comments,
      reviewers,
      ...(notices && { notices }),
      hideAddress,
      findPeople: (reviewer, me) => openPeople(project, reviewer, me),
      findRemoved: (emails) => records.findRemoved(project.organizationId, emails),
      states: {
        find: () => records.findState(project.id),
        save: (state) => records.saveState(project.id, state)
      }
    })
  }

  /** Costs one request, whatever the number of runs. A project whose storage isn't answering has its turn again later. */
  async function hasNewRuns(project: Project, known: string | null): Promise<boolean> {
    const runs = runsIn(projectObjects(objects, placeOf(project)))
    const versions = await attempted(runs.listVersions(MOST_RUNS).then(fingerprint))

    if (versions instanceof Error) {
      console.error("Nobody could tell whether a project has new runs.", versions)

      return false
    }

    return versions !== known
  }

  return {
    /** Reads the project from the database again. Elsewhere, the old one can stay for a minute. */
    forget(this: void, id: string) {
      recent.forget(id)
    },
    async findPlace(this: void, id: string): Promise<ProjectPlace | null> {
      const project = await findProject(id)

      return project && placeOf(project)
    },
    async findPages(id: string, site: Site): Promise<ProjectPages | null> {
      const project = await findProject(id)
      const host = project && hosts.get(project.host)

      if (!host) {
        return null
      }

      // When something about the project changes, it opens anew.
      const version = versionOf(project)

      return opened.read(version) ?? opened.keep(version, open(project, host, site))
    },
    /** Ends the wait of runs that nobody has to answer anymore, as far as this person may approve them. */
    async settleRuns(places: readonly AwaitedPlace[], reviewer: Reviewer, site: Site): Promise<void> {
      const byProject = Map.groupBy(places, ({ projectId }) => projectId)

      // One after another, because the runs of many projects don't fit into a Worker's memory.
      for (const [id, awaited] of byProject) {
        const names = awaited.map(({ place }) => place)

        const settled = await attempted(this.findPages(id, site).then((pages) => pages?.settleRuns(names, reviewer)))

        if (settled instanceof Error) {
          console.error("The runs of a project can still wait for someone who was removed.", settled)
        }
      }
    },
    /** CI saves runs straight into the storage, so the list of projects looks there for new ones. */
    async checkRuns(this: void, ids: readonly string[], site: Site): Promise<void> {
      const since = new Date(Date.now() - CHECK_PAUSE_MS)
      const unchecked = await records.takeUnchecked(ids, { since, most: MOST_CHECKS })

      const checked = await Promise.all(
        unchecked.map(async ({ project, runs }) => ({ project, isOld: await hasNewRuns(project, runs) }))
      )

      for (const { project, isOld } of checked) {
        const host = hosts.get(project.host)

        if (isOld && host) {
          // One after another, and without keeping them: the runs of many projects don't fit into a Worker's memory.
          await (opened.read(versionOf(project)) ?? open(project, host, site)).updateState()
        }
      }
    }
  }
}
