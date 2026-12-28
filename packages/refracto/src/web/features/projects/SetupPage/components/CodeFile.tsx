import { Body1, Body1Strong, mergeClasses } from "@fluentui/react-components"
import { Copy20Regular } from "@fluentui/react-icons"
import type { WorkflowLine } from "../../../../../review/writeWorkflow.ts"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { useCodeFileStyles } from "./CodeFile.styles.ts"

export interface CodeFileProps {
  /** Left out for a command, which only has one line. */
  name?: string
  lines: readonly WorkflowLine[]
  /** How many lines of the file are above these. */
  firstLine?: number
  copyText: string
}

const KEY_AND_VALUE = /^(\s*)([\w-]+)(:\s*)(.*)$/

/** A short piece of YAML or a command, which people copy. */
export function CodeFile({ name, lines, firstLine = 0, copyText }: CodeFileProps) {
  const classes = useCodeFileStyles()

  return (
    <div className={classes.file}>
      <div className={classes.bar}>
        {name ? (
          <Body1Strong className={classes.name}>{name}</Body1Strong>
        ) : (
          <Body1 as="span" className={classes.command}>
            {copyText}
          </Body1>
        )}
        <CopyButton appearance="subtle" icon={<Copy20Regular />} label="Copy" text={copyText} />
      </div>
      {name && (
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Without a mouse, this is how to scroll it.
        <section tabIndex={0} aria-label={name} className={classes.code}>
          <code className={classes.lines}>
            {lines.map(({ text, isMarked }, index) => (
              <span key={index} className={mergeClasses(classes.line, isMarked && classes.marked)}>
                <span aria-hidden className={classes.number}>
                  {firstLine + index + 1}
                </span>
                <span>{colorLine(text)}</span>
              </span>
            ))}
          </code>
        </section>
      )}
    </div>
  )

  function colorLine(text: string) {
    const [, indent, key, separator, value] = KEY_AND_VALUE.exec(text) ?? []

    if (!key) {
      return text
    }

    return (
      <>
        {indent}
        <span className={classes.key}>{key}</span>
        {separator}
        <span className={classes.text}>{value}</span>
      </>
    )
  }
}
