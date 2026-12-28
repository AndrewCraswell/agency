import { Body1Strong, Button, Card } from "@fluentui/react-components"
import { remainingFeatures } from "../../../../../../review/notImplemented.ts"
import { AzureDevOpsLogo } from "../../../../../shared/components/AzureDevOpsLogo/AzureDevOpsLogo.tsx"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useAzureDevOpsStyles } from "./AzureDevOps.styles.ts"

export function AzureDevOps() {
  const classes = useAzureDevOpsStyles()
  const notify = useNotify()

  return (
    <Card className={classes.card}>
      <div className={classes.row}>
        <span aria-hidden className={classes.logo}>
          <AzureDevOpsLogo size={28} />
        </span>
        <Body1Strong as="h2" className={classes.name}>
          Azure DevOps
        </Body1Strong>
        <Button
          aria-label="Connect Azure DevOps"
          onClick={() => notify({ title: remainingFeatures.azureDevOps, intent: "info" })}
        >
          Connect
        </Button>
      </div>
    </Card>
  )
}
