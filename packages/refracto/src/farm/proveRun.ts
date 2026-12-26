import { findCiProvider } from "../adapters/ciProviders.ts"
import type { RunProof } from "../contracts/ciProvider.ts"

type AskedProof = RunProof & { askedAt: number }

/**
 * Lets a run show the farm which repository it belongs to, without a key. The CI service says so. The returned function asks
 * for another proof when the last one gets old.
 */
export function proveRun(audience: string, environment: NodeJS.ProcessEnv = process.env): () => Promise<string> {
  let latest: Promise<AskedProof> | null = null

  async function ask(): Promise<AskedProof> {
    const provider = findCiProvider(environment)

    if (!provider) {
      throw new Error("The farm needs a key. Pass `key` to `farmAt`.")
    }

    const askedAt = Date.now()

    return { ...(await provider.requestProof(audience, environment)), askedAt }
  }

  function renew(): Promise<AskedProof> {
    const asked = ask()
    latest = asked

    // The next request then asks again.
    asked.catch(() => {
      latest = null
    })

    return asked
  }

  return async () => {
    const current = latest ?? renew()
    const { value, askedAt, validMs } = await current

    if (Date.now() - askedAt <= validMs) {
      return value
    }

    // Several requests can notice this at the same time, and one new proof is enough for all of them.
    return (await (latest === current || !latest ? renew() : latest)).value
  }
}
