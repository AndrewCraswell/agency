import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError } from "@better-apps/refracto/commandError"
import { readBlob } from "@better-apps/refracto/engine/blobs"
import { readPng } from "@better-apps/refracto/engine/pngFiles"
import { plural } from "@better-apps/refracto/plural"
import { sortBy } from "es-toolkit"
import { z } from "zod"
import { findTextStream, print, printJson } from "./output.ts"
import { askProject, openDashboard, picturesIn, type DashboardProject } from "./project/openDashboard.ts"
import { repeatOption, repeatProject } from "./repeatOption.ts"
import { drawComponent } from "./screens/drawComponent.ts"
import { drawComponents } from "./screens/drawComponents.ts"
import type { Row } from "./screens/drawRows.ts"
import { systemKeys } from "./signIn/keyStore.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { describeAge, firstLine } from "./viewRun.ts"
import { whileAsking } from "./whileAsking.ts"

/** They fit next to each other, and show what the component is. */
const FEW_PICTURES = 3

const FEW_VERSIONS = 5

const pictureSchema = z.object({ url: z.string() })

const summarySchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.string(),
  storyCount: z.number(),
  issueCount: z.number(),
  hasFlakyStory: z.boolean(),
  isInReview: z.boolean(),
  changedAt: z.string().nullable()
})

type Component = z.infer<typeof summarySchema>

const detailsSchema = summarySchema.extend({
  stories: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      isFlaky: z.boolean(),
      file: z.string().nullable(),
      pictures: z.record(z.string(), pictureSchema)
    })
  ),
  versions: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      author: z.object({ name: z.string() }).nullable(),
      approvedAt: z.string()
    })
  ),
  openChange: z.object({ runId: z.string(), changeId: z.string() }).nullable()
})

