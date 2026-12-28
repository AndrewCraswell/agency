import path from "node:path"
import { writeFileSafely } from "@better-apps/refracto/adapters/files"
import { CommandError } from "@better-apps/refracto/commandError"
import { runCommand } from "@better-apps/refracto/project/processes"
import { findTextStream, print, printJson } from "../output.ts"
import { drawSetup, drawStorybooks, type SetupPart, type SetupView } from "../screens/drawSetup.ts"
import { createLiveLines } from "../terminal/createLiveLines.ts"
import { openKeyboard } from "../terminal/keyboard.ts"
import { readSize, readTerminal } from "../terminal/readTerminal.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { chooseNear, findRepository, findStorybooks, planSetup, type SetupPlan } from "./planSetup.ts"

/** What a shell reports for a command that someone stopped. */
const STOPPED_EXIT_CODE = 130

const FRAME_MS = 100

/** The last lines of what a package manager says have the reason why it failed. */
const REASON_LINES = 6

/** How many Storybooks a message names. */
const NAMED_FOLDERS = 10

const CONFIRM_KEYS = new Set(["return", "enter"])
const CANCEL_KEYS = new Set(["escape", "q"])

/** Runs a program of the project the way that people type it. */
const RUNNERS = { bun: "bunx", npm: "npx", pnpm: "pnpm exec", yarn: "yarn" }

export interface InitFlags {
  json?: boolean
  yes?: boolean
}

/** Adds Refracto to a repository, after someone has seen what it adds. Returns the exit code. */
export async function init({ json = false, yes = false }: InitFlags): Promise<number> {
  const root = await findRepository(process.cwd())
  const here = toFolder(path.relative(root, process.cwd()))
  const storybooks = chooseNear(await findStorybooks(root), here)
  const canAsk = !json && !yes && process.stdin.isTTY && process.stdout.isTTY
  const terminal = await readTerminal(findTextStream())

  if (storybooks.length === 0) {
    throw new CommandError(
      "There is no Storybook in this repository. Refracto takes a picture of each of its stories.",
      {
        code: "storybookNeeded",
        next: "npx storybook@latest init",
        nextReason: "Add Storybook first"
      }
    )
  }

  if (storybooks.length > 1 && !canAsk) {
    throw new CommandError(`This repository has several Storybooks. Name one with --cwd: ${listSome(storybooks)}.`, {
      code: "folderNeeded",
      next: `refracto init --yes --cwd ${toFolder(path.relative(process.cwd(), path.join(root, storybooks[0]!))) || "."}`
    })
  }

  const folder = storybooks.length === 1 ? storybooks[0]! : await askWhich(storybooks, terminal)

  if (folder === null) {
    return STOPPED_EXIT_CODE
  }

  const plan = await planSetup(root, folder)
  const parts = listParts(plan)
  const isThere = parts.every(({ state }) => state === "there")

  if (!isThere && !yes && !canAsk) {
    throw new CommandError("Without a terminal, nobody can agree to what this adds. Say so with --yes.", {
      code: "terminalNeeded",
      next: "refracto init --yes"
    })
  }

  const view: SetupView = {
    name: folder === "" ? path.basename(root) : folder,
    step: isThere ? "done" : "ask",
    parts,
    note: plan.wrongPlaywright
      ? `Refracto needs Playwright 1.62, and this project has ${plan.wrongPlaywright}. Change it before the first run.`
      : null,
    next: listNext(plan, here),
    tick: 0
  }

  if (!isThere && !(yes || (await askToAdd(view, terminal)))) {
    return STOPPED_EXIT_CODE
  }

  if (!isThere) {
    await add(plan, view, terminal)
  }

  if (json) {
    printJson({
      folder: folder || ".",
      added: {
        packages: plan.packages,
        files: [plan.config, plan.workflow].flatMap(({ path: file, content }) => (content === null ? [] : [file]))
      },
      note: view.note,
      next: view.next.map(({ command }) => command)
    })
  } else {
    print(drawSetup({ ...view, step: "done", parts: parts.map(finish) }, sized(terminal)).join("\n"))
  }

  return 0
}

function listParts({ packages, config, workflow }: SetupPlan): SetupPart[] {
  const file = (label: string, { path: value, content }: SetupPlan["config"]): SetupPart => ({
    label,
    values: [value],
    state: content === null ? "there" : "planned"
  })

  return [
    {
      label: "Packages",
      values: packages.length > 0 ? packages : ["@better-apps/refracto"],
      state: packages.length > 0 ? "planned" : "there"
    },
    file("Settings", config),
    file("Workflow", workflow)
  ]
}

const finish = (part: SetupPart): SetupPart => (part.state === "there" ? part : { ...part, state: "added" })

