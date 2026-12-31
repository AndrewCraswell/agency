import type { LinePage, SavedLine } from "../../contracts/runLines.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { headOf } from "../../slicedRun.ts"
import type { FoundStories, StoryRow, StorySearch } from "../model.ts"
import { groupPages, projectRow } from "../projectRow.ts"
import { REVIEW_GROUPS, type ReviewGroupId } from "../storyGroups.ts"
import { backgroundOf } from "./describeMode.ts"
import type { ShowPicture } from "./pictures.ts"
import { countGroups, knowStates, noStories, type StoryState } from "./storyStates.ts"

interface FoundLine {
  line: SavedLine
  state: StoryState & { group: ReviewGroupId }
}

/**
 * Lists stories in the order that people review them. It reads the lines of a run, and never its results. For a plain page request, it
 * only reads the pages with the lines to list. Searches, positions and draft decisions need the short lines.
 */
export async function listStories(
  run: SlicedRun,
  { text, ...search }: StorySearch,
  showPicture: ShowPicture
): Promise<FoundStories> {
  const wanted = text.trim().toLowerCase()

  const { found, groups, position, pages } =
    wanted || search.brokenOnly || search.edits || search.approveAll || search.verdict || search.locate
      ? await searchLines(run, wanted, search)
      : await readLines(run, search)

  const head = headOf(run)

  return {
    groups,
    position,
    pages,
    stories: await Promise.all(
      found.map(async ({ line, state }): Promise<StoryRow> => {
        const { component, group, id, name, picture } = line

        return {
          id,
          title: component,
          subtitle: name,
          kind: group,
          ...projectRow(
            id,
            describeRow({ line, state }),
            search,
            state.shots.some((shot) => shot.verdict === "rejected")
          ),
          picture: picture && (await showPicture(picture, backgroundOf(head, picture.mode)))
        }
      })
    )
  }
}

type Part = Omit<StorySearch, "text">

function describeRow({ line, state }: FoundLine) {
  const modes = (matches: (shot: StoryState["shots"][number]) => boolean) =>
    line.shots.flatMap(([mode], index) => (matches(state.shots[index]!) ? [mode] : []))

  return {
    group: state.group,
    verdict: state.verdict,
    block: state.block,
    waiting: modes((shot) => shot.isWaiting),
    ready: modes((shot) => shot.isReady)
  }
}

interface Found {
  pages?: FoundStories["pages"]
  position?: FoundStories["position"]
  groups: Record<ReviewGroupId, number>
  found: readonly FoundLine[]
}

/** Lists the shown stories on a page with how far their review is. */
function describeLines(run: SlicedRun, { kinds, lines }: LinePage): readonly FoundLine[] {
  const { find } = knowStates(run, kinds)

  return lines.flatMap((line) => {
    const state = find(line.shots.map(([, kind]) => kind))
    const { group } = state

    return group ? [{ line, state: { ...state, group } }] : []
  })
}

/** Reads one group from the place where the list goes on, or all of them until there are enough lines. */
async function readLines(run: SlicedRun, { count, from, group }: Part): Promise<Found> {
  const { lines } = run.saved
  const groups = countGroups(run, (await lines.readSums()).stories)
  const found: FoundLine[] = []

  for (const wanted of group ? [group] : REVIEW_GROUPS) {
    const range = { from, to: from + count - found.length }

    if (groups[wanted] <= range.from || range.to <= range.from) {
      continue
    }

    for await (const { page, start } of lines.readPages((tally) => countGroups(run, tally)[wanted], range)) {
      const inGroup = describeLines(run, page).filter(({ state }) => state.group === wanted)
      found.push(...inGroup.slice(Math.max(0, range.from - start), range.to - start))
    }
  }

  return { groups, found }
}

/** Looks at every line, and keeps only those to list. */
async function searchLines(run: SlicedRun, text: string, search: Part): Promise<Found> {
  const { count, from, group } = search
  const layout = groupPages()
  let position: FoundStories["position"]
  const groups = noStories()
  const found: Record<ReviewGroupId, FoundLine[]> = { attention: [], change: [], flaky: [], known: [], done: [] }

  for await (const { page } of run.saved.lines.readPages(({ stories }) => stories.length)) {
    for (const match of describeLines(run, page)) {
      const { line } = match

      if (!text || `${line.component} ${line.name}`.toLowerCase().includes(text)) {
        const state =
          search.approveAll || (search.edits && Object.hasOwn(search.edits, line.id))
            ? projectRow(
                line.id,
                describeRow(match),
                search,
                match.state.shots.some((shot) => shot.verdict === "rejected")
              )
            : match.state

        if (search.verdict && state.verdict !== search.verdict) {
          continue
        }

        if (
          search.brokenOnly &&
          !match.state.shots.some((shot) => shot.isWaiting && !shot.isReady && !shot.isHeldByIssues)
        ) {
          continue
        }

        const place = groups[state.group]

        if (search.count === 1) {
          layout.add(state.group, line.component, place)
        }

        if (search.locate === line.id) {
          position = { group: state.group, index: place }
        }

        groups[state.group] += 1

        if ((!group || group === state.group) && place >= from && place < from + count) {
          found[state.group].push(match)
        }
      }
    }
  }

  return { groups, position, pages: layout.pages, found: REVIEW_GROUPS.flatMap((id) => found[id]).slice(0, count) }
}
