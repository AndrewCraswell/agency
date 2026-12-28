import { Button, Dropdown, Option, SearchBox } from "@fluentui/react-components"
import { People48Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { OrganizationPerson } from "../../../../../review/model.ts"
import { isNamed } from "../../../../../review/projects.ts"
import { describeError } from "../../../../shared/api/describeError.ts"
import { useGetOrganizationPeopleQuery, useGetOrganizationTeamsQuery } from "../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { useTeamPageStyles } from "../TeamPage.styles.ts"
import { PeopleSkeleton } from "./PeopleSkeleton.tsx"
import { usePeopleTabStyles } from "./PeopleTab.styles.ts"
import { PeopleTable } from "./PeopleTable.tsx"

const ALL_TEAMS = ""

/** Each row has its own controls, so a big organization comes in parts. */
const PAGE_SIZE = 50

/** Everyone in the organization, its guests, and who is invited. */
export function PeopleTab() {
  const pageClasses = useTeamPageStyles()
  const classes = usePeopleTabStyles()
  const [text, setText] = useState("")
  const [teamId, setTeamId] = useState(ALL_TEAMS)
  const [shownCount, setShownCount] = useState(PAGE_SIZE)
  const { data, error, isFetching, refetch } = useGetOrganizationPeopleQuery()
  const { data: organization } = useGetOrganizationTeamsQuery()

  if (error && !data) {
    const { isNotImplemented, message } = describeError(error)

    return isNotImplemented ? (
      <Placeholder icon={<People48Regular />} title={message}>
        It needs people to sign in first.
      </Placeholder>
    ) : (
      <LoadError
        subject="The people"
        comfort="Nobody has lost access."
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    )
  }

  const teams = organization?.teams ?? []
  const team = teams.find(({ id }) => id === teamId)
  const found = data?.people.filter((person) => isWanted(person, text) && (!team || isIn(person, team.id)))

  return (
    <div className={pageClasses.teams}>
      <div className={classes.bar}>
        <SearchBox
          aria-label="Find a person"
          placeholder="Find a person"
          value={text}
          className={classes.search}
          onChange={(_, { value }) => setText(value)}
        />
        {teams.length > 0 && (
          <Dropdown
            aria-label="Team"
            className={classes.team}
            value={team?.name ?? "All teams"}
            selectedOptions={[team?.id ?? ALL_TEAMS]}
            onOptionSelect={(_, { optionValue }) => setTeamId(optionValue ?? ALL_TEAMS)}
          >
            <Option value={ALL_TEAMS}>All teams</Option>
            {teams.map(({ id, name }) => (
              <Option key={id} value={id}>
                {name}
              </Option>
            ))}
          </Dropdown>
        )}
      </div>
      {!data && <PeopleSkeleton />}
      {found?.length === 0 && (
        <Placeholder isSmall title={text.trim() ? `Nobody is called “${text.trim()}”` : "Nobody is in this team yet"} />
      )}
      {data && found && found.length > 0 && (
        <PeopleTable
          organization={data.organization}
          people={found.slice(0, shownCount)}
          adminCount={data.people.filter(({ role, expiresAt }) => role === "admin" && expiresAt === null).length}
          canChange={data.canChange}
        />
      )}
      {found && found.length > shownCount && (
        <Button className={classes.more} onClick={() => setShownCount((count) => count + PAGE_SIZE)}>
          Show more people
        </Button>
      )}
    </div>
  )
}

const isWanted = ({ name, email }: OrganizationPerson, text: string) =>
  [name, email].some((words) => words !== null && isNamed(words, text))

const isIn = ({ teams }: OrganizationPerson, teamId: string) => teams.some(({ id }) => id === teamId)
