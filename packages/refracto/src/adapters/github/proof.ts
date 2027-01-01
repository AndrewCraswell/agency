import { z } from "zod"
import type { RunProof } from "../../contracts/ciProvider.ts"
import type { Repository } from "../../contracts/repository.ts"
import { createNoteReader } from "../signedNote.ts"

const ISSUER = "https://token.actions.githubusercontent.com"

/** GitHub's notes last five minutes. */
const VALID_MS = 4 * 60 * 1000

const readNote = createNoteReader({ issuer: ISSUER, keysUrl: `${ISSUER}/.well-known/jwks` })
const answerSchema = z.object({ value: z.string() })
const claimsSchema = z.object({ repository: z.string(), repository_id: z.string() })

/**
 * Asks GitHub to sign a note that says which repository this workflow belongs to. The job needs the permission
 * `id-token: write`, which GitHub never gives to a pull request from a fork.
 */
export async function requestGithubProof(audience: string, environment: NodeJS.ProcessEnv): Promise<RunProof> {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret } = environment

  if (!url || !secret) {
    throw new Error(
      "GitHub didn't let this job show which repository it belongs to. Give the job the permission `id-token: write` in its workflow."
    )
  }

  const address = new URL(url)
  address.searchParams.set("audience", audience)
  const response = await fetch(address, { headers: { authorization: `Bearer ${secret}` } })

  if (!response.ok) {
    throw new Error(`GitHub didn't say which repository this is. It answered with ${response.status}.`)
  }

  return { value: answerSchema.parse(await response.json()).value, validMs: VALID_MS }
}

export async function checkGithubProof(
  proof: string,
  audience: string,
  purpose: "publish" | "capture" = "capture"
): Promise<Repository | null> {
  const claims = await readNote(proof, audience)

  if (!claims) {
    return null
  }

  const { repository, repository_id: id } = claimsSchema.parse(claims)

  if (purpose === "publish" && !canPublish(repository, claims)) {
    return null
  }

  return { host: "github.com", id, path: repository }
}

/** Only the trusted default-branch publisher may submit runs, including runs from forks. */
function canPublish(repository: string, claims: NonNullable<Awaited<ReturnType<typeof readNote>>>) {
  const result = z
    .object({
      event_name: z.literal("workflow_run"),
      ref: z.string().startsWith("refs/heads/"),
      workflow_ref: z.string(),
      job_workflow_ref: z.string()
    })
    .safeParse(claims)

  if (!result.success) {
    return false
  }

  const { ref, workflow_ref, job_workflow_ref } = result.data
  const root = repository + "/.github/workflows/"

  if (workflow_ref !== root + "refracto-publish.yml@" + ref) {
    return false
  }

  if (
    job_workflow_ref !== root + "refracto-dashboard.yml@" + ref &&
    !/^betterapps-hq\/refracto-action\/\.github\/workflows\/dashboard\.yml@(?:refs\/tags\/v\d+(?:\.\d+\.\d+)?|[a-f0-9]{40})$/.test(
      job_workflow_ref
    )
  ) {
    return false
  }

  return true
}
