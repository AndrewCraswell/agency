import { Avatar, Body1, Body1Strong, Button, Subtitle2 } from "@fluentui/react-components"
import { MentionText } from "../../../../../shared/components/MentionText/MentionText.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { useEmailMessageStyles } from "./EmailMessage.styles.ts"
import { EmailPaper } from "./EmailPaper.tsx"
import { EmailRun } from "./EmailRun.tsx"
import type { EmailSample } from "./emailSamples.ts"
import { EmailSpot } from "./EmailSpot.tsx"

export interface EmailMessageProps {
  sample: EmailSample
  isOff: boolean
}

/** An email about one thing, with a picture of it. */
export function EmailMessage({ sample, isOff }: EmailMessageProps) {
  const classes = useEmailMessageStyles()
  const { from, event, picture, componentKind, title, place, message, action } = sample

  return (
    <EmailPaper subject={`${from} ${event}`} time="9:41" isOff={isOff}>
      {picture.kind === "run" ? (
        <EmailRun sheets={picture.sheets} />
      ) : (
        <EmailSpot {...picture} componentKind={componentKind} />
      )}
      <div className={classes.content}>
        <span className={classes.subject}>
          <Subtitle2>{title}</Subtitle2>
          <Quiet>{place}</Quiet>
        </span>
        {message && (
          <span className={classes.message}>
            <Avatar name={from} size={32} color="colorful" />
            <span className={classes.words}>
              <Body1Strong>{from}</Body1Strong>
              <Body1>
                <MentionText {...message} />
              </Body1>
            </span>
          </span>
        )}
        <Button appearance="primary" className={classes.action}>
          {action}
        </Button>
      </div>
    </EmailPaper>
  )
}
