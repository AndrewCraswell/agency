import { expect, it } from "vite-plus/test"
import type { OrganizationPerson } from "../../../../../review/model.ts"
import { callOf, describePlaces, describeTimeLeft, titleOf } from "./describePerson.ts"

const kat: OrganizationPerson = {
  id: "kat",
  name: "Kat Larsson",
  email: "kat@contoso.com",
  role: "reviewer",
  teams: [],
  guestOf: null,
  joinedAt: null,
  expiresAt: null
}

const teams = ["Booking", "Loyalty", "Payments", "Storefront"].map((name) => ({ id: name, name }))

it("names two teams and counts the rest", () => {
  expect(describePlaces(kat)).toBe("No team")
  expect(describePlaces({ ...kat, teams: teams.slice(0, 2) })).toBe("Booking, Loyalty")
  expect(describePlaces({ ...kat, teams })).toBe("Booking, Loyalty, and 2 more")
  expect(describePlaces({ ...kat, guestOf: { id: "air", name: "Contoso Air" } })).toBe("Guest in Contoso Air")
})

it("uses the address of someone who hasn’t answered yet", () => {
  expect([titleOf(kat), callOf(kat)]).toEqual(["Kat Larsson", "Kat"])
  expect([titleOf({ ...kat, name: null }), callOf({ ...kat, name: null })]).toEqual([kat.email, kat.email])
})

it("says how long an invitation works", () => {
  const now = new Date("2026-12-27T12:00:00Z")
  expect(describeTimeLeft("2027-01-02T00:00:00Z", now)).toBe("Invited, 6 days left")
  expect(describeTimeLeft("2027-01-03T12:00:30Z", now)).toBe("Invited, 7 days left")
  expect(describeTimeLeft("2026-12-27T14:00:00Z", now)).toBe("Invited, 1 day left")
  expect(describeTimeLeft("2026-12-28T11:00:00Z", now)).toBe("Invited, 1 day left")
  expect(describeTimeLeft("2026-12-27T11:00:00Z", now)).toBe("Invitation expired")
})
