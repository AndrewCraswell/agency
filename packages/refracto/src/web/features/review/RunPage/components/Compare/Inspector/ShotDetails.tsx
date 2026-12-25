import { Accordion, AccordionHeader, AccordionItem, AccordionPanel } from "@fluentui/react-components"
import type { Person, Shot } from "../../../../../../../review/model.ts"
import { FactList } from "../../../../../../shared/components/FactList/FactList.tsx"
import { useAge } from "../../../../../../shared/hooks/useAge.ts"
import { useInspectorStyles } from "./Inspector.styles.ts"

export interface ShotDetailsProps {
  shot: Shot
  owner: Person | null
  capturedAt: string
  browser: string | null
}

/** Facts that people rarely need, one click away. */
export function ShotDetails({ shot, owner, capturedAt, browser }: ShotDetailsProps) {
  const { accordion } = useInspectorStyles()
  const ageOf = useAge()
  const picture = shot.after ?? shot.before

  return (
    <Accordion collapsible className={accordion}>
      <AccordionItem value="details">
        <AccordionHeader>Details</AccordionHeader>
        <AccordionPanel>
          <FactList
            facts={[
              { term: "Picture", value: picture ? `${picture.width} × ${picture.height}` : "None" },
              { term: "Browser", value: browser },
              { term: "Owner", value: owner?.name ?? "No owner" },
              { term: "Captured", value: ageOf(capturedAt) }
            ]}
          />
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  )
}
