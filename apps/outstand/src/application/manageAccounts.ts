import type { z } from "zod"
import type { answer, linked, ProviderAction } from "../domain/connections"
import { platformName } from "../domain/connections.ts"
import { sites } from "../domain/model.ts"
import { failure, type Failure } from "./ports.ts"

type Link = { profile: string; connection: string | null }

type Job = { account: string; job: string }

type Overview = z.infer<typeof linked>

type ActionResult = z.infer<typeof answer>

type Connect = Extract<ProviderAction, { action: "connect" }>

type Invite = Extract<ProviderAction, { action: "invite" }>

type Result = ActionResult | Failure

export interface AccountStore {
  link(): Promise<Link | null>
  associate(profileId: string): Promise<void>
  setConnection(previous: string | null, next: string | null): Promise<boolean>
  jobs(): Promise<Job[]>
  isDisconnecting(account: string): Promise<boolean>
  addJob(account: string, job: string): Promise<void>
  finishJob(job: string): Promise<void>
  replaceAccounts(accounts: Overview["accounts"]): Promise<void>
}

export interface AccountGateway {
  jobStatus(job: string): Promise<"running" | "succeeded" | "failed">
  overview(current: string | null, pending: string[]): Promise<Overview>
  accountPlatform(id: string): Promise<string | undefined>
  complete(id: string, choices: string[]): Promise<Result>
  invite(command: Invite): Promise<ActionResult>
  revoke(invitation: string): Promise<ActionResult>
  connect(command: Connect): Promise<{ id: string; answer: ActionResult }>
  disconnect(account: string): Promise<string>
  inspect(account: string, action: "park" | "unpark" | "check" | "blogs"): Promise<Result>
}

export interface AccountProvider {
  createProfile(): Promise<string>
  forProfile(id: string): AccountGateway
}

async function refresh(store: AccountStore, gateway: AccountGateway, current: string | null) {
  const pending: string[] = []
  let failed = false

  for (const { account, job } of await store.jobs()) {
    const state = await gateway.jobStatus(job)

    if (state === "running") {
      pending.push(account)
      continue
    }

    if (state === "failed") {
      failed = true
    }

    await store.finishJob(job)
  }

  const snapshot = await gateway.overview(current, pending)

  if (current && (!snapshot.connection || ["expired", "connected", "failed"].includes(snapshot.status ?? ""))) {
    await store.setConnection(current, null)
  }

  if (failed && !snapshot.warning) {
    snapshot.warning = "An account couldn’t be disconnected. Check its status before trying again."
  }

  await store.replaceAccounts(snapshot.accounts)

  return snapshot
}

export async function manageAccounts(
  store: AccountStore,
  provider: AccountProvider,
  command?: ProviderAction
): Promise<Overview | Result> {
  let link = await store.link()

  if (!link && (command?.action === "invite" || command?.action === "connect") && !command.account) {
    await store.associate(await provider.createProfile())
    link = await store.link()
  }

  if (!link) {
    return command
      ? failure("conflict", "Connect this client first.")
      : { accounts: [], options: [], invites: [], pending: [] }
  }

  const gateway = provider.forProfile(link.profile)
  const current = link.connection

  if (!command) {
    return refresh(store, gateway, current)
  }

  if (command.action === "select") {
    return current === command.connection ? gateway.complete(current, command.options) : failure("conflict")
  }

  if (command.action === "revoke") {
    return gateway.revoke(command.invite)
  }

  const account = command.account

  if (account) {
    let platform: string | undefined

    if (command.action === "connect") {
      platform = command.platform
    } else if (command.action === "invite") {
      platform = command.platforms[0]
    }

    const actual = await gateway.accountPlatform(account)

    if (
      !actual ||
      (platform && platform !== actual) ||
      (command.action === "blogs" && !sites.includes(platformName(actual)))
    ) {
      return failure("forbidden")
    }

    if (await store.isDisconnecting(account)) {
      return failure("conflict")
    }
  }

  switch (command.action) {
    case "invite":
      return gateway.invite(command)
    case "connect": {
      const connection = await gateway.connect(command)

      return (await store.setConnection(current, connection.id)) ? connection.answer : failure("conflict")
    }

    case "disconnect": {
      const job = await gateway.disconnect(command.account)
      await store.addJob(command.account, job)

      return { ok: true }
    }

    case "park":
    case "unpark":
    case "check":
    case "blogs":
      return gateway.inspect(command.account, command.action)
  }
}
