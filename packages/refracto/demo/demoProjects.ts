import { range } from "es-toolkit"
import { describeOwnProject } from "../src/review/local/describeOwnProject.ts"
import type { CompanyProjects, ComponentSummary, ProjectSummary, RunOutcome, RunSummary } from "../src/review/model.ts"
import data from "./data.ts"

const HOUR_MS = 60 * 60 * 1000
const CROWD_COUNT = 40

interface DemoProjectOutline {
  id: string
  name: string
  repository: string
  folder?: string
  /** The components on its pictures. A project without a run has none. */
  components?: readonly [string, string, string]
  newestRun?: { outcome: RunOutcome; hoursAgo: number }
  waitingCount?: number
}

const OUTLINES: readonly DemoProjectOutline[] = [
  { id: "booking", name: "Contoso Air booking", repository: "contoso/web-ui", folder: "apps/booking" },
  {
    id: "storefront",
    name: "Contoso storefront",
    repository: "contoso/storefront",
    components: ["field-default", "dropdown-open", "badge-danger"],
    newestRun: { outcome: "review", hoursAgo: 27 },
    waitingCount: 1
  },
  {
    id: "admin",
    name: "Contoso admin",
    repository: "contoso/admin",
    folder: "apps/web",
    components: ["table-default", "nav-default", "radio-default"],
    newestRun: { outcome: "failed", hoursAgo: 2 }
  },
  {
    id: "charts",
    name: "Contoso charts",
    repository: "contoso/web-ui",
    folder: "packages/charts",
    components: ["carousel-default", "progressbar-default", "list-default"],
    newestRun: { outcome: "unchanged", hoursAgo: 25 }
  },
  {
    id: "email-kit",
    name: "Contoso email kit",
    repository: "contoso/email-kit",
    components: ["toast-success", "accordion-open", "avatargroup-stacked"],
    newestRun: { outcome: "approved", hoursAgo: 90 }
  }
]

/** Lists the demo's own project first, and then others that only have a card. */
export function listDemoProjects(
  name: string,
  runs: readonly RunSummary[],
  components: readonly ComponentSummary[],
  isCrowded: boolean
): readonly CompanyProjects[] {
  const own: ProjectSummary = {
    ...describeOwnProject(name, runs, components),
    repository: "contoso/web-ui",
    folder: "packages/design-system"
  }

  const crowd = isCrowded
    ? range(CROWD_COUNT).map((index) => ({
        ...OUTLINES[index % OUTLINES.length]!,
        id: `service-${index}`,
        name: `Contoso service ${index + 1}`,
        repository: `contoso/service-${index + 1}`
      }))
    : []

  const others = [...OUTLINES, ...crowd].map((outline) => describeOutline(outline, components))

  return [{ id: "contoso", name: "Contoso", canCreate: true, projects: [own, ...others] }]
}

function describeOutline(outline: DemoProjectOutline, components: readonly ComponentSummary[]): ProjectSummary {
  const { id, name, repository, folder = null, newestRun, waitingCount = 0 } = outline
  const startedAt = new Date(Date.parse(data.now) - (newestRun?.hoursAgo ?? 0) * HOUR_MS).toISOString()

  return {
    id,
    name,
    repository,
    folder,
    pictures: (outline.components ?? []).flatMap(
      (componentId) => components.find((component) => component.id === componentId)?.picture ?? []
    ),
    newestRun: newestRun ? { outcome: newestRun.outcome, startedAt } : null,
    waiting: waitingCount > 0 ? { count: waitingCount, startedAt } : null,
    isOpen: false
  }
}
