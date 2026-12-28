/** `new` is a page, where people create a project. `setup` has a page for each new project, and `teams` one for each team. */
const IN_PROJECT = /^\/projects\/(?!(?:new|setup|teams)(?:\/|$))[a-z\d]{1,20}(?=\/|$)/

/** What the addresses of the open project start with, such as `/projects/shop`. Empty when the server has only one project. */
export function readProjectAddress(pathname: string): string {
  return IN_PROJECT.exec(pathname)?.[0] ?? ""
}

/** Stays the same until the page loads again, so nothing of one project is left when another one opens. */
export const projectAddress = readProjectAddress(globalThis.location?.pathname ?? "/")

/** Where the runs of a project are that isn't open. The app loads again there, so that nothing of this one stays in its memory. */
export const otherProjectUrl = (projectId: string) => `/projects/${projectId}/runs`
