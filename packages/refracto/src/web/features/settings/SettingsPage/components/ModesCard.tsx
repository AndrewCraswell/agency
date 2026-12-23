import {
  Body1Strong,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow
} from "@fluentui/react-components"
import { Code20Regular, PhoneDesktop20Regular } from "@fluentui/react-icons"
import { plural } from "../../../../../plural.ts"
import type { Project } from "../../../../../review/model.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useOpenStory } from "../../../../shared/hooks/useOpenStory.ts"
import { useModesCardStyles } from "./ModesCard.styles.ts"
import { SettingIcon } from "./SettingIcon.tsx"

export interface ModesCardProps {
  project: Project
}

/** Every theme and screen size the project uses. They live in the config file, next to the code. */
export function ModesCard({ project }: ModesCardProps) {
  const classes = useModesCardStyles()
  const { openEditor } = useOpenStory()

  return (
    <Card className={classes.card}>
      <div className={classes.heading}>
        <SettingIcon>
          <PhoneDesktop20Regular />
        </SettingIcon>
        <span className={classes.words}>
          <Body1Strong>Modes</Body1Strong>
          <Quiet>Each story picks the ones it needs from this list.</Quiet>
        </span>
        <Button icon={<Code20Regular />} onClick={() => openEditor(project.configFile)}>
          Edit in VS Code
        </Button>
      </div>
      <Table aria-label="Modes" size="small">
        <TableHeader>
          <TableRow>
            <TableHeaderCell>Theme</TableHeaderCell>
            <TableHeaderCell>Screen size</TableHeaderCell>
            <TableHeaderCell>Used by</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {project.modes.map(({ id, theme, width, height, storyCount }) => (
            <TableRow key={id} className={classes.row}>
              <TableCell>{theme}</TableCell>
              <TableCell>
                {width} × {height}
              </TableCell>
              <TableCell>{plural(storyCount, "story", "stories")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}
