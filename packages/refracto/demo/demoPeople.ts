import type { ComponentReference, PeopleGroupDetails, Someone } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"
import collaboration from "./collaboration.json" with { type: "json" }

const people: readonly Someone[] = collaboration.people
const groups: readonly PeopleGroupDetails[] = collaboration.groups
/** The company has more people than the demo knows by name. */
const COMPANY_SIZE = 412
const MOST_PEOPLE = 20

export function findPerson(id: string): Someone {
  const person = people.find((candidate) => candidate.id === id)

  if (!person) {
    throw new Error("Nobody has this ID.")
  }

  return person
}

export function findGroup(id: string): PeopleGroupDetails {
  const group = groups.find((candidate) => candidate.id === id)

  if (!group) {
    throw new Error("No team has this ID.")
  }

  return group
}

export function createDemoPeople(
  components: readonly ComponentReference[]
): Pick<ReviewSource, "findPeople" | "loadGroup" | "loadPerson"> {
  return {
    async findPeople(text) {
      const wanted = text.trim().toLowerCase()
      const matches = (name: string) => ` ${name.toLowerCase()}`.includes(` ${wanted}`)
      const found = people.filter(({ name }) => matches(name))
      const isVague = wanted.length === 1

      return {
        people: found.slice(0, MOST_PEOPLE),
        groups: groups.filter(({ name }) => matches(name)),
        count: isVague ? Math.round((COMPANY_SIZE / people.length) * found.length) : found.length
      }
    },
    async loadPerson(id) {
      const person = people.find((candidate) => candidate.id === id)

      return person ? { ...person, components: components.filter(({ owner }) => owner?.id === id) } : null
    },
    loadGroup: async (id) => groups.find((group) => group.id === id) ?? null
  }
}
