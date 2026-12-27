import type { ProjectPlace } from "../adapters/projectObjects.ts"

const IN_PROJECT = /^\/([a-z\d]{1,20})\/([a-z\d]{1,20})(?=\/)/

/** Everything that a project asks a farm for is below this path. */
export const projectPath = ({ organization, project }: ProjectPlace) => `/${organization}/${project}`

/** Finds out which project a request is about, and returns the rest of it. Whether it may ask for that is another question. */
export function readProjectPath(request: Request): { place: ProjectPlace; request: Request } | null {
  const url = new URL(request.url)
  const [path = "", organization, project] = IN_PROJECT.exec(url.pathname) ?? []

  if (!organization || !project) {
    return null
  }

  url.pathname = url.pathname.slice(path.length)

  return { place: { organization, project }, request: new Request(url, request) }
}
