import { projectObjects, type ProjectPlace } from "@better-apps/refracto/adapters/projectObjects"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { accessByRole } from "./accessByRole.ts"
import type { CompanyRecords, Project } from "./companyRecords.ts"
import type { Members } from "./members.ts"
import { createMemory } from "./memory.ts"
import { openProject, type ProjectPages } from "./projectPages.ts"
import type { StorybookSite } from "./storybookSite.ts"

/** Every picture on a page asks for its project, so this doesn't read the database each time. */
const PROJECT_LIFE_MS = 60_000

export interface HostedProjectsOptions {
  /** The files of all projects. */
  objects: ObjectStore
  records: Pick<CompanyRecords, "findGrants" | "findProject" | "findState" | "saveState">
  members: Members
  /** The services that keep repositories, by the name that the database has for them. */
  hosts: ReadonlyMap<string, RepositoryHost>
}

/** Finds the projects of all companies in the database. Each one only gets its own files. */
export function hostedProjects({ objects, records, members, hosts }: HostedProjectsOptions) {
  const recent = createMemory<Project>({ lifeMs: PROJECT_LIFE_MS })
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

  return {
    async findPlace(this: void, id: string): Promise<ProjectPlace | null> {
      const project = await findProject(id)

      return project && placeOf(project)
    },
    async findPages(id: string, site: Pick<StorybookSite, "forProject">): Promise<ProjectPages | null> {
      const project = await findProject(id)
      const host = project && hosts.get(project.host)

      if (!host) {
        return null
      }

      // When something about the project changes, it opens anew.
      const version = JSON.stringify(project)
      const place = placeOf(project)

      return (
        opened.read(version) ??
        opened.keep(
          version,
          openProject({
            ...project,
            host,
            objects: projectObjects(objects, place),
            access: accessByRole({ project, host, members, records }),
            storybooks: site.forProject(place),
            states: {
              find: () => records.findState(id),
              save: (state) => records.saveState(id, state)
            }
          })
        )
      )
    }
  }
}
