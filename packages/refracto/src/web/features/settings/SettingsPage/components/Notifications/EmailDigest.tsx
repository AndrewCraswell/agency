import { Body1, Button } from "@fluentui/react-components"
import { MarkedAvatar } from "../../../../../shared/components/MarkedAvatar/MarkedAvatar.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { Thumbnail } from "../../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { useEmailDigestStyles } from "./EmailDigest.styles.ts"
import { EmailPaper } from "./EmailPaper.tsx"
import type { EmailSample } from "./emailSamples.ts"

export interface EmailDigestProps {
  samples: readonly EmailSample[]
  isDaily: boolean
}

/** Everything since the last email, in one. */
export function EmailDigest({ samples, isDaily }: EmailDigestProps) {
  const classes = useEmailDigestStyles()

  return (
    <EmailPaper
      subject={isDaily ? "Your day on Refracto" : "Your last hour on Refracto"}
      time={isDaily ? "9:00" : "10:00"}
    >
      <div className={classes.content}>
        <div>
          {samples.map(({ from, mark, event, title, picture, componentKind }) => (
            <div key={event} className={classes.row}>
              <MarkedAvatar name={from} size={32} mark={mark} />
              <span className={classes.words}>
                <Body1 truncate wrap={false}>
                  {from.split(" ")[0]} {event}
                </Body1>
                <Quiet isSmall isTruncated>
                  {title}
                </Quiet>
              </span>
              <Thumbnail
                picture={(picture.kind === "run" ? picture.sheets[0] : picture.sheet)?.picture ?? null}
                kind={componentKind}
              />
            </div>
          ))}
        </div>
        <Button appearance="primary" className={classes.action}>
          Open Refracto
        </Button>
      </div>
    </EmailPaper>
  )
}
