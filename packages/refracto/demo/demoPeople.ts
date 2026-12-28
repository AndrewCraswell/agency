import type { ComponentReference, PeopleGroupDetails, Someone } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"
import collaboration from "./collaboration.ts"

const people: readonly Someone[] = collaboration.people
const groups: readonly PeopleGroupDetails[] = collaboration.groups

/** Who isn't in the organization, and can open one project. */
const guests: readonly Someone[] = [
  {
    id: "cecil",
    name: "Cecil Folk",
    email: "cecil@fabrikam.com",
    job: "Designer",
    group: "Fabrikam",
    owns: [],
    canOpenProject: true
  }
]

/** The organization has more people than the demo knows by name. */
const ORGANIZATION_SIZE = 412
const MOST_PEOPLE = 20

/** The IDs of everyone in the organization who can be in its teams. */
export const createDemoMembers = () => new Set(people.flatMap(({ id, canOpenProject }) => (canOpenProject ? [id] : [])))

/** Everyone whom these IDs belong to, in the demo's own order. */
export const listPeople = (ids: ReadonlySet<string>) => [...people, ...guests].filter(({ id }) => ids.has(id))

export function findPerson(id: string): Someone {
  const person = [...people, ...guests].find((candidate) => candidate.id === id)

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
  components: readonly ComponentReference[],
  members: ReadonlySet<string>
): Pick<ReviewSource, "findPeople" | "loadGroup" | "loadPerson"> {
  // A mention can also find someone who isn't in the organization yet, but nobody who was removed from it.
  const listKnown = () => [...people, ...guests].filter(({ id, canOpenProject }) => !canOpenProject || members.has(id))

  return {
    async findPeople(text) {
      const wanted = text.trim().toLowerCase()
      const matches = (name: string) => ` ${name.toLowerCase()}`.includes(` ${wanted}`)
      const found = listKnown().filter(({ name }) => matches(name))
      const isVague = wanted.length === 1

      return {
        people: found.slice(0, MOST_PEOPLE),
        groups: groups.filter(({ name }) => matches(name)),
        count: isVague ? Math.round((ORGANIZATION_SIZE / people.length) * found.length) : found.length
      }
    },
    async loadPerson(id) {
      const person = [...people, ...guests].find((candidate) => candidate.id === id)

      return person ? { ...person, components: components.filter(({ owner }) => owner?.id === id) } : null
    },
    loadGroup: async (id) => groups.find((group) => group.id === id) ?? null
  }
}
