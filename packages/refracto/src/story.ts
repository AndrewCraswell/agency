/*
 * What a project's stories may use. This goes into their Storybook, so it imports nothing but types.
 */

export type { Stabilizer, StabilizerSettings } from "./contracts/stabilizer.ts"

/**
 * Whether Refracto is capturing this story right now. A story can use it to skip an intro animation, for example. It is
 * false in a normal Storybook, and on a server.
 */
export function isRefracto(): boolean {
  return "__REFRACTO_STABILIZERS__" in globalThis
}
