import { Button, SearchBox } from "@fluentui/react-components"
import { Add20Regular, PeopleTeam48Regular } from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import { useState } from "react"
import { isNamed } from "../../../../../review/projects.ts"
import { describeError } from "../../../../shared/api/describeError.ts"
import { useGetOrganizationTeamsQuery } from "../../../../shared/api/reviewApi.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { CardsSkeleton } from "../../../../shared/components/skeletons/CardsSkeleton.tsx"
import { useTeamPageStyles } from "../TeamPage.styles.ts"
import { NewTeamDialog } from "./NewTeamDialog.tsx"
import { TeamCard } from "./TeamCard.tsx"

const CARD_WIDTH = 320
const MOST_COLUMNS = 3

/** Every team of the organization. Teams decide who can open which projects. */
export function TeamsTab() {
  const classes = useTeamPageStyles()
  const [text, setText] = useState("")
  const [isMaking, making] = useDisclosure()
  const { data, error, isFetching, refetch } = useGetOrganizationTeamsQuery()

  if (error && !data) {
    const { isNotImplemented, message } = describeError(error)

    return isNotImplemented ? (
      <Placeholder icon={<PeopleTeam48Regular />} title={message}>
        It needs people to sign in first.
      </Placeholder>
    ) : (
      <LoadError
        subject="Your teams"
        comfort="Nobody has lost access."
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    )
  }

  if (!data) {
    return (
      <div className={classes.content}>
        <CardsSkeleton label="Loading teams" minWidth={CARD_WIDTH} mostColumns={MOST_COLUMNS} count={6} />
      </div>
    )
  }

  const { organization, teams, canChange } = data
  const shown = teams.filter(({ name }) => isNamed(name, text))

  const newTeam = canChange && (
    <Button appearance="primary" icon={<Add20Regular />} className={classes.newTeam} onClick={making.open}>
      New team
    </Button>
  )

  return (
    <>
      {teams.length === 0 ? (
        <Placeholder icon={<PeopleTeam48Regular />} title="Give each team its own projects" actions={newTeam}>
          Until then, everyone at {organization} can open every project.
        </Placeholder>
      ) : (
        <div className={classes.teams}>
          <div className={classes.bar}>
            <SearchBox
              aria-label="Find a team"
              placeholder="Find a team"
              value={text}
              className={classes.search}
              onChange={(_, { value }) => setText(value)}
            />
            {newTeam}
          </div>
          {shown.length > 0 ? (
            <CardGrid minWidth={CARD_WIDTH} mostColumns={MOST_COLUMNS}>
              {shown.map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
            </CardGrid>
          ) : (
            <Placeholder isSmall title={`No team is called “${text.trim()}”`} />
          )}
        </div>
      )}
      {isMaking && <NewTeamDialog teams={teams} onClose={making.close} />}
    </>
  )
}
