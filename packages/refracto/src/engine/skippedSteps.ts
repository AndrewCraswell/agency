import { escapeRegExp, isString } from "es-toolkit"

export interface LabelledStep {
  name: string
  /** How many labelled steps it is inside of. */
  depth: number
}

/** The parts of code that matter for finding calls: text, regular expressions, and comments can hold any bracket. */
const TOKENS =
  /\/\/.*|\/\*[^]*?\*\/|(?<text>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[^]|[^`\\])*`)|(?<=[(,=:[!&|?{};>]\s*)\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n])+\/|[()]/g

/**
 * Lists the labelled steps that a failed test didn't get to. Storybook never hears of them, so they come from the code of
 * the play function in the finished build. A step without a label can't be told from other code, so it isn't here.
 */
export function findSkippedSteps(code: string, started: readonly string[]): LabelledStep[] {
  const steps = findLabelledSteps(code)

  // A label that is made while the test runs isn't in the code, so this looks for the last one that is.
  for (const [index, name] of [...started.entries()].toReversed()) {
    const positions = steps.flatMap((step, position) => (step.name === name ? [position] : []))
    const timesStarted = started.slice(0, index + 1).filter((other) => other === name).length
    const position = positions[Math.min(timesStarted, positions.length) - 1]

    if (position !== undefined) {
      return steps.slice(position + 1)
    }
  }

  return steps
}

/** Finds each call of Storybook's `step` with a fixed label, in the order of the code. */
function findLabelledSteps(code: string): LabelledStep[] {
  const isStepCall = findStepName(code)

  if (!isStepCall) {
    return []
  }

  const steps: LabelledStep[] = []
  const brackets: boolean[] = []
  let opened: { end: number; isStep: boolean } | undefined

  for (const token of code.matchAll(TOKENS)) {
    const text = token.groups?.text

    if (token[0] === "(") {
      const isStep = isStepCall.test(code.slice(0, token.index))
      brackets.push(isStep)
      opened = { end: token.index + 1, isStep }
      continue
    }

    if (token[0] === ")") {
      brackets.pop()
    }

    const isLabel = opened?.isStep === true && code.slice(opened.end, token.index).trim() === ""
    const name = text && isLabel ? readText(text) : null

    if (name !== null) {
      steps.push({ name, depth: brackets.filter(Boolean).length - 1 })
    }

    opened = undefined
  }

  return steps
}

/**
 * Finds what the play function calls `step`, which a build may have shortened: `async ({ canvas: e, step: t }) =>`. The
 * result matches code that ends right before the brackets of such a call.
 */
function findStepName(code: string): RegExp | null {
  const parameters = /^[^(]*\(\s*\{(?<fields>[^)]*)\}/.exec(code)?.groups?.fields

  if (parameters !== undefined) {
    const field = /(?:^|,)\s*step\s*(?::\s*(?<name>[\w$]+)\s*)?(?:,|$)/.exec(parameters)

    return field ? endingWith(String.raw`(?<![\w$.])`, field.groups?.name ?? "step") : null
  }

  const context = /^(?:async\b)?\s*(?:function\b)?[^(=]*?\(?\s*(?<name>[\w$]+)\s*(?:\)|=>)/.exec(code)?.groups?.name

  return context ? endingWith(String.raw`(?<![\w$.])`, `${context}.step`) : null
}

function endingWith(before: string, name: string): RegExp {
  return new RegExp(String.raw`${before}${escapeRegExp(name)}\s*$`)
}

/** Reads a piece of text the way JavaScript does. Returns null for one that is put together while it runs. */
function readText(source: string): string | null {
  const text = source.slice(1, -1)

  if (source.startsWith("`") && /\$\{|\n/.test(text)) {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(
      `"${text.replaceAll(/\\(['`$])/g, "$1").replaceAll(/(?<!\\)"/g, String.raw`\"`)}"`
    )

    return isString(parsed) ? parsed : null
  } catch {
    return null
  }
}