export interface ComponentsFlags {
  json?: boolean
  project?: string | undefined
  /** Only components with this text in their name. */
  find?: string | undefined
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Lists the components of a project in the dashboard. */
export async function listComponents(flags: ComponentsFlags, { keys, now }: typeof PARTS = PARTS): Promise<void> {
  const { json = false, project, find: text } = flags
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function find() {
    const dashboard = await openDashboard(project, keys)

    return { dashboard, all: await loadComponents(dashboard) }
  }

  const { dashboard, all } = await whileAsking("Getting the components", terminal, output, find())
  const wanted = text?.toLowerCase() ?? ""
  const isWanted = ({ name, kind }: Component) => `${kind} ${name}`.toLowerCase().includes(wanted)

  const components = sortBy(all.filter(isWanted), [({ kind }) => kind.toLowerCase(), ({ name }) => name.toLowerCase()])

  if (json) {
    printJson({
      project: { id: dashboard.project.id, name: dashboard.project.name },
      components: components.map(describeForScripts)
    })

    return
  }

  const [first] = components

  const view = {
    project: firstLine(dashboard.project.name),
    groups: [...Map.groupBy(components, ({ kind }) => kind)].map(([kind, members]) => ({
      name: firstLine(kind),
      components: members.map((component) => describeRow(component, now()))
    })),
    empty: all.length === 0 ? "No components yet" : "No components like this",
    next: first
      ? [
          {
            command: `refracto components show ${first.id}${repeatProject(project)}`,
            reason: "See its stories and changes"
          }
        ]
      : []
  }

  print(drawComponents(view, terminal))
}

/** Shows one component: how it looks, its stories, and how it changed. */
export async function showComponent(
  name: string,
  { json = false, project }: Omit<ComponentsFlags, "find">,
  { keys, now }: typeof PARTS = PARTS
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function find() {
    const dashboard = await openDashboard(project, keys)
    const { id } = findComponent(await loadComponents(dashboard), name, repeatProject(project))
    const component = await askProject(dashboard, `components/${encodeURIComponent(id)}`, detailsSchema)
    // Only a terminal with pictures needs them.
    const pictures = json || terminal.pictures === null ? [] : await loadPictures(dashboard, component)

    return { dashboard, component, pictures }
  }

  const { dashboard, component, pictures } = await whileAsking("Getting the component", terminal, output, find())
  const { stories, versions, openChange } = component

  if (json) {
    printJson({
      ...describeForScripts(component),
      stories: stories.map(({ id, name: story, isFlaky, file, pictures: shown }) => ({
        id,
        name: story,
        flaky: isFlaky,
        file,
        modes: Object.keys(shown)
      })),
      changes: versions.map(({ title, author, approvedAt }) => ({ title, author: author?.name ?? null, approvedAt })),
      openChange: openChange && { run: openChange.runId, story: openChange.changeId },
      address: `${dashboard.address}/components/${component.id}`
    })

    return
  }

  const place = repeatProject(project)

  print(
    drawComponent(
      {
        name: firstLine(component.name),
        kind: firstLine(component.kind),
        marks: listMarks(component),
        pictures,
        stories: stories.map(({ id, isFlaky, pictures: shown }) => ({
          name: firstLine(id),
          details: [plural(Object.keys(shown).length, "picture")],
          marks: isFlaky ? [{ label: "Flaky", tone: "off" }] : []
        })),
        changes: versions.slice(0, FEW_VERSIONS).map(({ title, author, approvedAt }) => ({
          name: firstLine(title),
          details: [firstLine(author?.name ?? ""), describeAge(approvedAt, now())]
        })),
        next: openChange
          ? [
              {
                command: `refracto show ${openChange.changeId}${repeatOption("run", openChange.runId)}${place}`,
                reason: "See what waits for a review"
              }
            ]
          : []
      },
      terminal
    )
  )
}

const loadComponents = (dashboard: DashboardProject) => askProject(dashboard, "components", z.array(summarySchema))

/** People type the name, and scripts the ID. */
function findComponent(components: readonly Component[], name: string, place: string): Component {
  const wanted = name.toLowerCase()

  const found =
    components.find(({ id }) => id === name) ??
    components.filter((component) => component.name.toLowerCase() === wanted)

  const matches = Array.isArray(found) ? found : [found]
  const [first] = matches

  if (matches.length > 1) {
    const list = matches.map(({ id, kind }) => `${id}  ${kind}`).join("\n")

    throw new CommandError(`Several components are called ${name}. Use the ID of one:\n${list}`, {
      code: "componentNotFound"
    })
  }

  if (!first) {
    const [closest] = findClosestNames(
      name,
      components.flatMap((component) => [component.name, component.id])
    )

    throw new CommandError(`There is no component called ${name}.${closest ? ` Did you mean ${closest}?` : ""}`, {
      code: "componentNotFound",
      next: `refracto components${place}`
    })
  }

  return first
}

/** The first picture of the first few stories. */
async function loadPictures(dashboard: DashboardProject, { stories }: z.infer<typeof detailsSchema>) {
  const blobs = picturesIn(dashboard)

  const loaded = await Promise.all(
    stories.slice(0, FEW_PICTURES).map(async ({ name, pictures }) => {
      const [first] = Object.values(pictures)
      const [hash] = /[\da-f]{64}/.exec(first?.url ?? "") ?? []
      const bytes = hash === undefined ? null : await readBlob(blobs, hash)

      return bytes && { label: firstLine(name), picture: readPng(bytes) }
    })
  )

  return loaded.filter((picture) => picture !== null)
}

/** The README explains every field. */
function describeForScripts(component: Component) {
  const { id, name, kind, storyCount, issueCount, hasFlakyStory, isInReview, changedAt } = component

  return { id, name, group: kind, storyCount, issueCount, flaky: hasFlakyStory, inReview: isInReview, changedAt }
}

function describeRow(component: Component, now: Date): Row {
  const { name, storyCount, changedAt } = component

  return {
    name: firstLine(name),
    details: [plural(storyCount, "story", "stories"), changedAt ? `changed ${describeAge(changedAt, now)}` : ""],
    marks: listMarks(component)
  }
}

function listMarks({ isInReview, issueCount, hasFlakyStory }: Component): NonNullable<Row["marks"]> {
  return [
    ...(isInReview ? [{ label: "Needs a review", tone: "changed" as const }] : []),
    ...(issueCount > 0 ? [{ label: plural(issueCount, "accessibility issue"), tone: "issues" as const }] : []),
    ...(hasFlakyStory ? [{ label: "Flaky", tone: "dim" as const }] : [])
  ]
}
