import { CommandError } from "@better-apps/refracto/commandError"
import { runAddress, storyAddress } from "@better-apps/refracto/reviewAddress"
import { z } from "zod"
import type { DashboardAccount } from "../project/openAccount.ts"
import { MOST_LISTED } from "./mostListed.ts"

const notificationSchema = z.object({
  id: z.string(),
  kind: z.enum(["mention", "reply", "resolved", "review"]),
  by: z.object({ name: z.string() }),
  createdAt: z.string(),
  isUnread: z.boolean(),
  project: z.object({ id: z.string(), name: z.string() }),
  run: z.object({ id: z.string(), title: z.string() }),
  conversation: z
    .object({ id: z.string(), place: z.object({ changeId: z.string(), shotId: z.string() }).nullable() })
    .nullable(),
  about: z.string(),
  text: z.string().nullable()
})

const pageSchema = z.object({ notices: z.array(notificationSchema), next: z.string().nullable() })

export type Notification = z.infer<typeof notificationSchema>

const LIST = "/api/notifications"

/** Enough to tell someone's notifications apart, and short enough to type. */
const SHORT_NAME_LENGTH = 6

/** What people call a notification. A number would mean another one as soon as something new arrives. */
export const shortNameOf = ({ id }: Notification) => id.slice(-SHORT_NAME_LENGTH)

/** Reads the newest notifications until there are enough of them. */
export async function readNotifications(
  { read }: DashboardAccount,
  hasEnough: (found: readonly Notification[]) => boolean
): Promise<{ notifications: readonly Notification[]; hasMore: boolean }> {
  async function readFrom(after: string | null, found: readonly Notification[]): ReturnType<typeof readNotifications> {
    const query = after === null ? "" : `?${new URLSearchParams({ after }).toString()}`
    const { notices, next } = await read(`${LIST}${query}`, pageSchema)
    const notifications = [...found, ...notices]

    return next === null || hasEnough(notifications)
      ? { notifications, hasMore: next !== null }
      : readFrom(next, notifications)
  }

  return readFrom(null, [])
}

export async function countUnread({ read }: DashboardAccount): Promise<number> {
  const { count } = await read(`${LIST}/unread`, z.object({ count: z.number() }))

  return count
}

/** Without a notification, it marks all of them. */
export async function markRead({ ask }: DashboardAccount, notification: Notification | null): Promise<void> {
  await ask(`${LIST}/read`, { method: "POST", body: { id: notification?.id ?? null } })
}

/**
 * Finds notifications by the short name from the list, or by the whole ID. Fails when one of them is missing. Two can have
 * the same short name, so it looks through everything that the list can show before it trusts one.
 */
export async function findNotifications(
  account: DashboardAccount,
  names: readonly string[]
): Promise<readonly Notification[]> {
  const isCalled = (name: string) => (one: Notification) => one.id === name || shortNameOf(one) === name

  const { notifications } = await readNotifications(account, (found) => {
    const hasAll = names.every((name) => found.some(isCalled(name)))
    const areWhole = names.every((name) => found.some(({ id }) => id === name))

    return areWhole || (hasAll && found.length >= MOST_LISTED)
  })

  return [...new Set(names)].map((name) => {
    const [found, another] = notifications.filter(isCalled(name))

    if (!found) {
      throw new CommandError(`You have no notification ${name}.`, {
        code: "notificationNotFound",
        next: "refracto notifications",
        nextReason: "See the newest ones"
      })
    }

    if (another) {
      throw new CommandError(`Two notifications end with ${name}. Use the whole ID, which --json shows.`, {
        code: "notificationNotFound"
      })
    }

    return found
  })
}

/** Where the dashboard shows what a notification is about. */
export function addressOf({ address }: DashboardAccount, { project, run, conversation }: Notification): string {
  const page = runAddress(`${address}/projects/${project.id}`, run.id)

  if (!conversation) {
    return page
  }

  const { id, place } = conversation
  const query = new URLSearchParams({ ...(place && { mode: place.shotId }), comments: "open", comment: id })

  return `${place ? storyAddress(page, place.changeId) : page}?${query.toString()}`
}
