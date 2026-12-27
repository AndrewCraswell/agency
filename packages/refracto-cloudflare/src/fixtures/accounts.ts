import type { ConnectedAccount } from "../signIn.ts"

/** Someone's account at one service, whose token never ends. */
export const accountAt = (host: string, name: string, token: string | null): ReadonlyMap<string, ConnectedAccount> =>
  new Map([[host, { name, findToken: async () => token }]])
