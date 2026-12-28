import type { ConnectionAttempt, HostAccount, HostAccounts } from "@better-apps/refracto/contracts/hostAccounts"

const HOUR = 60 * 60_000

/** Stands in for a service with accounts. Each code and each renewal key works once. */
export function openForge() {
  let round = 0
  const used = new Set<string>()
  const disconnected: string[] = []
  const attempts: Pick<ConnectionAttempt, "codeVerifier" | "returnAddress">[] = []
  const trouble = { isSilent: false, isOver: false }

  function next(name: string): HostAccount {
    round += 1

    return { name, token: `token-${round}`, expiresAt: Date.now() + 8 * HOUR, renewalKey: `next-${round}` }
  }

  async function takeOnce(key: string, name: string): Promise<HostAccount | null> {
    if (trouble.isSilent) {
      throw new Error("Forge is down")
    }

    if (used.has(key) || trouble.isOver) {
      return null
    }

    used.add(key)

    return next(name)
  }

  const accounts: HostAccounts = {
    name: "Forge",
    findStartPage: async ({ returnAddress, state, choosesAccount }) =>
      `https://forge.example/${choosesAccount ? "choose" : "agree"}?back=${returnAddress}&state=${state}`,
    connect(code, attempt) {
      attempts.push(attempt)

      return takeOnce(code, "ada-on-forge")
    },
    renew: ({ name, renewalKey }) => takeOnce(renewalKey!, name),
    async disconnect(token) {
      if (trouble.isSilent) {
        throw new Error("Forge is down")
      }

      disconnected.push(token)
    }
  }

  return { accounts, attempts, disconnected, trouble, renewals: () => round - 1 }
}
