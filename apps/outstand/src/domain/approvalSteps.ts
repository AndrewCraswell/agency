import { z } from "zod"
import { canManage, canSchedule, type Identity } from "./identity.ts"
import { postLabels } from "./labels.ts"
import { type Organization, type Post, stepDefinition as definition } from "./model.ts"
import { destinationContent } from "./posts.ts"

const entries = z.array(definition).max(6)

export type Step = z.infer<typeof definition>

type Progress = NonNullable<Post["steps"]>

export function newStep(number: number): Step {
  return {
    name: number === 1 ? "Internal review" : "Review " + number,
    editors: "",
    scope: "All content",
    rule: "Anyone"
  }
}

export function readSteps(input?: string) {
  if (!input) {
    return []
  }

  try {
    return entries.parse(JSON.parse(input))
  } catch {
    return []
  }
}

export function editors(step: Step) {
  return [
    ...new Set(
      step.editors
        .toLowerCase()
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean)
    )
  ]
}

export function minimum(step: Step) {
  if (step.rule === "Everyone") {
    return Math.max(1, editors(step).length)
  }

  if (step.rule === "At least") {
    return step.count ?? 1
  }

  return step.rule === "Two editors" ? 2 : 1
}

export function stepsError(input?: string) {
  if (!input) {
    return ""
  }

  const list = readSteps(input)

  if (!list.length) {
    return "Choose up to six internal review steps."
  }

  for (const [i, step] of list.entries()) {
    const names = editors(step)

    if (!step.name.trim() || step.name.length > 60) {
      return "Name step " + (i + 1) + "."
    }

    if (
      step.editors.length > 3000 ||
      names.length > 50 ||
      names.some((e) => !z.email().max(254).safeParse(e).success)
    ) {
      return "Check the email addresses in step " + (i + 1) + "."
    }

    if (step.hours !== undefined && (!Number.isInteger(step.hours) || step.hours < 1 || step.hours > 720)) {
      return "Choose a deadline from 1 to 720 hours for step " + (i + 1) + "."
    }

    if (
      step.condition &&
      (!step.matches?.length ||
        step.matches.length > 60 ||
        step.matches.some((item) => !item.trim() || item.length > 150))
    ) {
      return "Choose at least one match for step " + (i + 1) + "."
    }

    if (
      step.rule === "At least" &&
      (!step.count || !Number.isInteger(step.count) || step.count < 1 || step.count > 50)
    ) {
      return "Enter the number of approvals for step " + (i + 1) + "."
    }

    if (step.role && (step.rule === "Everyone" || names.length)) {
      return "Choose a role or named editors for step " + (i + 1) + "."
    }

    if (!step.role && step.rule !== "Anyone" && names.length < minimum(step)) {
      return "List the required editors in step " + (i + 1) + "."
    }
  }

  return ""
}

export function stepIndex(p: Post) {
  return p.steps?.findIndex((step) => step.votes.length < minimum(step)) ?? -1
}

export function activeStep(p: Post) {
  return p.steps?.[stepIndex(p)]
}

export function voter(email: string) {
  return email.trim().toLowerCase() || "sample@example.test"
}

export function canVote(p: Post, email: string, actor?: Identity) {
  if (!canSchedule(actor)) {
    return false
  }

  const step = activeStep(p)

  if (!step) {
    return !p.steps?.length
  }

  if (step.role === "Admins" && !canManage(actor)) {
    return false
  }

  if (step.role === "Editors" && actor?.access !== "Editor") {
    return false
  }

  const members = editors(step)
  const id = voter(email)

  return !step.votes.includes(id) && (!members.length || members.includes(id))
}

export function castVote(p: Post, email: string, actor?: Identity) {
  const step = activeStep(p)

  if (!step || !canVote(p, email, actor)) {
    return
  }

  return p.steps?.map((s) => (s === step ? { ...s, votes: [...s.votes, voter(email)] } : s))
}

function content(p: Post, scope: Step["scope"]) {
  return JSON.stringify([
    p.workspaceId,
    p.accountIds,
    p.variants.accountId,
    p.channels.map((c) => {
      const { media, video, ...copy } = destinationContent(p, c)

      if (scope === "Copy") {
        return copy
      }

      if (scope === "Media") {
        return { c, media, video }
      }

      return { copy, media, video }
    })
  ])
}

