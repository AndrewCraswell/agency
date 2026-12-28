/** Finds the project's ID in the address of a dashboard that has several, such as `https://refracto.example.com/projects/shop`. */
export function findProjectId(dashboardUrl: string): string | null {
  return /\/projects\/([a-z\d]+)$/.exec(dashboardUrl)?.[1] ?? null
}

/** Where the hosted dashboard shows a run. */
export function runAddress(dashboardUrl: string, runId: string): string {
  return `${dashboardUrl}/runs/${runId}`
}

/** Where the hosted dashboard opens the Storybook of a run. */
export function storybookAddress(dashboardUrl: string, runId: string): string {
  return `${dashboardUrl}/storybooks/${runId}/`
}

/** Where a story opens in the review of a run, so that it can be approved. */
export function storyAddress(address: string, storyId: string): string {
  return `${address}/${encodeURIComponent(storyId)}`
}
