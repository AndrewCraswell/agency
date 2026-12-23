import { Body1Strong, Card, mergeClasses } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { Logo } from "../../../../../shared/components/Logo/Logo.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { useEmailPaperStyles } from "./EmailPaper.styles.ts"

export interface EmailPaperProps {
  subject: string
  time: string
  /** Nobody gets this email. */
  isOff?: boolean
  children: ReactNode
}

/** An email the way it arrives, with who sent it at the top. */
export function EmailPaper({ subject, time, isOff = false, children }: EmailPaperProps) {
  const classes = useEmailPaperStyles()

  return (
    <Card className={mergeClasses(classes.paper, isOff && classes.off)}>
      <div className={classes.header}>
        <Logo size={28} />
        <span className={classes.words}>
          <Body1Strong truncate wrap={false}>
            {subject}
          </Body1Strong>
          <Quiet isSmall>Refracto</Quiet>
        </span>
        <Quiet isSmall>{time}</Quiet>
      </div>
      {children}
    </Card>
  )
}
