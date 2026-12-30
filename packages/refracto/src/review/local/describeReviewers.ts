import type { RunAnswer } from "../../contracts/runRecord.ts"
import type { RunBrief } from "../briefStore.ts"
import type { Person, Reviewer, RunOutcome, Someone } from "../model.ts"
import type { AskedReviewer } from "../reviewerStore.ts"
import { describePerson } from "./describePerson.ts"

/** Who can review a run, where several people can. */
export interface Reviewing {
  /** The account of the person who is looking. */
  myId: string
  asked: readonly AskedReviewer[]
}

type ReviewedRun = Pick<RunBrief, "answers" | "review">

type Answer = Omit<RunAnswer, "decisions">

/** Lists who reviews a run. Without `reviewing`, that is only the person who uses this computer. */
export function describeReviewers(
  run: ReviewedRun,
  me: Person,
  outcome: RunOutcome,
  reviewing: Reviewing | undefined
): readonly Reviewer[] {
  const { answers = [], review } = run
  const single = describeSingle(run, me, outcome)

  if (!reviewing || (outcome === "unchanged" && answers.length === 0)) {
    return [single]
  }

  const { asked, myId } = reviewing
  const answerOf = new Map(answers.map((answer) => [answer.personId, answer]))
  const known = new Set(asked.map(({ personId }) => personId))
  const toPerson = (id: string, person: Omit<Person, "id">) => toSomeone(id === myId ? me : { id, ...person })

  const listed = [
    ...asked.map(({ personId, name, isOptional, askedBy }) => ({
      ...describeAnswer(answerOf.get(personId)),
      person: toPerson(personId, { name, email: null }),
      isOptional,
      reason: askedBy && `Asked by ${askedBy.id === myId ? "you" : askedBy.name}`
    })),
    ...answers
      .filter(({ personId, verdict }) => !known.has(personId) && verdict !== null)
      .map((answer) => ({
        ...describeAnswer(answer),
        person: toPerson(answer.personId, toDetails(answer)),
        isOptional: false,
        reason: null
      }))
  ]

  // Someone reviewed it before several people could.
  const isOlder = review !== null && answers.length === 0
  // While nobody has to answer, everyone who can approve might.
  const isOpen = outcome === "review" && listed.every(({ isOptional }) => isOptional)
  const isListed = listed.some(({ person }) => person.id === me.id)

  return listed.length === 0 || isOlder || (isOpen && !isListed) ? [...listed, single] : listed
}

const toSomeone = (person: Person): Someone => ({
  ...person,
  job: null,
  group: null,
  owns: null,
  canOpenProject: true
})

const describeAnswer = (answer: Answer | undefined): Pick<Reviewer, "answeredAt" | "state"> =>
  answer?.verdict ? { state: answer.verdict, answeredAt: answer.submittedAt } : { state: "waiting", answeredAt: null }

function toDetails({ reviewer }: Answer): Omit<Person, "id"> {
  const { name, email } = reviewer ? describePerson(reviewer) : { name: "Former user", email: null }

  return { name, email }
}

function describeSingle({ review }: ReviewedRun, me: Person, outcome: RunOutcome): Reviewer {
  return {
    person: toSomeone(review?.reviewer ? describePerson(review.reviewer) : me),
    state: outcome === "approved" || outcome === "rejected" ? outcome : "waiting",
    answeredAt: review?.submittedAt ?? null,
    isOptional: false,
    reason: null
  }
}
