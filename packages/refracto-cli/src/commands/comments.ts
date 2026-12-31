import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { EXAMPLE_CAPTURE, PROJECT, RUN } from "./sharedArguments.ts"

const COMMENT = {
  type: "positional",
  required: true,
  description: "The number of a comment, such as 2, or its ID"
} as const

const COMMENTS = {
  type: "positional",
  required: false,
  valueHint: "comments...",
  description: "The numbers of comments, such as 2, or their IDs"
} as const

const MESSAGE = {
  type: "positional",
  required: true,
  description: "The number of a comment or an answer, such as 2 or 2.1"
} as const

const AT = {
  type: "string",
  valueHint: "place",
  description: "A spot in the picture, such as 24,16, or an area, such as 24,16,200,40. In pixels from the top left"
} as const

const MENTION = {
  type: "string",
  valueHint: "people",
  description: "People and teams to mention, with commas in between"
} as const

const PICTURE = { type: "string", valueHint: "file", description: "A PNG file to add" } as const

export const comments = defineGroup({
  meta: { description: "Read what people say about a run, answer, and resolve" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List the comments on a run. Without --run, on the newest one",
      args: { run: RUN, all: { type: "boolean", description: "List the resolved ones, too" }, project: PROJECT },
      run: async ({ args }) => {
        const command = await import("../comments/comments.ts")
        await command.listComments(args)
      }
    }),
    add: defineCommand({
      description: "Comment on a run, a story, or a place in its picture",
      args: {
        text: { type: "positional", required: true, description: "What to say" },
        story: {
          type: "string",
          valueHint: "story",
          description: `The story it is about, such as button--primary, or ${EXAMPLE_CAPTURE} for one mode`
        },
        at: AT,
        block: { type: "boolean", description: "Nobody can approve until someone resolves it" },
        mention: MENTION,
        picture: PICTURE,
        run: RUN,
        project: PROJECT
      },
      run: async ({ args: { text, ...args } }) => {
        const command = await import("../comments/comments.ts")
        await command.addComment(text, args)
      }
    }),
    reply: defineCommand({
      description: "Answer a comment. A resolved one is open again after that",
      args: {
        comment: COMMENT,
        text: { type: "positional", required: true, description: "What to say" },
        mention: MENTION,
        picture: PICTURE,
        run: RUN,
        project: PROJECT
      },
      run: async ({ args: { comment, text, ...args } }) => {
        const command = await import("../comments/comments.ts")
        await command.replyToComment(comment, text, args)
      }
    }),
    resolve: defineCommand({
      description: "Resolve comments",
      args: { comments: COMMENTS, run: RUN, project: PROJECT },
      run: async ({ args }) => {
        const command = await import("../comments/comments.ts")
        await command.updateComments(args._, {
          ...args,
          title: (count) => `Resolved ${count}`,
          update: { isResolved: true }
        })
      }
    }),
    reopen: defineCommand({
      description: "Open resolved comments again",
      args: { comments: COMMENTS, run: RUN, project: PROJECT },
      run: async ({ args }) => {
        const command = await import("../comments/comments.ts")
        await command.updateComments(args._, {
          ...args,
          title: (count) => `Opened ${count} again`,
          update: { isResolved: false }
        })
      }
    }),
    block: defineCommand({
      description: "Let comments block the approval until someone resolves them",
      args: {
        comments: COMMENTS,
        off: { type: "boolean", description: "Don't let them block it anymore" },
        run: RUN,
        project: PROJECT
      },
      run: async ({ args: { off = false, ...args } }) => {
        const command = await import("../comments/comments.ts")
        await command.updateComments(args._, {
          ...args,
          title: (count) => (off ? `Unblocked approval for ${count}` : `Blocked approval with ${count}`),
          update: { isBlocking: !off }
        })
      }
    }),
    read: defineCommand({
      description: "Mark comments as read",
      args: {
        comments: COMMENTS,
        off: { type: "boolean", description: "Mark them as unread" },
        run: RUN,
        project: PROJECT
      },
      run: async ({ args: { off = false, ...args } }) => {
        const command = await import("../comments/comments.ts")
        await command.updateComments(args._, {
          ...args,
          title: (count) => `Marked ${count} as ${off ? "unread" : "read"}`,
          update: { isUnread: off }
        })
      }
    }),
    edit: defineCommand({
      description: "Change what you wrote, or move a comment in its picture",
      args: {
        comment: MESSAGE,
        text: { type: "positional", required: false, description: "The new text" },
        at: AT,
        mention: MENTION,
        run: RUN,
        project: PROJECT
      },
      run: async ({ args: { comment, text, ...args } }) => {
        const command = await import("../comments/comments.ts")
        await command.editComment(comment, text, args)
      }
    }),
    delete: defineCommand({
      description: "Delete what you wrote",
      args: {
        comment: MESSAGE,
        undo: { type: "boolean", description: "Bring it back. Works for 10 minutes" },
        run: RUN,
        project: PROJECT
      },
      run: async ({ args: { comment, ...args } }) => {
        const command = await import("../comments/comments.ts")
        await command.deleteComment(comment, args)
      }
    }),
    react: defineCommand({
      description: "React to a comment with an emoji",
      args: {
        comment: MESSAGE,
        emoji: { type: "positional", required: true, description: "Such as 👍" },
        off: { type: "boolean", description: "Take your reaction back" },
        run: RUN,
        project: PROJECT
      },
      run: async ({ args: { comment, emoji, ...args } }) => {
        const command = await import("../comments/comments.ts")
        await command.reactToComment(comment, emoji, args)
      }
    })
  }
})
