import { Body1, Title2 } from "@fluentui/react-components"
import { BranchRequest20Regular, FolderOpen20Regular, ShieldCheckmark20Regular } from "@fluentui/react-icons"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { connectUrl } from "../../../../shared/api/signInApi.ts"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { AzureDevOpsLogo } from "./AzureDevOpsLogo.tsx"
import { CodeHostCard } from "./CodeHostCard.tsx"
import { useConnectCodeStyles } from "./ConnectCode.styles.ts"

const LOGO_SIZE = 80

const FACTS = [
  { icon: <FolderOpen20Regular />, text: "Finds your Storybooks" },
  { icon: <BranchRequest20Regular />, text: "Follows your pull requests" },
  { icon: <ShieldCheckmark20Regular />, text: "Saves what you approve" }
]

/** Why someone came back from GitHub without a connection. */
const PROBLEMS = {
  declined: "GitHub didn’t connect. Try again.",
  interrupted: "GitHub didn’t connect. Try again.",
  unavailable: "GitHub isn’t answering. Try again in a minute."
} as const

/** Refracto can't see any of this person's repositories yet. */
export function ConnectCode() {
  const classes = useConnectCodeStyles()
  const notify = useNotify()
  const [problem] = useQueryState("connection", parseAsStringLiteral(["declined", "interrupted", "unavailable"]))

  return (
    <div className={classes.root}>
      <Title2 as="h2" className={classes.title}>
        Where is your code?
      </Title2>
      {problem && <InlineMessage intent="error">{PROBLEMS[problem]}</InlineMessage>}
      <div className={classes.hosts}>
        <CodeHostCard
          isPrimary
          name="GitHub"
          color="linear-gradient(115deg, #1b1f24, #3b2e6a)"
          logo={<GitHubLogo size={LOGO_SIZE} />}
          repositories={["contoso/web-ui", "contoso/storefront", "contoso/email-kit"]}
          href={connectUrl(location.pathname)}
        />
        <CodeHostCard
          name="Azure DevOps"
          color="linear-gradient(115deg, #005ba1, #28a8ea)"
          logo={<AzureDevOpsLogo size={LOGO_SIZE} />}
          repositories={["Web UI", "Storefront", "Email kit"]}
          onConnect={() => notify({ title: remainingFeatures.azureDevOps, intent: "info" })}
        />
      </div>
      <ul className={classes.facts}>
        {FACTS.map(({ icon, text }) => (
          <li key={text} className={classes.fact}>
            <span className={classes.factIcon}>{icon}</span>
            <Body1>{text}</Body1>
          </li>
        ))}
      </ul>
    </div>
  )
}
