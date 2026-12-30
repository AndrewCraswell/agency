import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { findComponentId } from "../findComponentId.ts"
import { leadShot } from "../leadShot.ts"
import type { Picture } from "../model.ts"
import { describeChange } from "./describeChanges.ts"
import { measureChange } from "./describeRun.ts"
import { describeStory } from "./describeStory.ts"

/** A picture in a list. Its mode says which color is behind it. */
export interface LinePicture extends Pick<Picture, "content" | "ignored" | "page"> {
  /** The hash of the image. */
  image: string
  mode: string
  /** Left out when the run doesn't know it. */
  size?: readonly [width: number, height: number]
}

/** What lists and searches show of a story that someone can look at. No decision changes it. */
export interface StoryLine {
  id: string
  /** The name of the story. */
  name: string
  component: string
  /** The component's group. */
  group: string
  /** The picture that stands for the story. Only a flaky mark can change which one that is. */
  picture: LinePicture | null
  /** How much changed. A list shows the largest changes first. */
  size: number
  /** The issues that are new until someone ignores them, each with the modes that have it. */
  newIssues?: Readonly<Record<string, readonly string[]>>
  /** The rules that the story already broke before. */
  knownIssues?: readonly string[]
}

const NO_MODES: ReadonlySet<string> = new Set()

/** Describes a story in one line. `run` can be a slice, as long as it has the sizes of the story's pictures. */
export async function describeLine(run: RunRecord, story: readonly StoryResult[]): Promise<StoryLine> {
  // What people decided doesn't matter here, so that a decision never has to change a line.
  const undecided = story.map((result): StoryResult => ({ ...result, decisions: { image: null, violations: null } }))
  const { pictureSizes = {} } = run
  const missing = new Set(run.missingPictures)

  const findPicture = async (hash: string, background: string): Promise<Picture | null> => {
    const [width, height] = pictureSizes[hash] ?? [0, 0]

    return missing.has(hash) ? null : { url: hash, width, height, scale: 1, background }
  }

  const change = await describeChange(
    { head: { ...run, results: [], review: null }, findCheckedModes: async () => NO_MODES },
    undecided,
    findPicture
  )

  const { component, kind } = describeStory(story[0]!)
  const lead = leadShot(change)
  const picture = lead?.after ?? lead?.before

  const newIssues = change.issues.flatMap(({ id, states }) => {
    const modes = Object.keys(states).filter((mode) => states[mode] === "new")

    return modes.length > 0 ? [[id, modes] as const] : []
  })

  const knownIssues = listKnownRules(story)

  return {
    id: change.id,
    name: change.subtitle,
    component,
    group: kind,
    picture: lead && picture ? toLinePicture(picture, lead.id) : null,
    size: measureChange(story),
    ...(newIssues.length > 0 && { newIssues: Object.fromEntries(newIssues) }),
    ...(knownIssues.length > 0 && { knownIssues })
  }
}

function toLinePicture({ url, width, height, content, ignored, page }: Picture, mode: string): LinePicture {
  return {
    image: url,
    mode,
    // Without its size, nobody can say which part of a picture to show either.
    ...(width > 0 && { size: [width, height], ...(content && { content }) }),
    ...(ignored && { ignored }),
    ...(page && { page })
  }
}

const listKnownRules = (story: readonly StoryResult[]): readonly string[] => [
  ...new Set(
    story.flatMap(({ outcome }) =>
      outcome.status === "captured" && outcome.accessibility.status === "checked"
        ? outcome.accessibility.violations.flatMap(({ isNew, rule }) => (isNew ? [] : [rule]))
        : []
    )
  )
]

/** A component in a list of a whole run. */
export interface ComponentLine {
  id: string
  name: string
  stories: number
}

/** A component of a project's first pictures. */
export interface FirstComponentLine extends Omit<ComponentLine, "id"> {
  group: string
  /** The story to open. */
  storyId: string
  /** The picture of that story. */
  picture: LinePicture | null
}

/**
 * Lists the components of a project's first pictures by name. Components with the same name are one. The first story with a
 * picture stands for each, unless it failed.
 */
export function gatherFirstComponents() {
  const byName = new Map<string, FirstComponentLine & { works: boolean }>()

  return {
    add({ component, group, id, picture }: StoryLine, hasFailed: boolean) {
      const known = byName.get(component)
      const works = picture !== null && !hasFailed
      const stories = (known?.stories ?? 0) + 1

      byName.set(
        component,
        known && (known.works || !works)
          ? { ...known, stories }
          : { name: component, group: known?.group ?? group, storyId: id, picture, works, stories }
      )
    },
    finish: (): readonly FirstComponentLine[] =>
      sortByName([...byName.values()].map(({ works: _, ...component }) => component))
  }
}

/** Lists the components with stories that a run took from an earlier one, because nothing in them had changed. */
export function gatherNotCapturedComponents() {
  const byId = new Map<string, ComponentLine>()
  let since: string | null = null

  return {
    add(story: readonly StoryResult[]) {
      const [first] = story

      if (!first || story.some(({ unchangedSince }) => unchangedSince === undefined)) {
        return
      }

      const id = findComponentId(first.storyId)
      since ??= first.unchangedSince ?? null
      byId.set(id, { id, name: describeStory(first).component, stories: (byId.get(id)?.stories ?? 0) + 1 })
    },
    /** `since` is the commit of the earlier run. */
    finish: () => ({ since, components: sortByName([...byId.values()]) })
  }
}

/** Capital letters don't matter for the order. */
const sortByName = <Line extends { name: string }>(lines: readonly Line[]): readonly Line[] =>
  lines
    .map((line) => ({ line, key: line.name.toLowerCase() }))
    .toSorted((one, other) => (one.key < other.key ? -1 : Number(one.key > other.key)))
    .map(({ line }) => line)
