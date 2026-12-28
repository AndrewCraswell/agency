import { Button, Card } from "@fluentui/react-components"
import { Checkmark20Regular, Copy20Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { useCommandFieldStyles } from "./CommandField.styles.ts"

export interface CommandFieldProps {
  command: string
}

/** A command that people copy into their terminal. */
export function CommandField({ command }: CommandFieldProps) {
  const classes = useCommandFieldStyles()
  const clipboard = useClipboard({ timeout: 2000 })

  return (
    <Card appearance="outline" className={classes.field}>
      <code className={classes.command}>{command}</code>
      <Hint label={clipboard.copied ? "Copied" : "Copy"}>
        <Button
          appearance="transparent"
          icon={clipboard.copied ? <Checkmark20Regular /> : <Copy20Regular />}
          onClick={() => clipboard.copy(command)}
        />
      </Hint>
    </Card>
  )
}
