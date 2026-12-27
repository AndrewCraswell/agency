/** `new` is a page, where people set up a project, and `teams` are pages with the projects of a team. */
const IN_PROJECT = /^\/projects\/(?!(?:new|teams)(?:\/|$))[a-z\d]{1,20}(?=\/|$)/

/** What the addresses of the open project start with, such as `/projects/shop`. Empty when the server has only one project. */
export function readProjectAddress(pathname: string): string {
  return IN_PROJECT.exec(pathname)?.[0] ?? ""
}

/** Stays the same until the page loads again, so nothing of one project is left when another one opens. */
export const projectAddress = readProjectAddress(globalThis.location?.pathname ?? "/")