function listNext({ folder, manager }: SetupPlan, here: string): SetupView["next"] {
  const run = RUNNERS[manager.name]
  const way = path.posix.relative(here, folder)

  return [
    ...(way === "" ? [] : [{ command: `cd ${way.includes(" ") ? `"${way}"` : way}`, reason: "Go to the project" }]),
    { command: `${run} refracto run`, reason: "Take the first pictures" },
    { command: `${run} refracto open`, reason: "Look at them and approve them" }
  ]
}

/** Adds the packages first, because that is what can fail. Then nothing else has changed. */
async function add(plan: SetupPlan, view: SetupView, terminal: Terminal): Promise<void> {
  const { config, folder, isWorkspaceRoot, manager, packages, root, workflow } = plan
  const screen = showProgress({ ...view, step: "adding", parts: view.parts.map(start) }, terminal)

  try {
    if (packages.length > 0) {
      const { command, args } = manager.addPackages(packages, { isWorkspaceRoot })
      const { code, output } = await runCommand(command, args, path.join(root, folder))

      if (code !== 0) {
        const reason = output.trim().split("\n").slice(-REASON_LINES).join("\n")

        throw new CommandError(`${manager.name} couldn't add the packages. Refracto added no files.\n${reason}`, {
          code: "installFailed"
        })
      }
    }

    for (const { path: file, content } of [config, workflow]) {
      if (content !== null) {
        await writeFileSafely(path.join(root, file), content)
      }
    }
  } finally {
    screen.stop()
  }
}

const start = (part: SetupPart): SetupPart =>
  part.state === "planned" && part.label === "Packages" ? { ...part, state: "adding" } : part

function showProgress(view: SetupView, terminal: Terminal) {
  if (!terminal.isInteractive) {
    return { stop: () => undefined }
  }

  const started = Date.now()
  const live = openLines(terminal)
  const draw = () => live.show({ ...view, tick: Math.floor((Date.now() - started) / FRAME_MS) })
  const frames = setInterval(draw, FRAME_MS)
  draw()

  return {
    stop() {
      clearInterval(frames)
      live.clear()
    }
  }
}

/** Draws a view in the place of the one before, also when the window gets another size. */
function openLines(terminal: Terminal) {
  const output = findTextStream()
  let size = sized(terminal)
  const lines = createLiveLines({ write: (text) => output.write(text) }, size)

  const update = (draw: (terminal: Terminal) => string[]) => {
    const now = sized(terminal)

    if (now.columns !== size.columns || now.rows !== size.rows) {
      size = now
      lines.resize(size)
    }

    lines.update(draw(size))
  }

  return {
    update,
    show: (view: SetupView) => update((now) => drawSetup(view, now)),
    clear: lines.clear
  }
}

function askToAdd(view: SetupView, terminal: Terminal): Promise<boolean> {
  return ask(
    terminal,
    () => undefined,
    (now) => drawSetup(view, now)
  )
}

async function askWhich(folders: readonly string[], terminal: Terminal): Promise<string | null> {
  let chosen = 0

  const isChosen = await ask(
    terminal,
    (key) => {
      // A terminal without signs for the arrows shows K and J.
      const steps = {
        up: -1,
        k: -1,
        down: 1,
        j: 1,
        pageup: -10,
        pagedown: 10,
        home: -folders.length,
        end: folders.length
      }

      const step = new Map(Object.entries(steps)).get(key) ?? 0
      chosen = Math.min(folders.length - 1, Math.max(0, chosen + step))
    },
    (now) => drawStorybooks({ folders: folders.map((folder) => folder || "."), chosen }, now)
  )

  return isChosen ? folders[chosen]! : null
}

/** Shows something until someone agrees or stops. Other keys can change what it shows. */
async function ask(
  terminal: Terminal,
  press: (key: string) => void,
  draw: (terminal: Terminal) => string[]
): Promise<boolean> {
  const keyboard = openKeyboard(process.stdin)
  const live = openLines(terminal)
  const redraw = () => live.update(draw)
  findTextStream().on("resize", redraw)

  try {
    for (;;) {
      redraw()
      const key = await keyboard.read()

      if (CONFIRM_KEYS.has(key) || CANCEL_KEYS.has(key)) {
        return CONFIRM_KEYS.has(key)
      }

      press(key)
    }
  } finally {
    findTextStream().off("resize", redraw)
    keyboard.close()
    live.clear()
  }
}

const sized = (terminal: Terminal): Terminal => ({ ...terminal, ...readSize(findTextStream()) })

/** Names the first folders, and says how many others there are. */
function listSome(folders: readonly string[]): string {
  const named = folders.slice(0, NAMED_FOLDERS).map((folder) => folder || ".")
  const more = folders.length - named.length

  return [...named, ...(more > 0 ? [`and ${more} more`] : [])].join(", ")
}

/** Git and the workflow have forward slashes on every system. */
const toFolder = (relative: string) => relative.split(path.sep).join("/")
