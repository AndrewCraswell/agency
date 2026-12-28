import type { Tone } from "./screens/style.ts"

/** What people read for the state of a run, the same as in the dashboard. */
export interface NamedState {
  label: string
  tone: Tone
  symbol?: "done" | "failed"
}

const STATES = new Map<string, NamedState>([
  ["review", { label: "Needs a review", tone: "changed" }],
  ["capturing", { label: "Taking pictures", tone: "new" }],
  ["approved", { label: "Approved", tone: "good", symbol: "done" }],
  ["rejected", { label: "Rejected", tone: "failed", symbol: "failed" }],
  ["unchanged", { label: "No changes", tone: "dim" }],
  ["closed", { label: "Closed", tone: "dim" }],
  ["replaced", { label: "Replaced", tone: "dim" }],
  ["failed", { label: "Stopped", tone: "dim" }]
])

/** A newer dashboard can know a state that this version doesn't. Its own name for it is better than none. */
export const nameState = (state: string): NamedState => STATES.get(state) ?? { label: state, tone: "dim" }
