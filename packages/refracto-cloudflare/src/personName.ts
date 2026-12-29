import type { User } from "@workos-inc/node"

/** Someone who has never said their name goes by their address. */
export const nameOf = ({ name, firstName, lastName, email }: User) =>
  name || [firstName, lastName].filter(Boolean).join(" ") || email

/** What other people see. Not all of them may learn the address of someone who goes by it. */
export const shownName = (name: string): string => name.replaceAll(/(?<=[^\s@<>])@[^\s@<>]+/g, "")
