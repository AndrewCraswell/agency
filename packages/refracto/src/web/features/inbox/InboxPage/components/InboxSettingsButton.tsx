import { Button } from "@fluentui/react-components"
import { Settings20Regular } from "@fluentui/react-icons"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"

export function InboxSettingsButton() {
  const settingsLink = usePageLink({ to: "/settings", search: { tab: "notifications" } })

  return (
    <Hint label="Choose what reaches you">
      <Button as="a" appearance="subtle" icon={<Settings20Regular />} {...settingsLink} />
    </Hint>
  )
}
