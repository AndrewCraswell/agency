import { githubActions } from "../adapters/githubActions.ts"
import type { CiProvider } from "../contracts/ciProvider.ts"

const PROVIDERS: readonly CiProvider[] = [githubActions()]

/** Finds the CI service that this process runs on, or returns null on a person's computer. */
export function findCiProvider(): CiProvider | null {
  return PROVIDERS.find((provider) => provider.detect(process.env)) ?? null
}
