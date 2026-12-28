import type { User } from "@workos-inc/node"

/** Someone who has never said their name goes by their address. */
export const nameOf = ({ name, firstName, lastName, email }: User) =>
  name || [firstName, lastName].filter(Boolean).join(" ") || email
