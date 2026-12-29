import type { Notice } from "@better-apps/refracto/review/model"
import type { CreateWorkflowDto } from "@novu/api/models/components/createworkflowdto.js"

export const KINDS = ["mention", "reply", "resolved", "review"] as const satisfies readonly Notice["kind"][]

const TEXTS: Record<Notice["kind"], { name: string; event: string }> = {
  mention: { name: "Mentions", event: "mentioned you" },
  reply: { name: "Replies", event: "replied to you" },
  resolved: { name: "Resolved comments", event: "resolved your comment" },
  review: { name: "Requests to review", event: "asked you to review" }
}

/** Next to every notification, because other apps can send to the same people. */
export const OURS = { app: "refracto" } as const

const DATA = ["kind", "by", "byName", "project", "run", "runTitle", "about", "comment"] as const

export const workflowOf = (kind: Notice["kind"]) => `refracto-${kind}`

/** One for each kind, so that people can choose what reaches them. Each has one step, which keeps the notification. */
export const novuWorkflows: readonly CreateWorkflowDto[] = KINDS.map((kind) => ({
  workflowId: workflowOf(kind),
  name: `Refracto: ${TEXTS[kind].name}`,
  active: true,
  steps: [
    {
      type: "in_app",
      name: "In the app",
      controlValues: {
        subject: `{{payload.byName}} ${TEXTS[kind].event}`,
        body: "{{payload.runTitle}}",
        // Only our own page shows it, and never as HTML. Otherwise, an "&" in a title arrives as "&amp;".
        disableOutputSanitization: true,
        data: { ...OURS, ...Object.fromEntries(DATA.map((name) => [name, `{{payload.${name}}}`])) }
      }
    }
  ]
}))
