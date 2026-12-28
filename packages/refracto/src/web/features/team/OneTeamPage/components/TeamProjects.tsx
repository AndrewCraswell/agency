import { Button, Card } from "@fluentui/react-components"
import { Add20Regular, Apps32Regular } from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import type { OrganizationTeamDetails } from "../../../../../review/model.ts"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { AddProjectsDialog } from "./AddProjectsDialog.tsx"
import { ProjectRow } from "./ProjectRow.tsx"
import { useTeamRowsStyles } from "./teamRows.styles.ts"

export interface TeamProjectsProps {
  team: OrganizationTeamDetails
}

export function TeamProjects({ team }: TeamProjectsProps) {
  const classes = useTeamRowsStyles()
  const [isAdding, adding] = useDisclosure()
  const { projects, hasAllProjects, canChange } = team

  return (
    <Section
      title="Projects"
      action={
        canChange &&
        !hasAllProjects && (
          <Button icon={<Add20Regular />} onClick={adding.open}>
            Add project
          </Button>
        )
      }
    >
      {!hasAllProjects && projects.length > 0 ? (
        <Card className={classes.card}>
          <ul className={classes.rows}>
            {projects.map((project) => (
              <ProjectRow key={project.id} team={team} project={project} />
            ))}
          </ul>
        </Card>
      ) : (
        <Placeholder
          isSmall
          icon={<Apps32Regular />}
          title={hasAllProjects ? "This team can open every project" : "This team has no projects yet"}
        />
      )}
      {isAdding && <AddProjectsDialog team={team} onClose={adding.close} />}
    </Section>
  )
}
