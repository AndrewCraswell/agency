import { range } from "es-toolkit"
import type { ListedRepository } from "../src/contracts/repositoryList.ts"
import type { FoundStorybook } from "../src/review/findStorybooks.ts"
import data from "./data.ts"

const HOUR_MS = 60 * 60 * 1000
const DAY_HOURS = 24
const CROWD_COUNT = 400
const PERSONAL_ACCOUNT = "ada-kowalski"

/** Another organization has a project for this one. */
export const TAKEN_REPOSITORY = "contoso/brand-assets"

/** The names, and how many hours ago someone pushed to them. */
const REPOSITORIES: readonly (readonly [name: string, hoursAgo: number])[] = [
  ["web-ui", 2],
  ["booking-api", 27],
  ["mobile-app", 29],
  ["marketing-site", 3 * DAY_HOURS],
  ["email-templates", 7 * DAY_HOURS],
  ["brand-assets", 8 * DAY_HOURS],
  ["data-tools", 15 * DAY_HOURS],
  ["partner-portal", 31 * DAY_HOURS],
  ["release-scripts", 36 * DAY_HOURS],
  ["travel-guides", 62 * DAY_HOURS]
]

const READ_ONLY = new Set(["mobile-app"])
const WITHOUT_STORYBOOK = new Set(["booking-api", "data-tools", "release-scripts"])

const WEB_UI: readonly FoundStorybook[] = [
  { folder: "packages/charts", name: "Contoso charts", storyFiles: 33 },
  { folder: "packages/data-grid", name: "Contoso data grid", storyFiles: 27 },
  { folder: "packages/design-system", name: "Contoso design system", storyFiles: 96 },
  { folder: "packages/forms", name: "Contoso forms", storyFiles: 41 },
  { folder: "packages/illustrations", name: "Contoso illustrations", storyFiles: null }
]

const AIR: readonly FoundStorybook[] = [
  { folder: "apps/booking", name: "Contoso Air booking", storyFiles: 38 },
  { folder: "apps/check-in", name: "Contoso Air check-in", storyFiles: 41 }
]

const OTHER_FOLDERS = [".github/workflows", "packages/eslint-config", "packages/tokens/src", "scripts"]

export function listDemoRepositories(accountId: string, isCrowded: boolean): ListedRepository[] {
  if (accountId === PERSONAL_ACCOUNT) {
    return [describeRepository(PERSONAL_ACCOUNT, "recipes", 20 * DAY_HOURS)]
  }

  const crowd = isCrowded ? range(CROWD_COUNT) : []

  return [
    ...REPOSITORIES.map(([name, hoursAgo]) => describeRepository(accountId, name, hoursAgo)),
    ...crowd.map((index) => describeRepository(accountId, `service-${index + 1}`, (70 + index) * DAY_HOURS))
  ]
}

export function findDemoStorybooks(repository: string): readonly FoundStorybook[] {
  const name = nameOf(repository)

  if (name === "web-ui") {
    return WEB_UI
  }

  if (name === "air") {
    return AIR
  }

  return WITHOUT_STORYBOOK.has(name) ? [] : [{ folder: "", name, storyFiles: 18 }]
}

export function listDemoFiles(repository: string): string[] {
  const storybooks = findDemoStorybooks(repository).map(({ folder }) => folder)

  return [...storybooks, ...OTHER_FOLDERS].map((folder) => (folder ? `${folder}/package.json` : "package.json"))
}

function describeRepository(owner: string, name: string, hoursAgo: number): ListedRepository {
  return {
    id: `${owner}-${name}`,
    path: `${owner}/${name}`,
    url: `https://github.com/${owner}/${name}`,
    changedAt: new Date(Date.parse(data.now) - hoursAgo * HOUR_MS).toISOString(),
    canPush: !READ_ONLY.has(name)
  }
}

function nameOf(repository: string): string {
  return repository.split("/").at(-1) ?? repository
}
