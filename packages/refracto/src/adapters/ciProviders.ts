import type { CiProvider } from "../contracts/ciProvider.ts"
import { githubActions } from "./github/actions.ts"

/** Every CI service that Refracto knows. */
const PROVIDERS: readonly CiProvider[] = [githubActions()]

/** Finds the CI service that this process runs on, or returns null on a person's computer. */
export function findCiProvider(environment: NodeJS.ProcessEnv = process.env): CiProvider | null {
  return PROVIDERS.find((provider) => provider.detect(environment)) ?? null
}
