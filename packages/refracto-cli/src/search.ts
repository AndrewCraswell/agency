import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import type { SearchKind } from "@better-apps/refracto/review/model"
import { z } from "zod"
import { FOUND_KINDS, type FoundKind } from "./commands/sharedArguments.ts"
import { nameState } from "./nameState.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { askProject, openDashboard } from "./project/openDashboard.ts"
import { runSchema } from "./project/searchRuns.ts"
import { repeatOption, repeatProject } from "./repeatOption.ts"
import { drawFound } from "./screens/drawFound.ts"
import type { Row } from "./screens/drawRows.ts"
import type { NextCommand } from "./screens/page.ts"
import { systemKeys } from "./signIn/keyStore.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { describeAge, firstLine } from "./viewRun.ts"
import { whileAsking } from "./whileAsking.ts"

/** What someone can look for, with the names that they type. */
const KINDS = {
  "pull-requests": { name: "pullRequests", title: "Pull requests" },
  components: { name: "components", title: "Components" },
  stories: { name: "stories", title: "Stories" },
  commits: { name: "commits", title: "Commits" },
  projects: { name: "projects", title: "Projects" },
  teams: { name: "teams", title: "Teams" }
} as const satisfies Record<FoundKind, { name: SearchKind; title: string }>

const foundRunSchema = runSchema.omit({ counts: true })

const resultSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("pullRequests"), run: foundRunSchema }),
  z.object({
    kind: z.literal("commits"),
    run: foundRunSchema.extend({ commit: runSchema.shape.commit.extend({ title: z.string() }) })
  }),
  z.object({
    kind: z.literal("components"),
    component: z.object({ id: z.string(), kind: z.string(), name: z.string(), storyCount: z.number() })
  }),
  z.object({
    kind: z.literal("stories"),
    story: z.object({
      id: z.string(),
      name: z.string(),
      component: z.object({ name: z.string() }),
      openChange: z.object({ runId: z.string() }).nullable()
    })
  }),
  z.object({
    kind: z.literal("projects"),
    project: z.object({ id: z.string(), name: z.string(), repository: z.string().nullable() })
  }),
  z.object({ kind: z.literal("teams"), team: z.object({ name: z.string().nullable(), projectCount: z.number() }) })
])

type Found = z.infer<typeof resultSchema>

const foundSchema = z.object({
  counts: z.record(z.string(), z.number()),
  results: z.array(resultSchema),
  correctedText: z.string().nullable(),
  isElsewhere: z.boolean()
})

