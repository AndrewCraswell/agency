import { useNavigate } from "@tanstack/react-router"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useEffect, useEffectEvent, useState } from "react"
import type { ReviewSubmission, RunDetails } from "../../../../../../review/model.ts"
import type { RefusalReason } from "../../../../../../review/reviewRefused.ts"
import { describeError, type RequestProblem } from "../../../../../shared/api/describeError.ts"
import { useSubmitReviewMutation } from "../../../../../shared/api/reviewApi.ts"
import { useLazyGetAccountQuery } from "../../../../../shared/api/signInApi.ts"
import { EMPTY_COMMENT } from "../../../../../shared/components/CommentBox/commentDraft.ts"
import { useInviteGuests } from "../../../../../shared/components/CommentBox/useInviteGuests.ts"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { projectAddress } from "../../../../../shared/projectAddress.ts"
import { useDrafts } from "../../../../../shared/state/drafts.ts"
import type { Review } from "../../../useReview.ts"
import { keepReview, takeReview } from "./pendingReview.ts"
import { describeResult, describeSubmitProblem, findStanding, NOT_SENT } from "./SubmitReview.utils.ts"

/** How the server says that someone came back from connecting their account. */
const RESULTS = ["connected", "declined", "interrupted", "unavailable"] as const

/** The status of an answer about a run that nobody has to review anymore. */
const OUTDATED = 409

type ConnectionResult = (typeof RESULTS)[number]

/** What stands between a review and the repository. */
export type ReviewObstacle =
  | { kind: "declined" | "sending" | "unavailable" }
  | { [Kind in RefusalReason | "notSent"]: { kind: Kind; message: string } }[RefusalReason | "notSent"]

/** What the page says once a review arrived. */
export interface SentMessage {
  title: string
  body?: string
  /** Where the page goes then, instead of the list of runs. */
  to?: "/runs/last-steps"
}

/** Sends a review. If that needs a connected account, it goes on by itself once someone comes back with one. */
export function useSendReview(run: RunDetails, review: Review, sent?: SentMessage) {
  const navigate = useNavigate()
  const notify = useNotify()
  const inviteGuests = useInviteGuests()
  const { me } = useMe()
  const discard = useDrafts((store) => store.discard)
  const [submitReview, { isLoading, error, reset }] = useSubmitReviewMutation()
  const [loadAccount, { isFetching }] = useLazyGetAccountQuery()
  const [result, setResult] = useQueryState("connection", parseAsStringLiteral(RESULTS))
  /** How connecting went, until someone closes the message about it. */
  const [returnedWith, setReturnedWith] = useState(result)
  const owner = me && { project: projectAddress, runId: run.id, personId: me.id }
  const problem = error ? describeError(error) : null

  const obstacle = findObstacle({
    returnedWith,
    isGoingOn: returnedWith === "connected" && (isFetching || isLoading),
    problem
  })

  /** Returns whether there is nothing left to send. */
  async function send(submission: ReviewSubmission, body?: string): Promise<boolean> {
    const { error: refusal } = await submitReview({ runId: run.id, submission })

    if (refusal) {
      const { status, message } = describeError(refusal)
      const isTooLate = status === OUTDATED

      if (isTooLate) {
        // The page now shows the run without anything to decide, so no dialog is left to say it.
        reset()
        notify({ title: NOT_SENT, body: message, intent: "error" })
      }

      return isTooLate
    }

    const isRejecting = Object.values(submission.verdicts).some((shots) => Object.values(shots).includes("rejected"))

    const { to = "/runs", ...answer } = sent ?? {
      ...describeResult(run, isRejecting, findStanding(run, me?.id)),
      to: undefined
    }

    discard(run.id)
    notify(body ? { ...answer, body } : answer)
    inviteGuests({ ...EMPTY_COMMENT, text: review.note, mentions: review.mentions, guests: review.guests })
    await navigate({ to })

    return true
  }

  /** Sends a review now that the account is connected. */
  async function goOn(submission: ReviewSubmission) {
    const { data: account } = await loadAccount()
    const name = account?.connections[0]?.account
    await send(submission, name && `GitHub is connected as ${name}.`)
  }

  const handleReturn = useEffectEvent((from: ConnectionResult) => {
    void setResult(null)
    const submission = owner && takeReview(owner)

    if (from !== "connected") {
      return
    }

    if (submission) {
      void goOn(submission)
    } else {
      notify({ title: "GitHub is connected" })
    }
  })

  const isKnown = me !== null

  // Opening a picture copies the address, and can bring the answer back into it. So only the first one counts.
  useEffect(() => {
    if (returnedWith && isKnown) {
      handleReturn(returnedWith)
    }
  }, [returnedWith, isKnown])

  return {
    isSending: isLoading,
    problem,
    obstacle,
    send: () => send(review.toSubmission()),
    sendAgain: () => goOn(review.toSubmission()),
    /** Before someone leaves to connect their account. */
    keep: () => {
      if (owner) {
        keepReview(owner, review.toSubmission())
      }
    },
    forget: () => {
      setReturnedWith(null)
      reset()
    }
  }
}

export type SendReview = ReturnType<typeof useSendReview>

interface Attempt {
  returnedWith: ConnectionResult | null
  isGoingOn: boolean
  problem: RequestProblem | null
}

function findObstacle({ returnedWith, isGoingOn, problem }: Attempt): ReviewObstacle | null {
  if (isGoingOn) {
    return { kind: "sending" }
  }

  if (problem?.reason) {
    return { kind: problem.reason, message: problem.message }
  }

  switch (returnedWith) {
    case "connected":
      return problem && { kind: "notSent", message: describeSubmitProblem(problem) }
    case "declined":
    case "interrupted":
      return { kind: "declined" }
    case "unavailable":
      return { kind: "unavailable" }
    case null:
      return null
  }
}
