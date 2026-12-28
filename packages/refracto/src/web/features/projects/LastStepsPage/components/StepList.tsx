import { Button, Title3 } from "@fluentui/react-components"
import {
  Merge24Regular,
  CheckmarkCircle24Filled,
  People24Regular,
  ShieldCheckmark24Regular
} from "@fluentui/react-icons"
import { partition } from "es-toolkit"
import type { ReactElement, ReactNode } from "react"
import type { LastSteps, ProjectAudience } from "../../../../../review/model.ts"
import { WORKFLOW_PATH } from "../../../../../review/workflowPath.ts"
import { capitalize, inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { InviteDialog } from "../../../team/TeamPage/components/InviteDialog.tsx"
import { branchRulesUrl, pullRequestUrl, type CheckState } from "../LastStepsPage.utils.ts"
import { AskAdministrator } from "./AskAdministrator.tsx"
import { Step } from "./Step.tsx"
import { useStepListStyles } from "./StepList.styles.ts"

export interface StepListProps {
  steps: LastSteps
  check: CheckState
}

interface DescribedStep {
  id: string
  isDone: boolean
  icon: ReactElement
  title: string
  text: ReactNode
  /** Left out for what is done. */
  action?: ReactElement
}

/** What is done comes first, and only the next step has a button that stands out. The page changes once the check is required. */
export function StepList({ steps, check }: StepListProps) {
  const classes = useStepListStyles()
  const runsLink = usePageLink({ to: "/runs" })
  const readAge = useAge()
  const ageOf = (time: string) => inSentence(readAge(time))
  const { audience, mainBranch } = steps

  const all: DescribedStep[] = [
    {
      id: "approval",
      isDone: true,
      icon: <CheckmarkCircle24Filled />,
      title: "First pictures approved",
      text: describeApproval(steps.approval, ageOf)
    },
    check.isMerged
      ? {
          id: "merge",
          isDone: true,
          icon: <Merge24Regular />,
          title: "Pull request merged",
          text: describeMerge(steps, ageOf)
        }
      : {
          id: "merge",
          isDone: false,
          icon: <Merge24Regular />,
          title: "Merge the pull request",
          text: describePullRequest(steps),
          action: (
            <Button as="a" appearance="primary" href={pullRequestUrl(steps)} target="_blank" rel="noreferrer">
              Open pull request
            </Button>
          )
        },
    {
      id: "check",
      isDone: false,
      icon: <ShieldCheckmark24Regular />,
      title: `Require the check on ${mainBranch}`,
      text: check.isMerged ? check.name : `${check.name}, as soon as the pull request is merged`,
      action: <RequireCheck steps={steps} check={check} />
    },
    describeTeam(audience)
  ]

  const [done, open] = partition(all, ({ isDone }) => isDone)

  return (
    <section className={classes.section}>
      <Title3 as="h2" className={classes.title}>
        Almost done
      </Title3>
      <ul className={classes.list}>
        {[...done, ...open].map(({ id, ...step }) => (
          <Step key={id} {...step} />
        ))}
      </ul>
      <div>
        <Button as="a" {...runsLink}>
          Go to runs
        </Button>
      </div>
    </section>
  )
}

function RequireCheck({ steps, check }: StepListProps) {
  // GitHub only offers checks that ran before, so merging comes first.
  const appearance = check.isMerged ? "primary" : "secondary"

  return steps.canRequireChecks ? (
    <Button as="a" appearance={appearance} href={branchRulesUrl(steps)} target="_blank" rel="noreferrer">
      Open branch rules
    </Button>
  ) : (
    <AskAdministrator steps={steps} check={check.name} appearance={appearance} />
  )
}

type AgeOf = ReturnType<typeof useAge>

/** Says less when Refracto doesn't know who it was. */
function describeApproval(approval: LastSteps["approval"], ageOf: AgeOf): string {
  if (!approval?.at) {
    return ""
  }

  const { by, isMe, at } = approval
  const person = isMe ? "you" : by

  return person ? `By ${person}, ${ageOf(at)}` : capitalize(ageOf(at))
}

const describePullRequest = ({ pullRequest, branch }: LastSteps) =>
  pullRequest ? `${pullRequest.title} #${pullRequest.number}` : branch

function describeMerge({ merge, pullRequest, mainBranch }: LastSteps, ageOf: AgeOf): string {
  if (merge) {
    return `By ${merge.by}, ${ageOf(merge.at)}`
  }

  return pullRequest ? `${pullRequest.title} #${pullRequest.number}` : `${WORKFLOW_PATH} is on ${mainBranch}`
}

function describeTeam({ organization, isOpenToEveryone, domain }: ProjectAudience): DescribedStep {
  const step = { id: "team", icon: <People24Regular /> }

  if (domain && isOpenToEveryone) {
    return { ...step, isDone: true, title: "Your team is in", text: `Anyone with a ${domain} address can join` }
  }

  return {
    ...step,
    isDone: false,
    title: "Invite your team",
    text: isOpenToEveryone ? `Everyone in ${organization} can see this project` : "Only its teams can see this project",
    action: <InviteDialog hasIcon={false} />
  }
}
