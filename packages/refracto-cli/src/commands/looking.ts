import { CommandError } from "@better-apps/refracto/commandError"
import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { openExternally } from "../openExternally.ts"
import { openProject } from "../openProject.ts"
import { print, printJson } from "../output.ts"
import { RUN_STATES } from "../project/searchRuns.ts"
import { readChoice, readCount } from "../readOption.ts"
import { repeatOption } from "../repeatOption.ts"
import { FOUND_KINDS, PROJECT, RUN, RUN_NAME, STORIES } from "./sharedArguments.ts"

const DEFAULT_PORT = 6116

/** Each run costs the dashboard a large file to read. */
const MOST_LISTED = 200

export const open = defineCommand({
  description: "Review runs in the browser",
  args: {
    story: { type: "positional", required: false, description: "The story to open in the newest run" },
    port: { type: "string", valueHint: "number", description: `The port to use instead of ${DEFAULT_PORT}` },
    browser: { type: "boolean", default: true, negativeDescription: "Print the address without opening it" }
  },
  run: async ({ args: { browser, json, story, ...args } }) => {
    const port = readCount("port", args.port) ?? DEFAULT_PORT
    const project = await openProject()
    const page = story === undefined ? "" : await findPage(story)
    const url = `${(await project.openApp(port)).replace(/\/$/, "")}${page}`
    print(`Refracto is open at ${url}. Press Ctrl+C to stop it.`)

    if (json) {
      printJson({ url })
    }

    if (browser) {
      openExternally(url, () => print("No browser opened. Open the address yourself."))
    }
  }
})

/** Most of the command line works without this code, so it only loads for a story. */
async function findPage(story: string): Promise<string> {
  const { findStoryPage } = await import("../storyPage.ts")

  return findStoryPage(story)
}

const listRuns = defineCommand({
  description: "List the runs in the dashboard",
  args: {
    branch: { type: "string", valueHint: "branch", description: "Only runs of this branch" },
    author: { type: "string", valueHint: "name", description: "Only runs of this person, by name or email address" },
    state: { type: "string", valueHint: "state", description: `Only runs with this state: ${RUN_STATES.join(", ")}` },
    before: { type: "string", valueHint: "run", description: "Only runs that are older than this one" },
    limit: { type: "string", valueHint: "number", description: "How many to list, instead of 20" },
    project: PROJECT
  },
  run: async ({ args: { state, limit, ...args } }) => {
    const command = await import("../runs.ts")

    return command.listRuns({
      ...args,
      state: readChoice("state", state, RUN_STATES),
      limit: readCount("limit", limit, MOST_LISTED)
    })
  }
})

export const runs = defineGroup({
  meta: { description: "List the runs in the dashboard, or start one" },
  default: "list",
  subCommands: {
    list: listRuns,
    start: defineCommand({
      description: "Start a run for a branch that is pushed",
      args: {
        branch: { type: "positional", required: false, description: "The branch, if it isn't the one of this folder" },
        setUp: {
          type: "boolean",
          description: "Open a pull request that lets people start runs, instead of starting one"
        },
        project: PROJECT
      },
      run: async ({ args: { branch, setUp, ...args } }) => {
        if (setUp && branch !== undefined) {
          throw new CommandError("--set-up is about every branch, so leave out the name.", { code: "unexpectedName" })
        }

        const command = await import("../startRun.ts")
        await (setUp ? command.allowStarting(args) : command.startRun(branch, args))
      }
    }),
    again: defineCommand({
      description: "Start a run again, such as one that stopped",
      args: { run: { type: "positional", required: true, description: RUN_NAME }, project: PROJECT },
      run: async ({ args: { run, ...args } }) => {
        const command = await import("../startRun.ts")
        await command.runAgain(run, args)
      }
    })
  }
})

export const accessibility = defineCommand({
  description: "List the accessibility issues of the project, or of one story",
  args: {
    story: { type: "positional", required: false, description: "A story ID, to see each element of its issues" },
    rule: { type: "string", valueHint: "rule", description: "Only issues with this rule, such as color-contrast" },
    run: RUN,
    project: PROJECT
  },
  run: async ({ args: { story, run, ...args } }) => {
    if (story !== undefined) {
      const command = await import("../storyIssues.ts")

      return command.showStoryIssues(story, { ...args, run })
    }

    if (run !== undefined) {
      throw new CommandError("Name a story to see its issues in a run.", {
        code: "invalidOption",
        next: `refracto status${repeatOption("run", run)}`
      })
    }

    const command = await import("../accessibility.ts")
    await command.listProblems(args)
  }
})

export const components = defineGroup({
  meta: { description: "List the components, or show one with its stories and changes" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List the components of the project",
      args: {
        find: { type: "string", valueHint: "text", description: "Only components with this in their name" },
        project: PROJECT
      },
      run: async ({ args }) => {
        const command = await import("../components.ts")
        await command.listComponents(args)
      }
    }),
    show: defineCommand({
      description: "Show how a component looks, its stories, and how it changed",
      args: {
        component: { type: "positional", required: true, description: "The name or ID of a component" },
        project: PROJECT
      },
      run: async ({ args: { component, ...args } }) => {
        const command = await import("../components.ts")
        await command.showComponent(component, args)
      }
    })
  }
})

export const search = defineCommand({
  description: "Find pull requests, commits, components, stories, projects, and teams",
  args: {
    text: { type: "positional", required: true, valueHint: "text...", description: "What to look for in the names" },
    kind: { type: "string", valueHint: "kind", description: `Only one kind: ${FOUND_KINDS.join(", ")}` },
    project: PROJECT
  },
  run: async ({ args: { kind, _: words, json, project } }) => {
    const command = await import("../search.ts")
    await command.search(words, { json, project, kind: readChoice("kind", kind, FOUND_KINDS) })
  }
})

export const pictures = defineCommand({
  description: "Save pictures as files: before, after, and the difference",
  args: {
    stories: STORIES,
    all: { type: "boolean", description: "Every story, and not only those that changed" },
    run: RUN,
    project: PROJECT
  },
  run: async ({ args }) => {
    const command = await import("../pictures.ts")
    await command.savePictures(args._, args)
  }
})

export const diff = defineCommand({
  description: "Compare any two PNG files, and save a picture with the changes in red",
  args: {
    before: { type: "positional", required: true, description: "The older picture" },
    after: { type: "positional", required: true, description: "The newer picture" },
    output: {
      type: "string",
      valueHint: "file",
      description: "Where to save the changes, if not next to the newer picture"
    }
  },
  run: async ({ args: { before, after, output, json } }) => {
    const command = await import("../diff.ts")

    return command.diff(before, after, { output, json })
  }
})
