import { partition, uniq } from "es-toolkit"
import { z } from "zod"

const addressSchema = z.email()

export const isAddress = (text: string) => addressSchema.safeParse(text).success

/** The words in front of an address in angle brackets, on the same line, such as in "Kat Larsson <kat@contoso.com>". */
const NAME_AND_ADDRESS =
  /(?<![^\s,;<>])(?:"[^"\n]*"|(?:[^\s,;<>@]+[^\S\n]+)*[^\s,;<>@]*)[^\S\n]*<([^<>\n]*@[^<>\n]*)>/gu

/** Takes apart what someone typed or pasted, such as a line from an email. The rest is every word that isn't an address. */
export function splitAddresses(text: string) {
  const words = text
    .replaceAll(NAME_AND_ADDRESS, " $1 ")
    .split(/[\s,;<>"]+/u)
    .filter(Boolean)

  const [addresses, others] = partition(words, isAddress)

  return { addresses: uniq(addresses.map((address) => address.toLowerCase())), rest: others.join(" ") }
}

const domainOf = (address: string) => address.slice(address.lastIndexOf("@") + 1).toLowerCase()

/** Finds the addresses that don't belong to the organization. */
export function findOutside(addresses: readonly string[], organizationDomains: readonly string[]): string[] {
  return addresses.filter((address) => !organizationDomains.includes(domainOf(address)))
}

/** The organization's own domains. Until one is verified, that is the one of the person who invites. */
export function listOwnDomains(
  domains: readonly { name: string; state: string }[],
  ownAddress: string | null | undefined
): string[] {
  const verified = domains.flatMap(({ name, state }) => (state === "verified" ? [name.toLowerCase()] : []))

  return verified.length === 0 && ownAddress ? [domainOf(ownAddress)] : verified
}
