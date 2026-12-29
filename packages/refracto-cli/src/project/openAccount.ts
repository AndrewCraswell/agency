import { CommandError } from "@better-apps/refracto/commandError"
import type { z } from "zod"
import { checkAccess } from "../signIn/account.ts"
import { askAs } from "../signIn/askAs.ts"
import { readAnswer } from "../signIn/askDashboard.ts"
import type { KeyStore } from "../signIn/keyStore.ts"
import { readSignIn, type SavedSignIn } from "../signIn/savedSignIn.ts"
import type { ProjectQuestion } from "./openDashboard.ts"

/** Reading a large repository takes the dashboard a while. */
const TIMEOUT_MS = 30_000

/** The dashboard, for what belongs to no project, or to one that this folder doesn't have. */
export interface DashboardAccount {
  /** Such as `https://app.refracto.dev`. */
  address: string
  /** Asks as the person who is signed in. Fails when the dashboard refuses the question. */
  ask(this: void, path: string, question?: ProjectQuestion): Promise<Response>
  read<Answer>(this: void, path: string, schema: z.ZodType<Answer>): Promise<Answer>
}

export async function openAccount(keys: KeyStore): Promise<DashboardAccount> {
  const signIn = await needSignIn(keys)

  async function ask(path: string, question?: ProjectQuestion): Promise<Response> {
    const response = await askAs(signIn, path, { ...question, timeoutMs: TIMEOUT_MS }, keys)
    await checkAccess(signIn, response)

    return response
  }

  return {
    address: signIn.address,
    ask,
    read: async (path, schema) => readAnswer(await ask(path), schema, signIn.address)
  }
}

/** Reads who is signed in. Fails when nobody is. */
export async function needSignIn(keys: KeyStore): Promise<SavedSignIn> {
  const signIn = await readSignIn(keys)

  if (!signIn) {
    throw new CommandError("Sign in to use the dashboard.", {
      code: "signInNeeded",
      next: "refracto login",
      nextReason: "Sign in with your browser"
    })
  }

  return signIn
}
