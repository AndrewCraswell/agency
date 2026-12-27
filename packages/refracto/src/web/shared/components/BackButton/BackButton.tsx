import { Button } from "@fluentui/react-components"
import { ArrowLeft20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { Hint } from "../Hint/Hint.tsx"

export interface BackButtonProps {
  to: "/accessibility" | "/inbox" | "/library" | "/projects" | "/runs"
  /** Goes back to what the page showed, such as its filter. */
  keepsSearch?: boolean
  /** Where it leads, such as "Back to runs". */
  label: string
}

/** The way out of a run or a component, in the same corner every time. */
export function BackButton({ to, keepsSearch = false, label }: BackButtonProps) {
  const navigate = useNavigate()

  return (
    <Hint label={label}>
      <Button
        appearance="subtle"
        icon={<ArrowLeft20Regular />}
        onClick={() => navigate({ to, ...(keepsSearch && { search: true }) })}
      />
    </Hint>
  )
}
