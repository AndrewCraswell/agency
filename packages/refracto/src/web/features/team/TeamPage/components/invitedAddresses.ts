import { uniq } from "es-toolkit"
import { z } from "zod"

const addressSchema = z.email()

export const isAddress = (text: string) => addressSchema.safeParse(text).success

/** Takes apart what someone typed or pasted, such as a line from an email. */
export function splitAddresses(text: string): string[] {
  return uniq(
    text
      .split(/[\s,;<>"]+/u)
      .filter((part) => part.includes("@"))
      .map((part) => part.toLowerCase())
  )
}

const domainOf = (address: string) => address.slice(address.lastIndexOf("@") + 1).toLowerCase()

/** Finds the addresses that don't belong to the company. */
export function findOutside(addresses: readonly string[], companyDomains: readonly string[]): string[] {
  return addresses.filter((address) => !companyDomains.includes(domainOf(address)))
}

/** The company's own domains. Until one is verified, that is the one of the person who invites. */
export function listOwnDomains(
  domains: readonly { name: string; state: string }[],
  ownAddress: string | null | undefined
): string[] {
  const verified = domains.flatMap(({ name, state }) => (state === "verified" ? [name.toLowerCase()] : []))

  return verified.length === 0 && ownAddress ? [domainOf(ownAddress)] : verified
}
