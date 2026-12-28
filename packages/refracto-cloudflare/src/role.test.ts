import { expect, it } from "vite-plus/test"
import { decideRepositoryRole, decideRole, type ProjectGrants, type Role } from "./role.ts"

const NOTHING: ProjectGrants = {
  isRemoved: false,
  isInvited: false,
  isOpenToEveryone: false,
  isInAudience: false,
  guestRole: null
}

it.each<[string, Role | null, Partial<ProjectGrants>, Role | null]>([
  ["a stranger can't open an open project", null, { isInAudience: true }, null],
  ["everyone in the organization keeps their role in an open project", "viewer", { isInAudience: true }, "viewer"],
  ["a project of some teams is closed to the others", "reviewer", {}, null],
  ["an admin sees every project", "admin", {}, "admin"],
  ["a guest gets the role of the invitation", null, { guestRole: "reviewer" }, "reviewer"],
  ["an invitation can add to a role", "viewer", { isInAudience: true, guestRole: "reviewer" }, "reviewer"],
  ["an invitation takes nothing away", "reviewer", { isInAudience: true, guestRole: "viewer" }, "reviewer"],
  ["someone removed stays out after joining again", "reviewer", { isRemoved: true, isInAudience: true }, null],
  ["a removed admin is no admin any more", "admin", { isRemoved: true, isInAudience: true }, null],
  ["someone removed can be invited to one project", "reviewer", { isRemoved: true, guestRole: "viewer" }, "viewer"],
  ["someone invited stays out until they join", "reviewer", { isInvited: true, isInAudience: true }, null],
  ["an invited admin is no admin yet", "admin", { isInvited: true, isInAudience: true }, null],
  [
    "someone invited keeps the project that they are a guest of",
    "admin",
    { isInvited: true, guestRole: "viewer" },
    "viewer"
  ]
])("%s", (_, organizationRole, grants, expected) => {
  expect(decideRole(organizationRole, { ...NOTHING, ...grants })).toBe(expected)
})

it.each([
  ["whoever can push", { canRead: true, canPush: true, isPrivate: false }, "reviewer"],
  ["whoever can read a private repository", { canRead: true, canPush: false, isPrivate: true }, "viewer"],
  ["nobody for reading a public repository", { canRead: true, canPush: false, isPrivate: false }, null],
  ["nobody without access", { canRead: false, canPush: false, isPrivate: false }, null]
])("lets in %s", (_, access, expected) => {
  expect(decideRepositoryRole(access)).toBe(expected)
})
