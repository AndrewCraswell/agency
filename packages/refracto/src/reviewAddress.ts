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

/** Farm routes are relative to the server origin. Never put credentials or query strings into a workflow. */
export function isFarmAddress(value: string): boolean {
  const url = URL.parse(value)

  return url?.protocol === "https:" && url.origin === value.replace(/\/$/, "")
}

/** A single-project dashboard uses its origin. Shared dashboards include the project ID. */
export function dashboardAddress(value: string): string | null {
  const url = URL.parse(value)
  const address = value.replace(/\/$/, "")

  return url?.protocol === "https:" &&
    /^\/(?:projects\/[a-z0-9]{1,20}\/?)?$/.test(url.pathname) &&
    address === (url.origin + url.pathname).replace(/\/$/, "")
    ? address
    : null
}
