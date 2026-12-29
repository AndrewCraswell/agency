import { MailOffRegular } from "@fluentui/react-icons"
import type { EmailSettings, EmailTopic } from "../../../../../../review/model.ts"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { useSize } from "../../../../../shared/hooks/useSize.ts"
import { EmailDigest } from "./EmailDigest.tsx"
import { EmailMessage } from "./EmailMessage.tsx"
import { useEmailPreviewStyles } from "./EmailPreview.styles.ts"
import { createEmailSamples } from "./emailSamples.ts"
import { emailTopics } from "./emailTopics.ts"

export interface EmailPreviewProps {
  settings: EmailSettings
  /** The one to show when every email comes on its own. */
  topic: EmailTopic
}

const EMAIL_WIDTH = 400
const SIDE_SPACE = 40

/** Shows the email that the settings lead to. */
export function EmailPreview({ settings: { topics, pace }, topic }: EmailPreviewProps) {
  const classes = useEmailPreviewStyles()
  const { me } = useMe()
  const [ref, { width }] = useSize<HTMLDivElement>()
  const samples = createEmailSamples(me)

  if (topics.length === 0) {
    return (
      <div className={classes.table}>
        <Placeholder isSmall icon={<MailOffRegular />} title="No email">
          Everything still shows up in your notifications.
        </Placeholder>
      </div>
    )
  }

  return (
    <div
      ref={ref}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An `img` can't hold the elements that make up the email.
      role="img"
      aria-label="What the email looks like"
      data-custom="email"
      className={classes.table}
    >
      <div inert style={{ zoom: width > 0 ? Math.min(1, (width - SIDE_SPACE) / EMAIL_WIDTH) : 1 }}>
        {pace === "now" ? (
          <EmailMessage sample={samples[topic]} isOff={!topics.includes(topic)} />
        ) : (
          <EmailDigest
            samples={emailTopics.flatMap((entry) => (topics.includes(entry.topic) ? samples[entry.topic] : []))}
            isDaily={pace === "daily"}
          />
        )}
      </div>
    </div>
  )
}
