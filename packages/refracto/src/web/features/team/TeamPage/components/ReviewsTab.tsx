import { PeopleAdd32Regular } from "@fluentui/react-icons"
import { describeError } from "../../../../shared/api/describeError.ts"
import { useGetRunsQuery, useGetTeamQuery } from "../../../../shared/api/reviewApi.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { CardsSkeleton } from "../../../../shared/components/skeletons/CardsSkeleton.tsx"
import { useTeamPageStyles } from "../TeamPage.styles.ts"
import { AssignableRun } from "./AssignableRun.tsx"
import { InviteDialog } from "./InviteDialog.tsx"
import { MemberCard } from "./MemberCard.tsx"

export interface ReviewsTabProps {
  canInvite: boolean
}

/** Who reviews what, and what is still waiting for someone. */
export function ReviewsTab({ canInvite }: ReviewsTabProps) {
  const classes = useTeamPageStyles()
  const { data: team, error, isFetching, refetch } = useGetTeamQuery()
  const { data: runs = [] } = useGetRunsQuery()
  const waiting = runs.filter(({ outcome }) => outcome === "review")

  if (error && !team) {
    const { isNotImplemented, message } = describeError(error)

    return isNotImplemented ? (
      <Placeholder icon={<PeopleAdd32Regular />} title={message}>
        It needs people to sign in first.
      </Placeholder>
    ) : (
      <LoadError subject="Your team" error={error} isRetrying={isFetching} onRetry={refetch} />
    )
  }

  if (!team) {
    return (
      <div className={classes.content}>
        <CardsSkeleton label="Loading team" />
      </div>
    )
  }

  if (team.length <= 1) {
    return (
      <Placeholder
        icon={<PeopleAdd32Regular />}
        title="It’s just you so far"
        actions={canInvite && <InviteDialog isPrimary />}
      >
        {canInvite ? "Invite the people who own components." : "An admin can invite the people who own components."}{" "}
        Reviews go to them on their own.
      </Placeholder>
    )
  }

  return (
    <div className={classes.content}>
      <Section title="Waiting for a review">
        {waiting.length > 0 ? (
          <div className={classes.runs}>
            {waiting.map((run) => (
              <AssignableRun key={run.id} run={run} />
            ))}
          </div>
        ) : (
          <Placeholder isSmall title="Nobody is waiting" />
        )}
      </Section>
      <Section title="Who looks after what">
        <CardGrid minWidth={340}>
          {team.map((member) => (
            <MemberCard key={member.person.id} member={member} />
          ))}
        </CardGrid>
      </Section>
    </div>
  )
}
