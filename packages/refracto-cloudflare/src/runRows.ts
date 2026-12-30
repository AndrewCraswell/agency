import type { StoredRuns } from "@better-apps/refracto/adapters/objectStorage"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import type {
  ApprovedChange,
  BriefFilter,
  BriefStore,
  ComponentChange,
  RunBrief,
  RunView
} from "@better-apps/refracto/review/briefStore"
import { matches } from "@better-apps/refracto/review/local/findRuns"
import { headOf } from "@better-apps/refracto/slicedRun"
import { and, desc, eq, or, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { componentChanges, projects, runs } from "./database/schema.ts"
import { isOneOf, type D1Database } from "./organizationRecords.ts"
import { timed } from "./timings.ts"

/** Goes up when a `RunBrief` or a `ComponentChange` changes. A row from before then is made again after the next list. */
const FORMAT = 4

/**
 * Lists can still show rows from this format on, so nobody waits for the new ones. Set it to `FORMAT` when a list needs
 * something that the rows before don't have, or when the files that they are from count no longer. Everyone then waits once
 * for the rows of their project.
 */
const OLDEST_SHOWN = 4

/** A number at the start of a text counts as that number. */
const isShown = sql`cast(${runs.version} as integer) >= ${OLDEST_SHOWN}`

/** How many files one step of a search passes. Most of them have a row already, so it reads only a few. */
const PASSED_AT_ONCE = 100

/** Each file can be large, and a Worker has little time. A list that needs more goes on in another step. */
const MOST_READ = 10

/** As many names as the storage returns at once. */
const LISTED_AT_ONCE = 1000

/** A list looks for this many missing pictures again. Usually there are none. */
const MOST_LOOKED_FOR = 50

/** For a component with more text than fits into a row. */
const MOST_WAITING_STORIES = 1000

/** A row can have 2 MB in Cloudflare's database, and a character up to three bytes. */
const MOST_CHARACTERS = 600_000

export interface RunRowsOptions {
  projectId: string
  /** The files of the runs. They are always right, and the rows only save reading them. */
  files: Pick<StoredRuns, "findFiles" | "listFiles" | "listIds" | "readFile">
  brief(this: void, run: SlicedRun): Promise<BriefedRun>
  /** Whether the storage has a picture now. */
  hasPicture(this: void, hash: string): Promise<boolean>
}

export interface BriefedRun {
  brief: RunBrief
  changes: AsyncIterable<ComponentChange> | readonly ComponentChange[]
  /**
   * The hashes of the pictures that a list should show, but that the storage didn't have. It has those of the changes once
   * someone has read them.
   */
  missingPictures: ReadonlySet<string>
}

const isItsRun = and(eq(runs.projectId, componentChanges.projectId), eq(runs.id, componentChanges.runId))

/** What the history of a component says about a run. The rest of what is saved about it can be large. */
const ITS_NAME = sql<ApprovedChange["run"]>`json_object(
  'id', ${runs.id},
  'branch', ${runs.brief} ->> 'branch',
  'title', ${runs.brief} ->> 'title',
  'author', ${runs.brief} -> 'author',
  'pullRequest', ${runs.brief} -> 'pullRequest'
)`.mapWith(runs.brief)

export interface StoredBriefs extends BriefStore {
  /** Brings the rows of one run up to date. A list only does that for the runs that it shows. */
  renew(this: void, id: string): Promise<void>
  /**
   * Does what the lists before have left for later: they show rows of an older format, and runs without the pictures that
   * weren't there. It makes a few of them again.
   */
  catchUp(this: void): Promise<void>
}

export type RunRows = ReturnType<typeof runRows>

/** Keeps a small row for each run of all projects, so that a list doesn't read the results of its runs. */
export function runRows(database: D1Database) {
  const orm = drizzle(database, { casing: "snake_case" })

  /** Opens the rows of one project. CI saves runs past this server, so a list makes the rows that are missing. */
  function open({ projectId, files, brief, hasPicture }: RunRowsOptions): StoredBriefs {
    const isApproved = and(eq(componentChanges.projectId, projectId), sql`${componentChanges.approvedAt} is not null`)

    /** Two lists of one page can need the same row. */
    const making = new Map<string, Promise<void>>()

    /** The pictures that are missing in rows that a list has shown, by the ID of the run. An old row has to go in any case. */
    const shown = new Map<string, { isOld: boolean; missingPictures: readonly string[] }>()

    /** Many runs don't fit into a Worker's memory, so each one waits for the one before, also those of another list. */
    let last: Promise<void> = Promise.resolve()

    async function read(ids: readonly string[], filter: BriefFilter) {
      const found = await timed("rows", async () => selectRows(ids, filter))

      return new Map(found.map((row) => [row.id, row]))
    }

    const selectRows = (ids: readonly string[], filter: BriefFilter) =>
      orm
        .select({
          id: runs.id,
          version: runs.version,
          missingPictures: runs.missingPictures,
          brief: sql<RunBrief | null>`case when ${isFound(filter)} then ${runs.brief} end`.mapWith(runs.brief)
        })
        .from(runs)
        .where(and(eq(runs.projectId, projectId), isOneOf(runs.id, ids)))

    async function save(id: string): Promise<void> {
      const stored = await files.readFile(id)

      if (!stored) {
        return
      }

      const { version } = stored
      const run = headOf(stored.run)
      const briefed = await brief(stored.run)
      const packs = run.onlyStories ? [] : await packChanges(briefed.changes)

      const row = {
        version: toVersion(version),
        commit: run.commit,
        author: (run.author?.name ?? "").toLowerCase(),
        authorEmail: (run.author?.email ?? "").toLowerCase(),
        isListed: !run.onlyStories,
        brief: fit(briefed.brief),
        missingPictures: [...briefed.missingPictures]
      }

      // Someone can delete the project at the same moment.
      const itsProject = orm
        .select({
          projectId: projects.id,
          id: sql`${id}`.as("id"),
          version: sql`${row.version}`.as("version"),
          commit: sql`${row.commit}`.as("commit"),
          author: sql`${row.author}`.as("author"),
          authorEmail: sql`${row.authorEmail}`.as("author_email"),
          isListed: sql`${Number(row.isListed)}`.as("is_listed"),
          brief: sql`${JSON.stringify(row.brief)}`.as("brief"),
          missingPictures: sql`${JSON.stringify(row.missingPictures)}`.as("missing_pictures")
        })
        .from(projects)
        .where(eq(projects.id, projectId))

      // All at once, so that the version of the run is right for its changes, too.
      await orm.batch([
        orm
          .insert(runs)
          .select(itsProject)
          .onConflictDoUpdate({ target: [runs.projectId, runs.id], set: row }),
        orm
          .delete(componentChanges)
          .where(and(eq(componentChanges.projectId, projectId), eq(componentChanges.runId, id))),
        ...packs.map((pack) =>
          orm.insert(componentChanges).select(
            orm
              .select({
                projectId: runs.projectId,
                runId: sql`${runs.id}`.as("run_id"),
                componentId: sql`value ->> 'componentId'`.as("component_id"),
                waiting: sql`value -> 'waiting'`.as("waiting"),
                approvedAt: sql`value -> 'approved' ->> 'at'`.as("approved_at"),
                shot: sql`value -> 'approved' -> 'shot'`.as("shot")
              })
              .from(runs)
              .innerJoin(sql`json_each(${pack})`, sql`true`)
              .where(and(eq(runs.projectId, projectId), eq(runs.id, id)))
          )
        )
      ])
    }

    /** The changes of these runs that still wait, in the order of the newest run first. */
    const isWaitingIn = (runIds: readonly string[]) =>
      and(
        eq(componentChanges.projectId, projectId),
        isOneOf(componentChanges.runId, runIds),
        sql`${componentChanges.waiting} ->> 'changeId' is not null`
      )

    /** Finds out which of these pictures the storage has by now. */
    async function findArrived(missing: readonly string[]): Promise<ReadonlySet<string>> {
      const hashes = [...new Set(missing)]
      // When there are more, each list looks for others. So one that stays missing can't keep the rest from being found.
      const start = hashes.length > MOST_LOOKED_FOR ? Math.floor(Math.random() * hashes.length) : 0
      const wanted = [...hashes.slice(start), ...hashes.slice(0, start)].slice(0, MOST_LOOKED_FOR)
      const looks = await Promise.all(wanted.map(async (hash) => ((await hasPicture(hash)) ? [hash] : [])))

      return new Set(looks.flat())
    }

    async function make(id: string): Promise<void> {
      const work = making.get(id) ?? last.then(() => save(id)).finally(() => making.delete(id))
      making.set(id, work)
      last = work.catch(() => undefined)
      await work
    }

    /** Lists the runs of a branch since the newest one from before `start`, the newest first. */
    async function listSince(branch: string, start: string): Promise<string[]> {
      const ids: string[] = []
      let before: string | undefined

      for (;;) {
        const found = await files.listIds(LISTED_AT_ONCE, { branch, before })
        ids.push(...found)
        before = found.at(-1)

        if (found.length < LISTED_AT_ONCE || before! < start) {
          return ids
        }
      }
    }

    async function renew(id: string): Promise<void> {
      // It can have read the file before the change, so its row would be old.
      await making.get(id)?.catch(() => undefined)
      await make(id)
    }

    async function catchUp(): Promise<void> {
      const left = [...shown]
      shown.clear()
      const arrived = await findArrived(left.flatMap(([, { missingPictures }]) => missingPictures))

      const due = left.filter(
        ([, { isOld, missingPictures }]) => isOld || missingPictures.some((hash) => arrived.has(hash))
      )

      for (const [id] of due.slice(0, MOST_READ)) {
        await make(id)
      }
    }

    return {
      renew,
      catchUp,
      listWaiting: async (runIds) =>
        orm
          .select({
            runId: componentChanges.runId,
            componentId: componentChanges.componentId,
            changeId: sql<string>`${componentChanges.waiting} ->> 'changeId'`
          })
          .from(componentChanges)
          .where(isWaitingIn(runIds))
          .orderBy(desc(componentChanges.runId), componentChanges.componentId),
      async listWaitingStories(runIds) {
        const found = await orm
          .select({ runId: componentChanges.runId, waiting: componentChanges.waiting })
          .from(componentChanges)
          .where(isWaitingIn(runIds))
          .orderBy(desc(componentChanges.runId), componentChanges.componentId)

        return found.flatMap(({ runId, waiting }) => (waiting?.stories ?? []).map((story) => ({ ...story, runId })))
      },
      async findChangeDates(componentIds) {
        const newest = orm
          .select({ at: componentChanges.approvedAt })
          .from(componentChanges)
          .innerJoin(runs, isItsRun)
          .where(and(isApproved, isShown, sql`${componentChanges.componentId} = wanted.value`))
          .orderBy(desc(componentChanges.runId))
          .limit(1)

        const found = await orm.all<{ id: string; at: string | null }>(
          sql`select value as id, (${newest}) as at from json_each(${JSON.stringify(componentIds)}) as wanted`
        )

        return new Map(found.flatMap(({ id, at }) => (at === null ? [] : [[id, at] as const])))
      },
      async listApproved(componentId, limit) {
        const found = await orm
          .select({ run: ITS_NAME, at: componentChanges.approvedAt, shot: componentChanges.shot })
          .from(componentChanges)
          .innerJoin(runs, isItsRun)
          .where(and(isApproved, isShown, eq(componentChanges.componentId, componentId)))
          .orderBy(desc(componentChanges.runId))
          .limit(limit)

        return found.flatMap(({ run, at, shot }) => (at !== null && shot ? [{ run, at, shot }] : []))
      },
      async countOpenIssues(branches, before) {
        const start = before.toSorted()[0] ?? ""

        const lists = await timed("files", async () =>
          Promise.all(branches.map(async (branch) => listSince(branch, start)))
        )

        // The newest one of each branch. An ID can be from the end of a run, so only the rows say which of them started last.
        const wanted = before.map((end) => lists.flatMap((branchIds) => branchIds.find((id) => id < end) ?? []))
        const ids = [...new Set(wanted.flat())]
        const listed = await timed("files", () => files.findFiles(ids))
        let rows = await read(ids, {})
        const old = listed.filter(({ id, version }) => !canShow(rows.get(id)?.version, version))

        for (const { id } of old) {
          await timed("newRows", () => make(id))
        }

        if (old.length > 0) {
          rows = await read(ids, {})
        }

        return wanted.map((candidates) => {
          const [latest] = candidates
            .flatMap((id) => rows.get(id)?.brief ?? [])
            .toSorted((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))

          return latest?.openIssueCount ?? null
        })
      },
      async find(limit, filter = {}) {
        const { after, before, branch, pullRequest, commit, author } = filter
        const isIndexed = branch !== undefined || pullRequest !== undefined
        const isSearch = commit !== undefined || author !== undefined
        const most = isSearch && !isIndexed ? PASSED_AT_ONCE : limit
        const listed = await timed("files", () => files.listFiles(most, { after, before, branch, pullRequest }))

        const ids = listed.map(({ id }) => id)
        let rows = await read(ids, filter)
        const old = listed.filter(({ id, version }) => !canShow(rows.get(id)?.version, version))

        for (const { id } of old.slice(0, MOST_READ)) {
          await timed("newRows", () => make(id))
        }

        if (old.length > 0) {
          rows = await read(ids, filter)
        }

        for (const [id, { version, missingPictures }] of rows) {
          const isOld = !version.startsWith(`${FORMAT} `)

          if (isOld || missingPictures.length > 0) {
            shown.set(id, { isOld, missingPictures })
          }
        }

        const rest = old[MOST_READ]
        const passed = rest ? ids.slice(0, ids.indexOf(rest.id)) : ids
        const briefs = passed.flatMap((id) => rows.get(id)?.brief ?? [])
        // The files are in one folder for each branch, and in one for each pull request, but not in one for both.
        const found = briefs.filter((run) => matches(run, { branch, pullRequest }))

        if (found.length > limit) {
          return { briefs: found.slice(0, limit), next: found[limit - 1]!.id }
        }

        return { briefs: found, next: rest || listed.length === most ? (passed.at(-1) ?? null) : null }
      }
    }
  }

  return { open }
}

const toVersion = (version: string) => `${FORMAT} ${version}`

/** Whether a row still says what the file does. */
function canShow(saved: string | undefined, version: string): boolean {
  const [format, ...rest] = saved?.split(" ") ?? []

  return Number(format) >= OLDEST_SHOWN && rest.join(" ") === version
}

function isFound({ commit, author }: BriefFilter) {
  const wanted = author?.toLowerCase()

  return and(
    eq(runs.isListed, true),
    commit === undefined ? undefined : sql`instr(${runs.commit}, ${commit}) = 1`,
    wanted === undefined ? undefined : or(sql`instr(${runs.author}, ${wanted}) > 0`, eq(runs.authorEmail, wanted))
  )
}

/** Puts the changes into as few texts as fit into one value of the database each. */
async function packChanges(changes: BriefedRun["changes"]): Promise<string[]> {
  const packs: string[][] = []
  let size = Infinity

  for await (const change of changes) {
    const text = JSON.stringify(fitChange(change))
    size += text.length

    if (size > MOST_CHARACTERS) {
      packs.push([])
      size = text.length
    }

    packs.at(-1)!.push(text)
  }

  return packs.map((pack) => `[${pack.join(",")}]`)
}

/** Thousands of stories of one component can wait. A search then finds them without pictures, and only the first ones. */
function fitChange(change: ComponentChange): ComponentChange {
  const { waiting } = change

  if (!waiting || JSON.stringify(change).length <= MOST_CHARACTERS) {
    return change
  }

  const stories = waiting.stories.slice(0, MOST_WAITING_STORIES).map((story) => ({ ...story, picture: null }))

  return { ...change, waiting: { ...waiting, stories } }
}

/** One story can have so many modes that its pictures alone fill a row. The list then shows the run without them. */
function fit(brief: RunBrief): RunBrief {
  if (JSON.stringify(brief).length <= MOST_CHARACTERS) {
    return brief
  }

  const { view, ownViews } = brief

  return {
    ...brief,
    view: withoutPictures(view),
    ...(ownViews && {
      ownViews: {
        others: withoutPictures(ownViews.others),
        byPerson: Object.fromEntries(
          Object.entries(ownViews.byPerson).map(([personId, own]) => [personId, withoutPictures(own)])
        )
      }
    })
  }
}

const withoutPictures = (view: RunView): RunView => ({ ...view, preview: [] })
