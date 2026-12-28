import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../../../../demo/createDemoSource.ts"
import { findGuestProblem } from "./guestProblem.ts"

const organization = await createDemoSource().listOrganizationPeople()

const findProblem = (email: string, projectId = "own") =>
  findGuestProblem({ email, projectId, ownDomains: ["contoso.com"], organization })

it("lets anyone from outside be a guest", () => {
  expect(findProblem("lee@fabrikam.com")).toBeNull()
})

it("needs a whole address", () => {
  expect([findProblem(""), findProblem("lee")]).toEqual(["Enter an email address", "Enter an email address"])
})

it("says where someone is already", () => {
  expect(findProblem("Cecil@fabrikam.com")).toBe("Cecil@fabrikam.com is on the list already.")
  expect(findProblem("cecil@fabrikam.com", "booking")).toBe(
    "cecil@fabrikam.com is already a guest in Contoso design system."
  )
  expect(findProblem("kat@contoso.com")).toBe("kat@contoso.com is already at Contoso.")
})

it("keeps people of the organization from becoming guests", () => {
  expect(findProblem("lee@contoso.com")).toBe("People at Contoso can’t be guests.")
})
