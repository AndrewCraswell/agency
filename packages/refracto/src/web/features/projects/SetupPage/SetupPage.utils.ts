import type { ProjectSetup } from "../../../../review/model.ts"
import { WORKFLOW_PATH } from "../../../../review/workflowPath.ts"
import { joinLines, writeWorkflow, type WorkflowLine } from "../../../../review/writeWorkflow.ts"
import type { useSetupChoice } from "./useSetupChoice.ts"

/** Shows what an address looks like, until someone gives theirs. */
export const EXAMPLE_ADDRESS = "https://capture.example.com"

/** The clouds where Refracto can take pictures already. */
const READY_CLOUDS = new Set(["cloudflare"])

type Choice = Pick<ReturnType<typeof useSetupChoice>, "address" | "cloud" | "place">

/** Whether the choice says everything that the workflow needs. */
export function isComplete({ place, cloud, address }: Choice): boolean {
  return place !== "own" || (READY_CLOUDS.has(cloud) && isWebAddress(address))
}

export function isWebAddress(text: string): boolean {
  return URL.canParse(text) && new URL(text).protocol === "https:"
}

/** An address without a path looks better without the slash that parsing adds. */
function shorten({ href, origin }: URL): string {
  return href === `${origin}/` ? origin : href
}

/** Says what the workflow needs to know about where the pictures are taken. */
export function captureOn({ place, address }: Choice): string | null {
  const places = {
    refracto: "refracto",
    github: null,
    // The address can come from a link that someone else sent, and parsing drops line breaks. So this never writes the text.
    own: isWebAddress(address) ? shorten(new URL(address)) : EXAMPLE_ADDRESS
  }

  return places[place]
}

/** Writes the workflow for what someone chose. */
export function describeWorkflow(setup: ProjectSetup, choice: Choice): WorkflowLine[] {
  return writeWorkflow({ ...setup, captureOn: captureOn(choice), existing: setup.workflowFile })
}

/** Where someone adds the workflow on GitHub. A new file is filled in there already, but a change isn't. */
export function workflowEditorUrl({ repositoryUrl, mainBranch, workflowFile }: ProjectSetup, lines: WorkflowLine[]) {
  const branch = mainBranch.split("/").map(encodeURIComponent).join("/")

  return workflowFile === null
    ? `${repositoryUrl}/new/${branch}?${new URLSearchParams({ filename: WORKFLOW_PATH, value: joinLines(lines) })}`
    : `${repositoryUrl}/edit/${branch}/${WORKFLOW_PATH}`
}
