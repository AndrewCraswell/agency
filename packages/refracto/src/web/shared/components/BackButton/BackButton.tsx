import { Button } from "@fluentui/react-components"
import { ArrowLeft20Regular } from "@fluentui/react-icons"
import { usePageLink } from "../../hooks/usePageLink.ts"
import { Hint } from "../Hint/Hint.tsx"

export interface BackButtonProps {
  to: "/accessibility" | "/inbox" | "/library" | "/projects" | "/runs" | "/runs/$runId/first-pictures" | "/team"
  /** What the address has in it. */
  params?: { runId: string }
  /** The part of the page to go back to. */
  tab?: string
  /** Goes back to what the page showed, such as its filter. */
  keepsSearch?: boolean
  /** Where it leads, such as "Back to runs". */
  label: string
}

/** The way out of a run or a component, in the same corner every time. */
export function BackButton({ to, params, tab, keepsSearch = false, label }: BackButtonProps) {
  const link = usePageLink({ to, params, ...(keepsSearch && { search: true }), ...(tab && { search: { tab } }) })

  return (
    <Hint label={label}>
      <Button as="a" {...link} appearance="subtle" icon={<ArrowLeft20Regular />} />
    </Hint>
  )
}
