import { Card, mergeClasses, Switch } from "@fluentui/react-components"
import type { EmailTopic } from "../../../../../../review/model.ts"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { useEmailTopicsStyles } from "./EmailTopics.styles.ts"
import { emailTopics } from "./emailTopics.ts"

export interface EmailTopicsProps {
  /** The ones that are on. */
  topics: readonly EmailTopic[]
  /** The one whose email shows next to the list, or null when that is about all of them. */
  shownTopic: EmailTopic | null
  /** Runs when someone points at a topic or moves the focus to it. */
  onShow: (topic: EmailTopic) => void
  onChange: (topics: readonly EmailTopic[]) => void
}

export function EmailTopics({ topics, shownTopic, onShow, onChange }: EmailTopicsProps) {
  const classes = useEmailTopicsStyles()

  const setOn = (changed: EmailTopic, isOn: boolean) =>
    onChange(
      emailTopics.map(({ topic }) => topic).filter((topic) => (topic === changed ? isOn : topics.includes(topic)))
    )

  return (
    <Section title="Email me when">
      <Card className={classes.card}>
        <ul aria-label="Email me when" className={classes.list}>
          {emailTopics.map(({ topic, label }) => (
            <li key={topic} className={classes.item}>
              <div
                className={mergeClasses(classes.topic, topic === shownTopic && classes.shownTopic)}
                onPointerEnter={() => onShow(topic)}
              >
                <Switch
                  label={label}
                  labelPosition="before"
                  checked={topics.includes(topic)}
                  className={classes.switch}
                  onFocus={() => onShow(topic)}
                  onChange={(_, { checked }) => setOn(topic, checked)}
                />
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  )
}
