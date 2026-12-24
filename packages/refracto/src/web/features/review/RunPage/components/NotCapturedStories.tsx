import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, Body1Strong } from "@fluentui/react-components"
import { sumBy } from "es-toolkit"
import { plural } from "../../../../../plural.ts"
import type { NotCaptured } from "../../../../../review/model.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useNotCapturedStoriesStyles } from "./NotCapturedStories.styles.ts"

export interface NotCapturedStoriesProps {
  notCaptured: NotCaptured
}

/** The stories that a run left out and why, one click away because there is nothing to decide about them. */
export function NotCapturedStories({ notCaptured: { since, components } }: NotCapturedStoriesProps) {
  const classes = useNotCapturedStoriesStyles()
  const count = sumBy(components, ({ stories }) => stories.length)

  return (
    <Accordion collapsible className={classes.root}>
      <AccordionItem value="stories">
        <AccordionHeader as="h2">{plural(count, "story", "stories")} not captured</AccordionHeader>
        <AccordionPanel className={classes.panel}>
          <Quiet>The files they load haven’t changed since {since ? `commit ${since}` : "an earlier run"}.</Quiet>
          <ul className={classes.components}>
            {components.map(({ id, name, stories }) => (
              <li key={id} className={classes.component}>
                <Body1Strong>{name}</Body1Strong>
                <Quiet>{stories.join(", ")}</Quiet>
              </li>
            ))}
          </ul>
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  )
}
