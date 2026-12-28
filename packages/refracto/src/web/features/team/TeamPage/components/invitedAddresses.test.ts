import { expect, it } from "vite-plus/test"
import { findOutside, listOwnDomains, splitAddresses } from "./invitedAddresses.ts"

it("takes addresses out of what someone pastes, each one once", () => {
  expect(splitAddresses("Kat Larsson <kat@contoso.com>; Lee@contoso.com, kat@contoso.com\nsam@fabrikam.com")).toEqual([
    "kat@contoso.com",
    "lee@contoso.com",
    "sam@fabrikam.com"
  ])
})

it("finds the addresses that aren’t at one of the company’s domains", () => {
  const addresses = ["kat@contoso.com", "sam@fabrikam.com", "kat@not-contoso.com"]
  expect(findOutside(addresses, ["contoso.com"])).toEqual(["sam@fabrikam.com", "kat@not-contoso.com"])
})

it("goes by the address of the person who invites until a domain is verified", () => {
  const waiting = { name: "contoso-air.com", state: "waiting" }
  expect(listOwnDomains([waiting], "ada@contoso.com")).toEqual(["contoso.com"])
  expect(listOwnDomains([waiting, { name: "Contoso.org", state: "verified" }], "ada@contoso.com")).toEqual([
    "contoso.org"
  ])
})
