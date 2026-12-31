import { CommandError } from "@better-apps/refracto/commandError"
import { defineCommand } from "../defineCommand.ts"
import { readCount } from "../readOption.ts"
import { EXAMPLE_CAPTURE, PROJECT, RUN, STORIES } from "./sharedArguments.ts"

/** Whether a command is about a run in the dashboard, and not about the newest one on this computer. */
const isOtherRun = ({ run, project }: { run?: string | undefined; project?: string | undefined }) =>
  run !== undefined || project !== undefined

const ALL = { type: "boolean", description: "Decide on every story" } as const

const UNDO = { type: "boolean", description: "Take your whole review back. Needs --run" } as const

interface UndoArguments {
  _: readonly string[]
  all?: boolean | undefined
  json?: boolean | undefined
  note?: string | undefined
  project?: string | undefined
  run?: string | undefined
}

async function takeBack({ _: names, all, json, note, project, run }: UndoArguments): Promise<void> {
  if (names.length > 0 || all || note !== undefined) {
    throw new CommandError("--undo takes your whole review back, so it only goes with --run and --project.", {
      code: "invalidOption"
    })
  }

  if (run === undefined) {
    throw new CommandError("--undo needs --run, because only a review in the dashboard can be taken back.", {
      code: "invalidOption",
      next: "refracto runs"
    })
  }

  const command = await import("../decideInDashboard.ts")

  return command.takeBackThere({ json, project, run })
}

export const status = defineCommand({
  description: "See how the newest run stands, and what is left to review",
  args: {
    run: RUN,
    all: { type: "boolean", description: "List every story to look at, and not only as many as fit" },
    project: PROJECT
  },
  run: async ({ args: { run, all, json, project } }) => {
    if (run === undefined && project === undefined) {
      const command = await import("../status.ts")

      return command.status({ json, all })
    }

    const [{ readOtherRun }, { reportOtherRun }] = await Promise.all([import("../otherRun.ts"), import("../status.ts")])

    return readOtherRun({ run, project }, (other) => reportOtherRun(other, { json, all }))
  }
})

export const show = defineCommand({
  description: "See one story: its pictures, its test, and its accessibility issues",
  args: {
    story: {
      type: "positional",
      required: true,
      description: `A story ID, or one with a mode, such as ${EXAMPLE_CAPTURE}`
    },
    area: { type: "string", valueHint: "number", description: "In a large picture, show another part that changed" },
    run: RUN,
    project: PROJECT
  },
  run: async ({ args: { area, json, project, run, story } }) => {
    const command = await import("../show.ts")

    return command.show(story, { json, area: readCount("area", area), run, project })
  }
})

export const review = defineCommand({
  description: "Go through everything that is open in the newest run",
  args: {},
  run: async ({ args: { json } }) => {
    const command = await import("../review.ts")

    return command.review({ json })
  }
})

export const approve = defineCommand({
  description: "Approve pictures",
  args: { stories: STORIES, all: ALL, undo: UNDO, run: RUN, project: PROJECT },
  run: async ({ args }) => {
    if (args.undo) {
      return takeBack(args)
    }

    if (isOtherRun(args)) {
      const command = await import("../decideInDashboard.ts")

      return command.approveThere(args._, args)
    }

    const command = await import("../decide.ts")

    return command.approve(args._, args)
  }
})

export const reject = defineCommand({
  description: "Reject pictures and new accessibility issues",
  args: {
    stories: STORIES,
    all: ALL,
    note: { type: "string", valueHint: "text", description: "What the author has to change. Needs --run" },
    undo: UNDO,
    run: RUN,
    project: PROJECT
  },
  run: async ({ args }) => {
    if (args.undo) {
      return takeBack(args)
    }

    if (isOtherRun(args)) {
      const command = await import("../decideInDashboard.ts")

      return command.rejectThere(args._, args)
    }

    if (args.note !== undefined) {
      throw new CommandError("--note needs --run, because nobody else sees a run on this computer.", {
        code: "invalidOption"
      })
    }

    const command = await import("../decide.ts")

    return command.reject(args._, args)
  }
})

export const ignore = defineCommand({
  description: "Ignore new accessibility issues, with a reason",
  args: {
    stories: STORIES,
    all: ALL,
    rule: { type: "string", valueHint: "rules", description: "The rules you mean, such as color-contrast,label" },
    reason: { type: "string", valueHint: "text", description: "Why you ignore them. Refracto always needs one" },
    run: RUN,
    project: PROJECT
  },
  run: async ({ args }) => {
    if (isOtherRun(args)) {
      const command = await import("../decideInDashboard.ts")

      return command.ignoreThere(args._, args)
    }

    const command = await import("../decide.ts")

    return command.ignore(args._, args)
  }
})

export const flaky = defineCommand({
  description: "Set stories aside that change on their own",
  args: {
    stories: { ...STORIES, description: "Story IDs, such as button--primary" },
    off: { type: "boolean", description: "Take the mark off again" },
    run: RUN,
    project: PROJECT
  },
  run: async ({ args }) => {
    if (isOtherRun(args)) {
      const command = await import("../decideInDashboard.ts")

      return command.markFlakyThere(args._, args)
    }

    const command = await import("../flaky.ts")

    return command.markFlaky(args._, args)
  }
})
