import { Button } from "@fluentui/react-components"
import { Settings20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"

export function InboxSettingsButton() {
  const navigate = useNavigate()

  return (
    <Hint label="Choose what reaches you">
      <Button
        appearance="subtle"
        icon={<Settings20Regular />}
        onClick={() => navigate({ to: "/settings", search: { tab: "notifications" } })}
      />
    </Hint>
  )
}
