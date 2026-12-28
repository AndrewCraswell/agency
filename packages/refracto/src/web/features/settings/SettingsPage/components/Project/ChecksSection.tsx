import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { describeGithubProblem } from "../../../../../shared/api/describeGithubProblem.ts"
import { useGetChecksQuery } from "../../../../../shared/api/reviewApi.ts"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { useChecksSectionStyles } from "./ChecksSection.styles.ts"
import { connectGithub } from "./connectGithub.ts"
import { LoadedChecks } from "./LoadedChecks.tsx"

/** What the project's runs let pass. It is a file in the repository, so only GitHub knows it. */
export function ChecksSection() {
  const classes = useChecksSectionStyles()
  const { data: checks, error, refetch } = useGetChecksQuery()

  if (checks) {
    return <LoadedChecks checks={checks} />
  }

  if (!error) {
    return (
      <Section title="Checks">
        <Skeleton aria-label="Loading checks">
          <SkeletonItem className={classes.rows} />
        </Skeleton>
      </Section>
    )
  }

  const { intent, message, help } = describeGithubProblem(error)
  const retry = { label: "Try again", onClick: () => void refetch() }

  return (
    <Section title="Checks">
      <InlineMessage intent={intent} action={help === "connect" ? connectGithub() : (help && retry) || undefined}>
        {message}
      </InlineMessage>
    </Section>
  )
}