export function applicableSteps(w: Organization, p: Post) {
  const steps = readSteps(w.preferences[p.workspaceId + "approvalSteps"])
  const ids = p.variants.accountId ? [p.variants.accountId] : p.accountIds

  return steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => {
      const selected = step.matches ?? []

      switch (step.condition) {
        case "Labels":
          return postLabels(p).some((label) =>
            selected.some((value) => value.trim().toLowerCase() === label.toLowerCase())
          )
        case "Accounts":
          return w.accounts.some(
            (a) =>
              a.workspaceId === p.workspaceId &&
              selected.includes(a.id) &&
              p.channels.includes(a.platform) &&
              (!ids?.length || ids.includes(a.id))
          )
        case "Channels":
          return p.channels.some((channel) => selected.includes(channel))
        case undefined:
          return true
      }
    })
}

export function stepDeadline(p: Post) {
  const hours = activeStep(p)?.hours

  return hours && p.requestedAt ? Date.parse(p.requestedAt) + hours * 3600000 : undefined
}

export function reviewSteps(w: Organization, p: Post, old?: Post, contributor = false): Progress | undefined {
  const key = p.workspaceId

  if (p.skipInternalReview || (w.preferences[key + "Approval workflow"] ?? "In order") !== "In order") {
    return
  }

  if (!w.preferences[key + "approvalSteps"]) {
    return
  }

  const list = applicableSteps(w, p)
    .filter(({ index }) => !p.skippedSteps?.includes(index))
    .map(({ step }) => step)

  if (!list.length && contributor) {
    return
  }

  const resume = w.preferences[key + "When someone requests changes"] === "Restart at affected step"
  let restart = !resume || old?.status !== "Changes requested"

  return list.map((step, index) => {
    const prior = old?.steps?.[index]

    if (
      (contributor && index === list.length - 1) ||
      !prior ||
      !old ||
      prior.votes.length < minimum(prior) ||
      JSON.stringify({ ...prior, votes: [] }) !== JSON.stringify({ ...step, votes: [] }) ||
      content(old, step.scope) !== content(p, step.scope)
    ) {
      restart = true
    }

    return { ...step, votes: !restart && prior ? prior.votes : [] }
  })
}

export function stepError(w: Organization, old: Post | undefined, p: Post, actor?: Identity, email = "") {
  const failed = "Check the current approval step and reviewers."
  const ready = ["Approved", "Scheduled", "Published"].includes(p.status)
  const review = p.status === "In review"
  const starting = old?.reviewRound !== p.reviewRound
  const config = w.preferences[p.workspaceId + "approvalSteps"]

  if (!p.steps && !old?.steps && !config && !p.skippedSteps) {
    return ""
  }

  if (old && JSON.stringify(old) === JSON.stringify(p)) {
    return ""
  }

  if (!starting && JSON.stringify(old?.skippedSteps) !== JSON.stringify(p.skippedSteps)) {
    return failed
  }

  if (!old?.steps && old?.reviewRound && !starting && !p.steps) {
    return ""
  }

  if (starting && p.skippedSteps?.length) {
    const positions = applicableSteps(w, p).map((s) => s.index)

    if (
      !canManage(actor) ||
      p.skipInternalReview ||
      !p.reviewException?.trim() ||
      p.skippedSteps.some((i) => !positions.includes(i)) ||
      new Set(p.skippedSteps).size !== p.skippedSteps.length
    ) {
      return failed
    }
  }

  if (!starting && old?.steps) {
    if ((review || ready) && content(old, "All content") !== content(p, "All content")) {
      return "Start a new review after changing content."
    }

    if (JSON.stringify(old.steps) !== JSON.stringify(p.steps)) {
      const vote = castVote(old, email, actor)

      if (
        old.status !== "In review" ||
        !canSchedule(actor) ||
        !vote ||
        JSON.stringify(vote) !== JSON.stringify(p.steps) ||
        (!ready && !review)
      ) {
        return failed
      }
    } else if (ready && (old.status === "Draft" || old.status === "Changes requested")) {
      return failed
    }
  } else if (starting && p.reviewRound) {
    if (JSON.stringify(reviewSteps(w, p, old, actor?.access === "Contributor")) !== JSON.stringify(p.steps)) {
      return failed
    }
  } else if (p.steps || ((ready || review) && !p.reviewRound && reviewSteps(w, p))) {
    return failed
  }

  if (p.steps && ((ready && activeStep(p)) || (review && !activeStep(p)))) {
    return failed
  }

  return ""
}