export interface SearchFlags {
  json?: boolean
  project?: string | undefined
  kind?: FoundKind | undefined
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Finds pull requests, commits, components, stories, projects, and teams by their names. */
export async function search(
  words: readonly string[],
  { json = false, project, kind }: SearchFlags,
  { keys, now }: typeof PARTS = PARTS
): Promise<void> {
  const text = words.join(" ").trim()

  if (text === "") {
    throw new CommandError("Say what to look for.", { code: "invalidOption", next: "refracto search button" })
  }

  const output = findTextStream()
  const terminal = await readTerminal(output)
  const question = new URLSearchParams({ text, ...(kind ? { kind: KINDS[kind].name } : undefined) })

  async function find() {
    const dashboard = await openDashboard(project, keys)

    return { dashboard, found: await askProject(dashboard, `search?${question}`, foundSchema) }
  }

  const { dashboard, found } = await whileAsking("Looking", terminal, output, find())
  const { results, counts, correctedText, isElsewhere } = found

  if (json) {
    printJson({
      project: { id: dashboard.project.id, name: dashboard.project.name },
      // Names of kinds are the ones that --kind takes.
      counts: Object.fromEntries(FOUND_KINDS.map((name) => [name, counts[KINDS[name].name] ?? 0])),
      correctedText,
      otherKinds: isElsewhere,
      results: results.map(describeForScripts)
    })

    return
  }

  const place = repeatProject(project)

  // The best result comes first.
  const placeOf = (name: FoundKind) => results.findIndex((result) => result.kind === KINDS[name].name)
  const inOrder = FOUND_KINDS.toSorted((a, b) => placeOf(a) - placeOf(b))

  const groups = inOrder.flatMap((name) => {
    const { name: inDashboard, title } = KINDS[name]
    const ofKind = results.filter((result) => result.kind === inDashboard)
    const more = (counts[inDashboard] ?? 0) - ofKind.length

    return ofKind.length === 0
      ? []
      : [{ kind: name, title, rows: ofKind.map((result) => describeRow(result, now())), more: Math.max(0, more) }]
  })

  const largest = groups.find(({ more }) => more > 0 && kind === undefined)

  print(
    drawFound(
      {
        project: firstLine(dashboard.project.name),
        note: describeNote({ text, correctedText, isElsewhere, kind, isEmpty: results.length === 0 }),
        groups,
        next: [
          ...suggestNext(results, place),
          ...(largest
            ? [
                {
                  command: `refracto search ${quote(text)}${repeatOption("kind", largest.kind)}${place}`,
                  reason: `See more ${largest.title.toLowerCase()}`
                }
              ]
            : [])
        ]
      },
      terminal
    )
  )
}

const quote = (text: string) => (/^[\w-]+$/.test(text) ? text : `"${text.replaceAll('"', "")}"`)

function describeNote(answer: {
  text: string
  correctedText: string | null
  isElsewhere: boolean
  kind: FoundKind | undefined
  isEmpty: boolean
}): string {
  const { text, correctedText, isElsewhere, kind, isEmpty } = answer

  if (isEmpty) {
    return `Nothing has “${firstLine(text)}” in its name`
  }

  if (correctedText !== null) {
    return `Nothing has “${firstLine(text)}” in its name. This is what has “${firstLine(correctedText)}”:`
  }

  return isElsewhere && kind ? `No ${KINDS[kind].title.toLowerCase()} have this name, but these do:` : ""
}

/** The best result decides what comes next. */
function suggestNext(results: readonly Found[], place: string): NextCommand[] {
  const [first] = results

  switch (first?.kind) {
    case "commits":
    case "pullRequests": {
      const { id, pullRequest } = first.run
      const name = first.kind === "pullRequests" && pullRequest ? pullRequest.number : id

      return [{ command: `refracto status --run ${name}${place}`, reason: "See what changed" }]
    }

    case "components":
      return [
        { command: `refracto components show ${first.component.id}${place}`, reason: "See its stories and changes" }
      ]
    case "stories": {
      const { id, openChange } = first.story

      return openChange
        ? [{ command: `refracto show ${id} --run ${openChange.runId}${place}`, reason: "See what changed" }]
        : []
    }

    case "projects":
      return [{ command: `refracto runs --project ${first.project.id}`, reason: "See its runs" }]
    case "teams":
    case undefined:
      return []
  }
}

function describeRow(result: Found, now: Date): Row {
  switch (result.kind) {
    case "pullRequests": {
      const { pullRequest, title, author, startedAt, outcome } = result.run
      const { label, tone } = nameState(outcome)

      return {
        name: `#${pullRequest?.number ?? ""}  ${firstLine(title)}`,
        details: [firstLine(author?.name ?? ""), describeAge(startedAt, now)],
        marks: [{ label, tone }]
      }
    }

    case "commits": {
      const { commit, author, startedAt } = result.run

      return {
        name: `${(commit.id ?? "").slice(0, 7)}  ${firstLine(commit.title)}`,
        details: [firstLine(author?.name ?? ""), describeAge(startedAt, now)]
      }
    }

    case "components": {
      const { name, kind, storyCount } = result.component

      return { name: firstLine(name), details: [firstLine(kind), plural(storyCount, "story", "stories")] }
    }

    case "stories": {
      const { id, openChange } = result.story

      return {
        name: firstLine(id),
        details: [],
        marks: openChange ? [{ label: "Needs a review", tone: "changed" }] : []
      }
    }

    case "projects":
      return { name: firstLine(result.project.name), details: [firstLine(result.project.repository ?? "")] }
    case "teams":
      return { name: firstLine(result.team.name ?? ""), details: [plural(result.team.projectCount, "project")] }
  }
}

/** The README explains every field. */
function describeForScripts(result: Found) {
  switch (result.kind) {
    case "pullRequests":
    case "commits": {
      const { id, title, branch, pullRequest, commit, author, outcome, startedAt } = result.run
      const kind = result.kind === "commits" ? "commits" : "pull-requests"

      return {
        kind,
        run: id,
        title,
        branch,
        pullRequest,
        commit: commit.id,
        author: author?.name ?? null,
        state: outcome,
        startedAt
      }
    }

    case "components": {
      const { id, name, kind, storyCount } = result.component

      return { kind: result.kind, id, name, group: kind, storyCount }
    }

    case "stories": {
      const { id, name, component, openChange } = result.story

      return { kind: result.kind, id, name, component: component.name, openRun: openChange?.runId ?? null }
    }

    case "projects": {
      const { id, name, repository } = result.project

      return { kind: result.kind, id, name, repository }
    }

    case "teams":
      return { kind: result.kind, name: result.team.name, projectCount: result.team.projectCount }
  }
}
