import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { readCount } from "../readOption.ts"

/** Each 20 are another question to the dashboard. */
const MOST_LISTED = 200

export const notifications = defineGroup({
  meta: { description: "See who mentioned you, answered you, or asked for a review" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List what is new in all your projects",
      args: { limit: { type: "string", valueHint: "number", description: "How many to list, instead of 10" } },
      run: async ({ args: { limit, ...args } }) => {
        const command = await import("../notifications/notifications.ts")
        await command.listNotifications({ ...args, limit: readCount("limit", limit, MOST_LISTED) })
      }
    }),
    open: defineCommand({
      description: "Open what one is about in the browser, and mark it as read",
      args: {
        notification: {
          type: "positional",
          required: true,
          description: "What the list calls it, such as 3f2a1c, or its ID"
        },
        browser: { type: "boolean", default: true, negativeDescription: "Print the address without opening it" }
      },
      run: async ({ args: { notification, ...args } }) => {
        const command = await import("../notifications/notifications.ts")
        await command.openNotification(notification, args)
      }
    }),
    read: defineCommand({
      description: "Mark notifications as read",
      args: {
        notifications: {
          type: "positional",
          required: false,
          valueHint: "notifications...",
          description: "What the list calls them, such as 3f2a1c, or their IDs"
        },
        all: { type: "boolean", description: "Mark everything as read" }
      },
      run: async ({ args }) => {
        const command = await import("../notifications/notifications.ts")
        await command.readThem(args._, args)
      }
    })
  }
})
