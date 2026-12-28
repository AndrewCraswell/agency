import { Button, Subtitle1 } from "@fluentui/react-components"
import { PeopleTeam48Regular } from "@fluentui/react-icons"
import { useDocumentTitle, useMediaQuery } from "@mantine/hooks"
import { useParams } from "@tanstack/react-router"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetOrganizationTeamQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { PHONE_QUERY } from "../../../shared/media.ts"
import { OneTeamSkeleton } from "./components/OneTeamSkeleton.tsx"
import { TeamHeader } from "./components/TeamHeader.tsx"
import { TeamMenu } from "./components/TeamMenu.tsx"
import { TeamPeople } from "./components/TeamPeople.tsx"
import { TeamProjects } from "./components/TeamProjects.tsx"
import { useOneTeamPageStyles } from "./OneTeamPage.styles.ts"

/** Who is in a team, and what they can open. */
export function OneTeamPage() {
  const classes = useOneTeamPageStyles()
  const { teamId = "" } = useParams({ strict: false })
  const teamsLink = usePageLink({ to: "/team", search: { tab: "teams" } })
  // There, the list of people can be so long that nobody would find the projects below it.
  const isPhone = useMediaQuery(PHONE_QUERY, false, { getInitialValueInEffect: false })
  const { currentData: team, error, isFetching, refetch } = useGetOrganizationTeamQuery(teamId)
  useDocumentTitle(team ? `${team.name} - Refracto` : "Refracto")

  if (error && !team) {
    const { isMissing, isNotImplemented, message } = describeError(error)

    return isMissing || isNotImplemented ? (
      <Placeholder
        isPageTitle
        icon={<PeopleTeam48Regular />}
        title={isMissing ? "This team doesn’t exist" : message}
        actions={
          <Button as="a" appearance="primary" {...teamsLink}>
            Back to teams
          </Button>
        }
      />
    ) : (
      <>
        <TeamHeader
          title={
            <Subtitle1 as="h1" className={classes.name}>
              Team
            </Subtitle1>
          }
        />
        <LoadError
          subject="This team"
          comfort="Nobody has lost access."
          error={error}
          isRetrying={isFetching}
          onRetry={refetch}
        />
      </>
    )
  }

  if (!team) {
    return <OneTeamSkeleton />
  }

  const people = <TeamPeople team={team} />
  const projects = <TeamProjects team={team} />

  return (
    <>
      <TeamHeader
        title={
          <Subtitle1 as="h1" className={classes.name}>
            {team.name}
          </Subtitle1>
        }
        actions={team.canChange && <TeamMenu team={team} />}
      />
      <div className={classes.content}>
        {isPhone ? projects : people}
        {isPhone ? people : projects}
      </div>
    </>
  )
}
