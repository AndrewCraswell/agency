import { Body1, Body1Strong, Card, Divider } from "@fluentui/react-components"
import { Laptop20Regular } from "@fluentui/react-icons"
import { showCode, type TerminalComputer } from "../../../../../review/terminalSignIn.ts"
import { useTerminalCardStyles } from "./TerminalCard.styles.ts"

export interface TerminalCardProps {
  code: string
  terminal: TerminalComputer
}

const SYSTEMS = { windows: "Windows", macos: "macOS", linux: "Linux" }

/** What someone compares with their terminal. */
export function TerminalCard({ code, terminal: { computer, system } }: TerminalCardProps) {
  const classes = useTerminalCardStyles()

  return (
    <Card className={classes.card}>
      <span className={classes.code}>{showCode(code)}</span>
      <Divider />
      <div className={classes.computer}>
        <Laptop20Regular className={classes.icon} />
        <Body1Strong className={classes.name}>{computer}</Body1Strong>
        {system && <Body1 className={classes.system}>{SYSTEMS[system]}</Body1>}
      </div>
    </Card>
  )
}
