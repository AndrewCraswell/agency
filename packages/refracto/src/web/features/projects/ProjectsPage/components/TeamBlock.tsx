import { Body1, Button, mergeClasses, Subtitle1 } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { useId } from "react"
import { plural } from "../../../../../plural.ts"
import type { TeamProjects } from "../../../../../review/model.ts"
import { isNamed } from "../../../../../review/projects.ts"
import { AvatarStack } from "../../../../shared/components/AvatarStack/AvatarStack.tsx"
import { PHONE_QUERY } from "../../../../shared/media.ts"
import { ProjectGrid } from "../../components/ProjectGrid.tsx"
import { describeTeamLook } from "../../describeTeamLook.ts"
import { useTeamBlockStyles } from "./TeamBlock.styles.ts"

export interface TeamBlockProps {
  team: TeamProjects
  /** The heading above it is the organization, or the page. */
  headingLevel: "h2" | "h3"
  /** What the page shows of the team. */
  filter: string
}

const MOST_COLUMNS = 3

/** One team with its first projects, on the team's own color. */
export function TeamBlock({ team, headingLevel, filter }: TeamBlockProps) {
  const classes = useTeamBlockStyles()
  const navigate = useNavigate()
  const headingId = useId()
  // There, the way to the rest comes after the first projects.
  const isPhone = useMediaQuery(PHONE_QUERY, false, { getInitialValueInEffect: false })
  const { id, people, repositoryCount, projectCount, projects } = team
  const { label, tint } = describeTeamLook(team)

  function handleShowAll() {
    // The team's page only looks for projects, so it shows all of them when the team itself has this name.
    const search = filter && !isNamed(team.name, filter) ? { filter } : {}

    void navigate({ to: "/projects/teams/$teamId", params: { teamId: id }, search })
  }

  const showAll = projectCount > projects.length && (
    <Button onClick={handleShowAll}>Show all {plural(projectCount, "project")}</Button>
  )

  return (
    <section aria-labelledby={headingId} className={classes.container}>
      <div className={classes.block}>
        <div className={mergeClasses(classes.team, !tint && classes.rest)} style={{ background: tint }}>
          <div className={classes.about}>
            <div className={classes.words}>
              <Subtitle1 as={headingLevel} id={headingId} className={classes.name}>
                {label}
              </Subtitle1>
              <Body1 className={classes.count}>{plural(repositoryCount, "repository", "repositories")}</Body1>
            </div>
            {people.length > 0 && <AvatarStack people={people} size={32} />}
          </div>
          {!isPhone && showAll}
        </div>
        <div className={classes.projects}>
          <ProjectGrid projects={projects} tint={tint} mostColumns={MOST_COLUMNS} />
          {isPhone && showAll}
        </div>
      </div>
    </section>
  )
}
