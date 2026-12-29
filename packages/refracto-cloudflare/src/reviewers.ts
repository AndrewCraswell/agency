import type { RunFilter } from "@better-apps/refracto/contracts/recordStore"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { DecisionRefusedError } from "@better-apps/refracto/decisionRefused"
import { isOnMain } from "@better-apps/refracto/engine/mainBranch"
import { plural } from "@better-apps/refracto/plural"
import { listChangedStories } from "@better-apps/refracto/review/local/describeChanges"
import { titleOf } from "@better-apps/refracto/review/local/describeRun"
import type { AskedReviewer, ReviewedRun, ReviewerStore } from "@better-apps/refracto/review/reviewerStore"
import { and, asc, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { alias } from "drizzle-orm/sqlite-core"
import { people, runReviewers } from "./database/schema.ts"
import type { Tell } from "./notices.ts"
import { isOneOf, type D1Database } from "./organizationRecords.ts"
import { shownName } from "./personName.ts"
import type { ProjectPeople } from "./projectPeople.ts"
import type { Reviewer } from "./signIn.ts"

export interface ReviewersOptions {
  projectId: string
  reviewer: Reviewer
  findReviewer: ProjectPeople["findReviewer"]
  /** Rejects when they can't approve. */
  checkApprover(this: void): Promise<void>
  tell: Tell
}

export type Reviewers = ReturnType<typeof reviewers>

/** Keeps who was asked to review the runs of all projects. */
export function reviewers(database: D1Database) {
  const orm = drizzle(database, { casing: "snake_case" })
  const askers = alias(people, "askers")

  /** Opens the reviewers of one project for one person, who was let into it before. */
  function open({ projectId, reviewer, findReviewer, checkApprover, tell }: ReviewersOptions): ReviewerStore {
    async function check(personId: string) {
      const found = await findReviewer(personId)

      if (!found) {
        throw new DecisionRefusedError("This person can’t open the project, so they can’t review its runs.")
      }

      if (!found.canReview) {
        throw new DecisionRefusedError(`${found.name} can only look at this project, so they can’t review its runs.`)
      }

      return found
    }

    return {
      myId: reviewer.id,
      checkApprover,
      async check(personId) {
        await check(personId)
      },
      async list(runs) {
        const placeOf = new Map(runs.map((run) => [run.id, toPlace(run)]))

        const found = await orm
          .select({
            place: runReviewers.place,
            personId: runReviewers.userId,
            isOptional: runReviewers.isOptional,
            askedBy: runReviewers.askedBy,
            name: people.name,
            askerName: askers.name
          })
          .from(runReviewers)
          // The run waits for them even when nobody knows their name anymore.
          .leftJoin(people, eq(people.id, runReviewers.userId))
          .leftJoin(askers, eq(askers.id, runReviewers.askedBy))
          .where(and(eq(runReviewers.projectId, projectId), isOneOf(runReviewers.place, [...placeOf.values()])))
          .orderBy(asc(runReviewers.createdAt), asc(runReviewers.userId))

        const byPlace = Map.groupBy(found, ({ place }) => place)

        const describe = ({
          personId,
          isOptional,
          askedBy,
          name,
          askerName
        }: (typeof found)[number]): AskedReviewer => ({
          personId,
          name: name === null ? "Someone" : shownName(name),
          isOptional,
          askedBy: askerName === null ? null : { id: askedBy, name: shownName(askerName) }
        })

        return new Map(Array.from(placeOf, ([id, place]) => [id, (byPlace.get(place) ?? []).map(describe)]))
      },
      async save(run, { personIds, isOptional }) {
        const place = toPlace(run)

        const found = await Promise.all(
          personIds.map(async (personId) => ({ id: personId, name: (await check(personId)).name }))
        )

        const known = await orm
          .select({ id: runReviewers.userId })
          .from(runReviewers)
          .where(and(eq(runReviewers.projectId, projectId), eq(runReviewers.place, place)))

        // A query can only have 100 values, so everyone has their own ones.
        const [first, ...others] = found.flatMap((person) => [
          orm.insert(people).values(person).onConflictDoNothing(),
          orm
            .insert(runReviewers)
            .values({ projectId, place, userId: person.id, isOptional, askedBy: reviewer.id })
            .onConflictDoUpdate({
              target: [runReviewers.projectId, runReviewers.place, runReviewers.userId],
              set: { isOptional }
            })
        ])

        if (first) {
          await orm.batch([first, ...others])

          tell(async () => ({
            run: { id: run.id, title: titleOf(run) },
            about: plural(listChangedStories(run).length, "story", "stories"),
            commentId: null,
            news: [{ kind: "review", to: personIds.filter((personId) => known.every(({ id }) => id !== personId)) }]
          }))
        }
      },
      async remove(run, personIds) {
        await orm
          .delete(runReviewers)
          .where(
            and(
              eq(runReviewers.projectId, projectId),
              eq(runReviewers.place, toPlace(run)),
              isOneOf(runReviewers.userId, personIds)
            )
          )
      }
    }
  }

  return { open }
}

/**
 * Another push to a pull request keeps its reviewers. Every run on the main branch stands for itself, and a branch can have
 * another pull request later.
 */
export function toPlace({ id, branch, pullRequest }: ReviewedRun & Pick<RunRecord, "branch">): string {
  if (pullRequest) {
    return `pull request ${pullRequest.number}`
  }

  return isOnMain({ branch }) ? `run ${id}` : `branch ${branch}`
}

/** Where to look for the runs of a place. */
export function parsePlace(place: string): { runId: string } | Pick<RunFilter, "branch" | "pullRequest"> {
  const [, kind, name = ""] = /^(pull request|run|branch) (.+)$/.exec(place) ?? []

  if (kind === "pull request") {
    return { pullRequest: Number(name) }
  }

  return kind === "run" ? { runId: name } : { branch: name }
}
