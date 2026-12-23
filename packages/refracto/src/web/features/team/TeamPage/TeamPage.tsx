import { Button } from "@fluentui/react-components"
import { PeopleAdd32Regular, PeopleCheckmark20Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../plural.ts"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetRunsQuery, useGetTeamQuery } from "../../../shared/api/reviewApi.ts"
import { CardGrid } from "../../../shared/components/CardGrid/CardGrid.tsx"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../shared/components/Section/Section.tsx"
import { CardsSkeleton } from "../../../shared/components/skeletons/CardsSkeleton.tsx"
import { AssignableRun } from "./components/AssignableRun.tsx"
import { InviteDialog } from "./components/InviteDialog.tsx"
import { MemberCard } from "./components/MemberCard.tsx"
import { useTeamPageStyles } from "./TeamPage.styles.ts"

/** Who reviews what, and what is still waiting for someone. */
export function TeamPage() {
  const classes = useTeamPageStyles()
  const navigate = useNavigate()
  const { data: team, error, isFetching, refetch } = useGetTeamQuery()
  const { data: runs = [] } = useGetRunsQuery()
  const waiting = runs.filter(({ outcome }) => outcome === "review")
  useDocumentTitle("Team - Refracto")

  if (error && !team) {
    const { isNotImplemented, message } = describeError(error)

    return (
      <Page title="Team">
        {isNotImplemented ? (
          <Placeholder icon={<PeopleAdd32Regular />} title={message}>
            It needs people to sign in first.
          </Placeholder>
        ) : (
          <LoadError subject="Your team" error={error} isRetrying={isFetching} onRetry={refetch} />
        )}
      </Page>
    )
  }

  if (team && team.length <= 1) {
    return (
      <Page title="Team">
        <Placeholder icon={<PeopleAdd32Regular />} title="It’s just you so far" actions={<InviteDialog isPrimary />}>
          Invite the people who own components. Reviews go to them on their own.
        </Placeholder>
      </Page>
    )
  }

  return (
    <Page
      title="Team"
      scope={team && plural(team.length, "person", "people")}
      actions={
        <>
          <Button
            appearance="subtle"
            icon={<PeopleCheckmark20Regular />}
            onClick={() => navigate({ to: "/settings", search: { tab: "reviews" } })}
          >
            Review rules
          </Button>
          <InviteDialog />
        </>
      }
    >
      <div className={classes.content}>
        {team ? (
          <>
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
          </>
        ) : (
          <CardsSkeleton label="Loading team" />
        )}
      </div>
    </Page>
  )
}
