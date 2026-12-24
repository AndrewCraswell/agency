/** Where the hosted dashboard shows a run. */
export function runAddress(dashboardUrl: string, runId: string): string {
  return `${dashboardUrl}/runs/${runId}`
}

/** Where a story opens in the review of a run, so that it can be approved. */
export function storyAddress(address: string, storyId: string): string {
  return `${address}/${encodeURIComponent(storyId)}`
}
