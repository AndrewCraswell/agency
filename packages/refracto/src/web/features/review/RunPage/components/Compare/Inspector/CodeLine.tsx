import { Button, Text } from "@fluentui/react-components"
import { Copy20Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import { Hint } from "../../../../../../shared/components/Hint/Hint.tsx"
import { useNotify } from "../../../../../../shared/hooks/useNotify.tsx"
import { useCodeLineStyles } from "./CodeLine.styles.ts"

export interface CodeLineProps {
  code: string
  canCopy?: boolean
}

/** A short piece of code, such as a selector or a setting. */
export function CodeLine({ code, canCopy = false }: CodeLineProps) {
  const classes = useCodeLineStyles()
  const clipboard = useClipboard()
  const notify = useNotify()

  return (
    <span className={classes.root}>
      <Text as="span" font="monospace" size={200} className={classes.code}>
        {code}
      </Text>
      {canCopy && (
        <Hint label="Copy">
          <Button
            appearance="transparent"
            size="small"
            icon={<Copy20Regular />}
            onClick={() => {
              clipboard.copy(code)
              notify({ title: "Copied" })
            }}
          />
        </Hint>
      )}
    </span>
  )
}
