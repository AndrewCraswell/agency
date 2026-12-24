/**
 * Whether Refracto is capturing this story right now. A story can use it to skip an intro animation, for example. It is
 * false in a normal Storybook, and on a server.
 *
 * This file goes into the Storybook, so it imports nothing.
 */
export function isRefracto(): boolean {
  return "__REFRACTO_STABILIZERS__" in globalThis
}
