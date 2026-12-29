import { Button } from "@fluentui/react-components"
import { ArrowLeft20Regular } from "@fluentui/react-icons"
import { usePageLink } from "../../hooks/usePageLink.ts"
import { Hint } from "../Hint/Hint.tsx"

export interface BackButtonProps {
  to: "/accessibility" | "/library" | "/projects" | "/runs" | "/runs/$runId/first-pictures" | "/team"
  /** What the address has in it. */
  params?: { runId: string }
  /** The part of the page to go back to. */
  tab?: string
  /** Where it leads, such as "Back to runs". */
  label: string
}

/** The way out of a run or a component, in the same corner every time. */
export function BackButton({ to, params, tab, label }: BackButtonProps) {
  const link = usePageLink({ to, params, ...(tab && { search: { tab } }) })

  return (
    <Hint label={label}>
      <Button as="a" {...link} appearance="subtle" icon={<ArrowLeft20Regular />} />
    </Hint>
  )
}
