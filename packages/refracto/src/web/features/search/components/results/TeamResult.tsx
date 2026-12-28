import { PeopleTeam24Regular } from "@fluentui/react-icons"
import { plural } from "../../../../../plural.ts"
import type { FoundTeam } from "../../../../../review/model.ts"
import { AvatarStack } from "../../../../shared/components/AvatarStack/AvatarStack.tsx"
import { teamTint } from "../../../../shared/surfaces.ts"
import { KIND_LOOKS } from "../../kindLooks.tsx"
import { ResultFact } from "./ResultFact.tsx"
import { ResultLayout } from "./ResultLayout.tsx"
import { useTeamResultStyles } from "./TeamResult.styles.ts"

export interface TeamResultProps {
  team: FoundTeam
  text: string
  isOneKind: boolean
}

export function TeamResult({ team, text, isOneKind }: TeamResultProps) {
  const classes = useTeamResultStyles()
  const { name, position, people, organization, repositoryCount, projectCount } = team

  return (
    <ResultLayout
      picture={
        <span aria-hidden className={classes.icon} style={{ background: teamTint(position) }}>
          <PeopleTeam24Regular />
        </span>
      }
      name={name ?? ""}
      text={text}
      facts={
        <>
          {!isOneKind && <ResultFact icon={KIND_LOOKS.teams.icon}>Team</ResultFact>}
          {organization && <ResultFact isLong>{organization}</ResultFact>}
          <ResultFact>{plural(repositoryCount, "repository", "repositories")}</ResultFact>
          {isOneKind && <ResultFact>{plural(projectCount, "project")}</ResultFact>}
        </>
      }
      end={isOneKind && people.length > 0 && <AvatarStack people={people} size={28} />}
    />
  )
}
