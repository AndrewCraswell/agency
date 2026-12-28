import type { OpenOrganization } from "@better-apps/refracto/review/model"
import type { WorkOS } from "@workos-inc/node"
import { domainOf, findOwners } from "./emailDomains.ts"
import type { OrganizationRecords, Person } from "./organizationRecords.ts"
import { refuse } from "./sameSite.ts"
import { readRole } from "./workosMembers.ts"

const NOT_OPEN = "You can’t join this organization by yourself. Ask one of its admins to invite you."

export interface NewPeopleOptions {
  workos: Pick<WorkOS, "organizations" | "userManagement">
  records: Pick<OrganizationRecords, "findDoors">
}

type Door = Awaited<ReturnType<OrganizationRecords["findDoors"]>>[number]

/**
 * Lets people into the organization that has proven that the domain of their email address is its own. WorkOS also does
 * that, but it doesn't know what new people can do, and it takes the first of several organizations. Everyone here has
 * signed in, so the address is theirs.
 */
export function newPeople({ workos, records }: NewPeopleOptions) {
  const { userManagement: users } = workos

  /** Every organization with the person's domain, also those that an admin has closed for them. */
  async function findDoors(person: Person): Promise<readonly Door[]> {
    const domain = domainOf(person.email)
    const owners = domain ? await findOwners(workos, domain) : []

    return owners.length > 0
      ? records.findDoors(
          person,
          owners.map(({ id }) => id)
        )
      : []
  }

  async function listPlaces(userId: string) {
    const places = await users.listOrganizationMemberships({ userId, statuses: ["active", "inactive"] })

    return places.autoPagination()
  }

  async function countPeople(organizationId: string): Promise<number> {
    const places = await users.listOrganizationMemberships({ organizationId, statuses: ["active"] })
    const everyone = await places.autoPagination()

    return everyone.filter((place) => readRole(place) !== null).length
  }

  async function enter(door: Door, { id: userId }: Person, places: Awaited<ReturnType<typeof listPlaces>>) {
    const place = places.find(({ organizationId }) => organizationId === door.workosId)
    const roleSlug = door.newPeopleRole

    if (place) {
      await users.updateOrganizationMembership(place.id, { roleSlug })
    } else {
      await users.createOrganizationMembership({ organizationId: door.workosId, userId, roleSlug })
    }
  }

  /** Finds what someone can join, which leaves out where they are already, or where someone switched them off. */
  async function findOffers(person: Person) {
    const [doors, places] = await Promise.all([findDoors(person), listPlaces(person.id)])

    const taken = new Set(
      places
        .filter((place) => place.status === "inactive" || readRole(place) !== null)
        .map(({ organizationId }) => organizationId)
    )

    return { doors, places, offers: doors.filter(({ isOpen, workosId }) => isOpen && !taken.has(workosId)) }
  }

  return {
    async listOffers(person: Person): Promise<readonly OpenOrganization[]> {
      const { offers } = await findOffers(person)

      return Promise.all(
        offers.map(async ({ id, name, workosId }) => ({ id, name, peopleCount: await countPeople(workosId) }))
      )
    },

    async join(person: Person, id: string): Promise<Response> {
      const { offers, places } = await findOffers(person)
      const door = offers.find((offer) => offer.id === id)

      if (!door) {
        return refuse(403, NOT_OPEN)
      }

      await enter(door, person, places)

      return Response.json({})
    },

    /** Lets someone in who has just signed in. With several organizations, they have to choose one themself. */
    async letIn(person: Person): Promise<void> {
      const { doors, offers, places } = await findOffers(person)
      const [door] = offers

      if (door && doors.length === 1) {
        await enter(door, person, places)
      }

      const known = new Set(doors.map(({ workosId }) => workosId))

      // Someone put them there by hand, at WorkOS itself, and chose no role that Refracto knows.
      const undecided = places.filter(
        (place) => place.status === "active" && readRole(place) === null && !known.has(place.organizationId)
      )

      await Promise.all(undecided.map(({ id }) => users.updateOrganizationMembership(id, { roleSlug: "viewer" })))
    }
  }
}
