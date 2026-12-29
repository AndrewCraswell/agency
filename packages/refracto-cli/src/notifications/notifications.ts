import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import { describeEvent } from "@better-apps/refracto/review/describeEvent"
import { openExternally } from "../openExternally.ts"
import { findTextStream, print, printJson } from "../output.ts"
import { openAccount, type DashboardAccount } from "../project/openAccount.ts"
import { repeatOption } from "../repeatOption.ts"
import { saveChange } from "../saveChange.ts"
import { drawNotifications, type NotificationOnScreen } from "../screens/drawNotifications.ts"
import type { NextCommand } from "../screens/page.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { cleanText, describeAge, firstLine } from "../viewRun.ts"
import { whileAsking } from "../whileAsking.ts"
import {
  addressOf,
  countUnread,
  findNotifications,
  markRead,
  readNotifications,
  shortNameOf,
  type Notification
} from "./openNotifications.ts"

/** They fit in most windows. */
const USUAL_COUNT = 10

export interface NotificationFlags {
  json?: boolean | undefined
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date(), openBrowser: openExternally }

/** Lists what reached someone, from every project. */
export async function listNotifications(
  { json = false, limit = USUAL_COUNT }: NotificationFlags & { limit?: number | undefined },
  { keys, now }: Pick<typeof PARTS, "keys" | "now"> = PARTS
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function load() {
    const account = await openAccount(keys)

    const [unread, { notifications, hasMore }] = await Promise.all([
      countUnread(account),
      readNotifications(account, (found) => found.length >= limit)
    ])

    return {
      account,
      unread,
      shown: notifications.slice(0, limit),
      hasMore: hasMore || notifications.length > limit
    }
  }

  const { account, unread, shown, hasMore } = await whileAsking("Getting your notifications", terminal, output, load())

  if (json) {
    printJson({
      unread,
      notifications: shown.map((notification) => describeForScripts(notification, account)),
      hasMore
    })

    return
  }

  const view = {
    unread,
    notifications: shown.map((notification) => describeOnScreen(notification, now())),
    next: suggestNext(shown, { unread, limit, hasMore })
  }

  print(drawNotifications(view, terminal))
}

/** Marks some notifications as read, or all of them. */
export async function readThem(
  names: readonly string[],
  { all = false, json }: NotificationFlags & { all?: boolean | undefined },
  { keys }: Pick<typeof PARTS, "keys"> = PARTS
): Promise<void> {
  if (all === names.length > 0) {
    throw new CommandError("Name the notifications to mark as read, or use --all.", {
      code: "namesNeeded",
      next: "refracto notifications",
      nextReason: "See what each one is called"
    })
  }

  await saveChange({ json }, async () => {
    const account = await openAccount(keys)
    const found = all ? [] : await findNotifications(account, names)
    await Promise.all(all ? [markRead(account, null)] : found.map((notification) => markRead(account, notification)))

    return {
      answer: { read: all ? "all" : found.map(({ id }) => id) },
      view: {
        title: all ? "Marked everything as read" : `Marked ${plural(found.length, "notification")} as read`,
        items: found.map((notification) => ({
          name: firstLine(describeEvent(notification)),
          detail: firstLine(notification.about)
        })),
        next: []
      }
    }
  })
}

/** Opens what a notification is about in the browser, and marks it as read. */
export async function openNotification(
  name: string,
  { json, browser = true }: NotificationFlags & { browser?: boolean | undefined },
  { keys, openBrowser }: Pick<typeof PARTS, "keys" | "openBrowser"> = PARTS
): Promise<void> {
  await saveChange({ json }, async () => {
    const account = await openAccount(keys)
    const [notification] = await findNotifications(account, [name])
    const address = addressOf(account, notification!)
    await markRead(account, notification!)

    if (browser) {
      openBrowser(address, () => print("No browser opened. Open the address yourself."))
    }

    return {
      answer: { address },
      view: { title: firstLine(describeEvent(notification!)), items: [{ name: address, detail: "" }], next: [] }
    }
  })
}

/** The README explains every field. */
function describeForScripts(notification: Notification, account: DashboardAccount) {
  const { id, kind, by, createdAt, isUnread, project, run, conversation, about, text } = notification

  return {
    id,
    kind,
    by: by.name,
    createdAt,
    unread: isUnread,
    project: { id: project.id, name: project.name },
    run: { id: run.id, title: run.title },
    comment: conversation?.id ?? null,
    story: conversation?.place?.changeId ?? null,
    about,
    text,
    address: addressOf(account, notification)
  }
}

/** Other people wrote it, so nothing in it may control the terminal. */
function describeOnScreen(notification: Notification, now: Date): NotificationOnScreen {
  const { about, createdAt, isUnread, project, text } = notification

  return {
    name: firstLine(shortNameOf(notification)),
    event: firstLine(describeEvent(notification)),
    age: describeAge(createdAt, now),
    isNew: isUnread,
    text: text === null ? null : cleanText(text).replaceAll(/[\s\p{Cc}]+/gu, " "),
    details: [about, project.name].map(firstLine)
  }
}

function suggestNext(
  shown: readonly Notification[],
  { unread, limit, hasMore }: { unread: number; limit: number; hasMore: boolean }
): NextCommand[] {
  const first = shown.find(({ isUnread }) => isUnread) ?? shown[0]

  return [
    ...(first ? [suggestAnswer(first)] : []),
    ...(unread > 0 ? [{ command: "refracto notifications read --all", reason: "Mark everything as read" }] : []),
    ...(hasMore
      ? [{ command: `refracto notifications${repeatOption("limit", limit * 2)}`, reason: "See older ones" }]
      : [])
  ]
}

const suggestAnswer = (notification: Notification): NextCommand => ({
  command: `refracto notifications open ${shortNameOf(notification)}`,
  reason: notification.kind === "review" ? "Review it in the browser" : "Answer in the browser"
})
