import { plural } from "@better-apps/refracto/plural"
import type { Progress } from "./openProject.ts"
import { findTextStream, formatSeconds, print, printRun } from "./output.ts"

/** Shows what happens while Refracto works. Returns what to call for each step. */
export function showProgress(): (progress: Progress) => void | Promise<void> {
  const count = createCount()

  return (progress) => {
    switch (progress.type) {
      case "started":
        return
      case "building":
        return print(`Building the Storybook with \`${progress.command}\`.`)
      case "built":
        return print(`Built in ${formatSeconds(progress.ms)}.`)
      case "capturing":
        print(describeCaptures(progress))

        return count.start(progress.total)
      case "storyCaptured":
        return count.advance()
      case "captured": {
        count.stop()
        const machines = progress.machines === null ? "" : ` by ${plural(progress.machines, "machine")}`

        return print(`Captured in ${formatSeconds(progress.ms)}${machines} on ${progress.environment}.`)
      }

      case "partSaved":
        return print(
          `Saved part ${progress.part.index} of ${progress.part.count}. \`refracto ci merge\` joins the parts.`
        )
      case "reported":
        return printRun(progress.run, progress.summary, progress.files)
      case "browsersClosing":
        return print("\nWaiting for browsers to close.")
      case "storybookReady":
        return print("The Storybook can be opened now.")
      case "nothingToSave":
        return print("There is nothing to save.")
    }
  }
}

function describeCaptures({ total, workers, reason }: Extract<Progress, { type: "capturing" }>): string {
  const captures =
    total === 0
      ? "No story can have changed, so there is nothing to capture."
      : `Taking ${plural(total, "screenshot")} with ${plural(workers, "worker")}.`

  return reason ? `Capturing every story, because ${reason}.\n${captures}` : captures
}

/** Shows a running count on one line. Logs that aren't a terminal, such as CI logs, get no count. */
function createCount() {
  const stream = findTextStream()
  let done = 0
  let total = 0

  const show = () => {
    if (stream.isTTY) {
      stream.write(`\r${done} of ${total}`)
    }
  }

  return {
    start(count: number) {
      total = count
      show()
    },
    advance() {
      done += 1
      show()
    },
    stop() {
      if (stream.isTTY) {
        stream.write("\r\u001B[K")
      }
    }
  }
}
