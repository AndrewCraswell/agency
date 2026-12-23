import { expect, it } from "vitest"
import type { RecordedFailure } from "../contracts/baselines.ts"
import type { FailureReason } from "../contracts/runRecord.ts"
import { isSameFailure, toRecordedFailure } from "./knownFailures.ts"

const play = (message: string) => ({ reason: "play" as FailureReason, message })

/** Compares a later failure with one that went through the baselines, as in a run on another branch. */
function happensAgain(recorded: RecordedFailure, later: RecordedFailure): boolean {
  return isSameFailure(toRecordedFailure(recorded), later)
}

const invisible = (className: string) =>
  `expect(element).toBeVisible()\n\nReceived element is not visible:\n  <output\n  class="${className}"\n/>`
const missingButton = (name: string, page: string) =>
  `Unable to find an accessible element with the role "button" and name "${name}"\n\nHere are the accessible roles:\n\n  heading:\n\n  Name "${page}":\n  <h1 />\n\n  --------------------------------------------------\n\nIgnored nodes: comments, script, style\n\u001B[36m<main>\u001B[39m\n  ${page}\n\u001B[36m</main>\u001B[39m`
const chunk = (port: number, hash: string) =>
  `Failed to fetch dynamically imported module: http://127.0.0.1:${port}/assets/Button.stories-${hash}.js`

it.each([
  [
    "nothing that changed",
    play("expected  to have a length of 2 but got +0"),
    "expected  to have a length of 2 but got +0"
  ],
  ["another generated class name", play(invisible("_16o2x99d")), invisible("_1ab3k7f2 _9x")],
  ["another port and build", play(chunk(53_124, "DfX3k_2a")), chunk(61_002, "B-9qZt1c")],
  ["other content around a missing element", play(missingButton("Save", "Draft")), missingButton("Save", "Final")],
  ["another duration", play("Timed out after 1003ms."), "Timed out after 1021.5 ms."],
  [
    "another time",
    play("Saved at 2026-01-01T12:00:00.113Z, 12:00:01 PM"),
    "Saved at 2026-01-01T12:00:00.250Z, 9:41:07 AM"
  ],
  ["another timestamp", play("No request with id 1767268800113"), "No request with id 1767268800931"],
  [
    "another random ID",
    play("No item 3f2b8c1e-52b7-4f0a-9d3e-0a6c1d2e3f40"),
    "No item 9a1d7e02-0c4b-4e8f-8a77-5b1f6c2d4e81"
  ],
  ["other IDs from React", play("No element with id :r1a: or _r_4_"), "No element with id :r2: or _r_1c_"],
  [
    "a stack with other lines",
    play("No theme.\n    at Button (a.js:1:20)"),
    "No theme.\n    at Button (a.js:4:7)\n    at App (b.js:1:1)"
  ]
])("recognizes a failure with %s", (_name, recorded, message) => {
  expect(happensAgain(recorded, play(message))).toBe(true)
})

it.each([
  [
    "another number",
    play("expected  to have a length of 2 but got +0"),
    play("expected  to have a length of 3 but got +0")
  ],
  ["another element", play(missingButton("Save", "Draft")), play(missingButton("Send", "Draft"))],
  [
    "another received value",
    play('Expected the element to have attribute:\n  aria-pressed="true"\nReceived:\n  aria-pressed="false"'),
    play('Expected the element to have attribute:\n  aria-pressed="true"\nReceived:\n  null')
  ],
  ["another module", play(chunk(53_124, "DfX3k_2a")), play(chunk(53_124, "DfX3k_2a").replace("Button", "Card"))],
  ["another reason", play("Invariant failed"), { reason: "render" as const, message: "Invariant failed" }]
])("tells a failure with %s apart", (_name, recorded, later) => {
  expect(happensAgain(recorded, later)).toBe(false)
})

it("records an error that people can read in a pull request", () => {
  expect(toRecordedFailure(play(missingButton("Save", "Draft")))).toEqual({
    reason: "play",
    message: 'Unable to find an accessible element with the role "button" and name "Save"'
  })
  expect(toRecordedFailure(play(invisible("_16o2x99d"))).message).toBe(
    'expect(element).toBeVisible() Received element is not visible: <output class="…" />'
  )
  expect(toRecordedFailure(play("x".repeat(100_000))).message.length).toBeLessThan(5000)
})
