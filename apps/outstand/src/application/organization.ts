import { merge, project } from "../domain/access.ts"
import { nextReminder, reminderRecipients, reviewChangeError } from "../domain/approval.ts"
import { minimum, stepsError, stepIndex, activeStep } from "../domain/approvalSteps.ts"
import { canManage, canSchedule, type Identity } from "../domain/identity.ts"
import { hasValidReferences, type Organization } from "../domain/model.ts"
import { replyRuleError, replyRuleKey } from "../domain/replyRules.ts"
import { validConversationChanges } from "./conversations.ts"
import { failure, type Clock, type Snapshot, type OrganizationResources, type OrganizationStore } from "./ports.ts"
import { dueReminders, trackChanges, type ActivityTargets } from "./recordActivity.ts"
import { recurringDrafts } from "./reportRecurrence.ts"
import { commitFor } from "./resourceChanges.ts"

export type Principal = { actor: Identity; name: string; email: string }

export class OrganizationService {
  private readonly repository: OrganizationStore
  private readonly resources: OrganizationResources
  private readonly targets: ActivityTargets
  private readonly now: Clock
  private readonly principal?: Principal

  constructor(
    repository: OrganizationStore,
    resources: OrganizationResources,
    now: Clock,
    targets: ActivityTargets,
    principal?: Principal
  ) {
    this.repository = repository
    this.resources = resources
    this.now = now
    this.targets = targets
    this.principal = principal
  }

  open() {
    return this.repository.open(this.principal?.name ?? "", !this.principal)
  }

  project(document: Organization) {
    const user = this.principal

    return user ? project(document, user.actor, user.name, user.email) : document
  }

  async read(document: Organization) {
    const view = this.project(document)
    const actor = this.principal?.actor

    if (!actor || actor.access === "Reviewer") {
      return view
    }

    const accounts = await this.resources.accounts(actor.workspaceId)
    const visible = new Set(view.workspaces.map((workspace) => workspace.id))

    return {
      ...view,
      accounts: accounts.filter((item) => visible.has(item.workspaceId))
    }
  }

  async resourcesForApi(document: Organization) {
    const view = await this.read(document)
    const actor = this.principal?.actor

    if (actor?.access !== "Reviewer") {
      return view
    }

    const accounts = await this.resources.accounts(actor.workspaceId)

    return { ...view, accounts }
  }

  nextReminderAt(state: Snapshot) {
    if (!canManage(this.principal?.actor)) {
      return 0
    }

    let earliest = Infinity

    for (const post of state.document.posts) {
      const due = nextReminder(post, state.document)

      if (due && due < earliest) {
        earliest = due
      }
    }

    return Number.isFinite(earliest) ? earliest : 0
  }

  async checkReminders(state: Snapshot) {
    if (!canManage(this.principal?.actor)) {
      return state
    }

    const now = this.now()
    const document = structuredClone(state.document)
    const due = dueReminders(document, now)

    if (!due.length) {
      return state
    }

    for (const post of due) {
      post.remindedAt = now.toISOString()
    }

    trackChanges(state.document, document, "Outstand", now, this.targets)

    const batch = commitFor(state, document)
    batch.reminders = []

    for (const post of due) {
      if (!post.reviewRound) {
        continue
      }

      const step = activeStep(post)
      const members = step?.role ? await this.resources.roleEmails(post.workspaceId, step.role) : []

      for (const recipient of reminderRecipients(post, document, members)) {
        batch.reminders.push({
          post: post.id,
          round: post.reviewRound,
          step: stepIndex(post),
          recipient,
          subject: "Review " + post.title
        })
      }
    }

    const committed = await this.repository.commit(batch)

    if (committed === null) {
      return this.open()
    }

    return { revision: committed, document }
  }

  async prepareReports(state: Snapshot, revision: number) {
    if (this.principal?.actor.role === "Member" || !canManage(this.principal?.actor)) {
      return failure("forbidden")
    }

    if (!Number.isInteger(revision) || revision < 0 || revision > state.revision) {
      return failure("conflict")
    }

    const document = recurringDrafts(state.document, this.now())

    if (document.reports.length === state.document.reports.length) {
      return { revision: state.revision, document: await this.read(state.document) }
    }

    const committed = await this.repository.commit(commitFor(state, document, revision))

    if (committed === null) {
      return failure("conflict")
    }

    return { revision: committed, document: await this.read(document) }
  }

  async apply(state: Snapshot, document: Organization, revision: number) {
    if (!Number.isInteger(revision) || revision < 0 || revision > state.revision) {
      return failure("conflict")
    }

    for (const [key, zone] of Object.entries(document.preferences)) {
      if (key.endsWith("Scheduling time zone") && zone) {
        try {
          Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions()
        } catch {
          return failure("invalid", "Choose a valid time zone.")
        }
      }
    }

    if (!hasValidReferences(document)) {
      return failure("invalid", "Check workspace references")
    }

    const user = this.principal

    if (user && document.accounts.length) {
      return failure("invalid", "Use the account connection service")
    }

    const next = user ? merge(state.document, document, user.actor, user.name) : document

    if (
      !next ||
      (user &&
        (!validConversationChanges(state.document.conversations, next.conversations) ||
          !(await this.resources.canUseMedia(next))))
    ) {
      return failure("forbidden")
    }

    const now = this.now()
    const prior = new Map(state.document.posts.map((post) => [post.id, post]))

    const needsAccounts =
      user &&
      next.posts.some(
        (post) =>
          post.reviewRound !== prior.get(post.id)?.reviewRound &&
          (next.preferences[post.workspaceId + "Applies to"] === "Selected accounts" ||
            !!next.preferences[post.workspaceId + "approvalSteps"])
      )

    const accounts = needsAccounts ? await this.resources.accounts(user.actor.workspaceId) : next.accounts
    const policy = { ...next, accounts }

    for (const workspace of next.workspaces) {
      const issue = stepsError(next.preferences[workspace.id + "approvalSteps"])

      if (issue) {
        return failure("invalid", issue)
      }
    }

    const roles = new Map<string, string[]>()

    for (const post of next.posts) {
      const old = prior.get(post.id)

      if (user && post.reviewRound !== old?.reviewRound) {
        for (const step of post.steps ?? []) {
          if (step.role) {
            const key = post.workspaceId + ":" + step.role
            const members = roles.get(key) ?? (await this.resources.roleEmails(post.workspaceId, step.role))
            roles.set(key, members)

            if (members.length < minimum(step)) {
              return failure(
                "invalid",
                "There aren’t enough " +
                  step.role.toLowerCase() +
                  " to approve “" +
                  step.name +
                  "”. Check the step or invite another reviewer."
              )
            }
          }
        }
      }

      const ruleChanged = replyRuleKey(post.variants) !== replyRuleKey(old?.variants ?? {})

      if (ruleChanged) {
        if (!canSchedule(user?.actor)) {
          return failure("forbidden")
        }

        const ruleError = replyRuleError(post.variants)

        if (ruleError) {
          return failure("invalid", ruleError)
        }
      }

      const error = reviewChangeError(policy, prior.get(post.id), post, now.getTime(), user?.actor, user?.email)

      if (error) {
        return failure("invalid", error)
      }
    }

    trackChanges(
      state.document,
      next,
      user?.name || state.document.displayName || "Organization",
      now,
      this.targets,
      accounts
    )

    const committed = await this.repository.commit(commitFor(state, next, revision))

    if (committed === null) {
      return failure("conflict")
    }

    const { audit, alerts } = this.project(next)

    return { revision: committed, audit, alerts }
  }
}
