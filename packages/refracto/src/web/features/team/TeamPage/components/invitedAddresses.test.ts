import { expect, it } from "vite-plus/test"
import { findOutside, listOwnDomains, splitAddresses } from "./invitedAddresses.ts"

it("takes addresses out of what someone pastes, each one once", () => {
  const pasted = `Kat Larsson <kat@contoso.com>; Lee@contoso.com, kat@contoso.com
"Osei, Danika" <danika@contoso.com> Mona Kane <mona@contoso.com>
sam@fabrikam.com`

  expect(splitAddresses(pasted)).toEqual({
    addresses: ["kat@contoso.com", "lee@contoso.com", "danika@contoso.com", "mona@contoso.com", "sam@fabrikam.com"],
    rest: ""
  })
})

it("keeps every word that isn’t part of a name and its address", () => {
  expect(splitAddresses("Kat bob@contoso.com")).toEqual({ addresses: ["bob@contoso.com"], rest: "Kat" })
  expect(splitAddresses("kat, Bob Ross <bob@contoso.com>")).toEqual({ addresses: ["bob@contoso.com"], rest: "kat" })
  expect(splitAddresses("kat\nBob <bob@contoso.com>")).toEqual({ addresses: ["bob@contoso.com"], rest: "kat" })
  expect(splitAddresses("Kat <kat@> lee@contoso.com")).toEqual({ addresses: ["lee@contoso.com"], rest: "kat@" })
  expect(splitAddresses("kat@contoso")).toEqual({ addresses: [], rest: "kat@contoso" })
})

it("finds the addresses that aren’t at one of the organization’s domains", () => {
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
