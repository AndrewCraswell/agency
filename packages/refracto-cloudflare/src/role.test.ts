import { expect, it } from "vite-plus/test"
import { decideRole, type ProjectGrants, type Role } from "./role.ts"

const NOTHING: ProjectGrants = { isRemoved: false, isInAudience: false, guestRole: null }

it.each<[string, Role | null, Partial<ProjectGrants>, Role | null]>([
  ["a stranger can't open an open project", null, { isInAudience: true }, null],
  ["everyone in the company keeps their role in an open project", "viewer", { isInAudience: true }, "viewer"],
  ["a project of some teams is closed to the others", "reviewer", {}, null],
  ["an admin sees every project", "admin", {}, "admin"],
  ["a guest gets the role of the invitation", null, { guestRole: "reviewer" }, "reviewer"],
  ["an invitation can add to a role", "viewer", { isInAudience: true, guestRole: "reviewer" }, "reviewer"],
  ["an invitation takes nothing away", "reviewer", { isInAudience: true, guestRole: "viewer" }, "reviewer"],
  ["someone removed stays out after joining again", "reviewer", { isRemoved: true, isInAudience: true }, null],
  ["a removed admin is no admin any more", "admin", { isRemoved: true, isInAudience: true }, null],
  ["someone removed can be invited to one project", "reviewer", { isRemoved: true, guestRole: "viewer" }, "viewer"]
])("%s", (_, companyRole, grants, expected) => {
  expect(decideRole(companyRole, { ...NOTHING, ...grants })).toBe(expected)
})
