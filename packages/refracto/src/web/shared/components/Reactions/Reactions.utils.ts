import type { Person } from "../../../../review/model.ts"
import { joinNames } from "../../names.ts"

const MOST_NAMES = 3

/** Names everyone who reacted, the person who is looking first. */
export function nameReactors(people: readonly Person[], meId: string | undefined): string {
  const names = people.filter(({ id }) => id !== meId).map(({ name }) => name)

  return joinNames(names.length < people.length ? ["You", ...names] : names, { most: MOST_NAMES })
}
