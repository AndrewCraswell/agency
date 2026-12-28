import { PeopleTeam20Regular } from "@fluentui/react-icons"
import { plural } from "../../../../../plural.ts"
import type { FoundProject } from "../../../../../review/model.ts"
import { ProjectBadge } from "../../../../shared/components/ProjectBadge/ProjectBadge.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { KIND_LOOKS } from "../../kindLooks.tsx"
import { ProjectPicture } from "./ProjectPicture.tsx"
import { ResultFact } from "./ResultFact.tsx"
import { ResultLayout } from "./ResultLayout.tsx"

export interface ProjectResultProps {
  found: FoundProject
  text: string
  isOneKind: boolean
}

export function ProjectResult({ found, text, isOneKind }: ProjectResultProps) {
  const ageOf = useAge()
  const { project, teams, organization } = found
  const { name, storyCount, newestRun } = project

  return (
    <ResultLayout
      picture={<ProjectPicture project={project} team={teams[0]} />}
      name={name}
      text={text}
      facts={
        <>
          {!isOneKind && <ResultFact icon={KIND_LOOKS.projects.icon}>Project</ResultFact>}
          {organization && <ResultFact isLong>{organization}</ResultFact>}
          {isOneKind && teams.length > 0 && (
            <ResultFact isLong isExtra icon={<PeopleTeam20Regular />}>
              {teams.map((team) => team.name).join(", ")}
            </ResultFact>
          )}
          <ResultFact>{storyCount === null ? "No stories yet" : plural(storyCount, "story", "stories")}</ResultFact>
          {isOneKind && <ResultFact>{newestRun ? ageOf(newestRun.startedAt) : "No run yet"}</ResultFact>}
        </>
      }
      end={<ProjectBadge project={project} />}
    />
  )
}
