import type { StoredRuns } from "@better-apps/refracto/adapters/objectStorage"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import type { BriefFilter, BriefStore, RunBrief, RunView } from "@better-apps/refracto/review/briefStore"
import { matches } from "@better-apps/refracto/review/local/findRuns"
import { and, eq, or, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { projects, runs } from "./database/schema.ts"
import { isOneOf, type D1Database } from "./organizationRecords.ts"

/** Goes up when a `RunBrief` changes. A row from before then counts as old, so the next list makes it again. */
const FORMAT = 1

/** How many files one step of a search passes. Most of them have a row already, so it reads only a few. */
const PASSED_AT_ONCE = 100

/** Each file can be large, and a Worker has little time. A list that needs more goes on in another step. */
const MOST_READ = 10

/** A list looks for this many missing pictures again, those of the newest runs first. Usually there are none. */
const MOST_LOOKED_FOR = 50

/** A row can have 2 MB in Cloudflare's database, and a character up to three bytes. */
const MOST_CHARACTERS = 600_000

export interface RunRowsOptions {
  projectId: string
  /** The files of the runs. They are always right, and the rows only save reading them. */
  files: Pick<StoredRuns, "listFiles" | "readFile">
  brief(this: void, run: RunRecord): Promise<BriefedRun>
  /** Whether the storage has a picture now. */
  hasPicture(this: void, hash: string): Promise<boolean>
}

export interface BriefedRun {
  brief: RunBrief
  /** The hashes of the pictures that a list should show, but that the storage didn't have. */
  missingPictures: readonly string[]
}

export type RunRows = ReturnType<typeof runRows>

/** Keeps a small row for each run of all projects, so that a list doesn't read the results of its runs. */
export function runRows(database: D1Database) {
  const orm = drizzle(database, { casing: "snake_case" })

  /** Opens the rows of one project. CI saves runs past this server, so a list makes the rows that are missing. */
  function open({ projectId, files, brief, hasPicture }: RunRowsOptions): BriefStore {
    /** Two lists of one page can need the same row. */
    const making = new Map<string, Promise<void>>()

    async function read(ids: readonly string[], filter: BriefFilter) {
      const found = await orm
        .select({
          id: runs.id,
          version: runs.version,
          missingPictures: runs.missingPictures,
          brief: sql<RunBrief | null>`case when ${isFound(filter)} then ${runs.brief} end`.mapWith(runs.brief)
        })
        .from(runs)
        .where(and(eq(runs.projectId, projectId), isOneOf(runs.id, ids)))

      return new Map(found.map((row) => [row.id, row]))
    }

    async function save(id: string): Promise<void> {
      const stored = await files.readFile(id)

      if (!stored) {
        return
      }

      const { run, version } = stored
      const briefed = await brief(run)

      const row = {
        version: toVersion(version),
        commit: run.commit,
        author: (run.author?.name ?? "").toLowerCase(),
        authorEmail: (run.author?.email ?? "").toLowerCase(),
        isListed: !run.onlyStories,
        brief: fit(briefed.brief),
        missingPictures: briefed.missingPictures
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

      await orm
        .insert(runs)
        .select(itsProject)
        .onConflictDoUpdate({ target: [runs.projectId, runs.id], set: row })
    }

    /** Finds out which of these pictures the storage has by now. */
    async function findArrived(missing: readonly string[]): Promise<ReadonlySet<string>> {
      const hashes = [...new Set(missing)].slice(0, MOST_LOOKED_FOR)
      const looks = await Promise.all(hashes.map(async (hash) => ((await hasPicture(hash)) ? [hash] : [])))

      return new Set(looks.flat())
    }

    async function make(id: string): Promise<void> {
      const work = making.get(id) ?? save(id).finally(() => making.delete(id))
      making.set(id, work)
      await work
    }

    return {
      async find(limit, filter = {}) {
        const { after, before, branch, pullRequest, commit, author } = filter
        const isIndexed = branch !== undefined || pullRequest !== undefined
        const isSearch = commit !== undefined || author !== undefined
        const most = isSearch && !isIndexed ? PASSED_AT_ONCE : limit
        const listed = await files.listFiles(most, { after, before, branch, pullRequest })

        const ids = listed.map(({ id }) => id)
        let rows = await read(ids, filter)
        const arrived = await findArrived(ids.flatMap((id) => rows.get(id)?.missingPictures ?? []))

        const old = listed.filter(({ id, version }) => {
          const row = rows.get(id)

          return row?.version !== toVersion(version) || row.missingPictures.some((hash) => arrived.has(hash))
        })

        // One after another, because many runs don't fit into a Worker's memory.
        for (const { id } of old.slice(0, MOST_READ)) {
          await make(id)
        }

        if (old.length > 0) {
          rows = await read(ids, filter)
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

function isFound({ commit, author }: BriefFilter) {
  const wanted = author?.toLowerCase()

  return and(
    eq(runs.isListed, true),
    commit === undefined ? undefined : sql`instr(${runs.commit}, ${commit}) = 1`,
    wanted === undefined ? undefined : or(sql`instr(${runs.author}, ${wanted}) > 0`, eq(runs.authorEmail, wanted))
  )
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
