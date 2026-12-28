import type { ReviewAccess } from "../../../../../review/model.ts"
import { connectUrl } from "../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"

export interface AccessMessageProps {
  access: ReviewAccess
}

/** Says what someone needs before they can approve. */
export function AccessMessage({ access: { repository, refusal } }: AccessMessageProps) {
  switch (refusal?.reason) {
    case undefined:
      return null
    case "notConnected":
    case "connectionExpired":
      return (
        <InlineMessage
          intent="info"
          action={{ label: "Connect GitHub", href: connectUrl(`${location.pathname}${location.search}`) }}
        >
          {refusal?.reason === "notConnected"
            ? "Approvals are saved on GitHub, in your name."
            : "Your connection to GitHub has expired."}
        </InlineMessage>
      )
    case "viewer":
      return <InlineMessage intent="info">You’re a viewer in this project. Admins can change that.</InlineMessage>
    case "cannotPush":
      return (
        <InlineMessage
          intent="warning"
          action={repository ? { label: "Open on GitHub", href: repository.url, opensTab: true } : undefined}
        >
          To approve, you need write access to {repository?.name ?? "the repository"}.
        </InlineMessage>
      )
  }
}
