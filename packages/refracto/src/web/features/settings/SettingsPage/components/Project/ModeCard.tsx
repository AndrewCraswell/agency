import { Body1, Body1Strong, Card } from "@fluentui/react-components"
import { plural } from "../../../../../../plural.ts"
import type { ProjectMode } from "../../../../../../review/model.ts"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { formatScreen } from "../../../../../shared/format.ts"
import { useModeCardStyles } from "./ModeCard.styles.ts"
import { ModeScreen } from "./ModeScreen.tsx"

export interface ModeCardProps {
  mode: ProjectMode
}

export function ModeCard({ mode }: ModeCardProps) {
  const classes = useModeCardStyles()
  const { name, storyCount } = mode

  return (
    <Card className={classes.card}>
      <div aria-hidden className={classes.table}>
        <ModeScreen mode={mode} />
      </div>
      <span className={classes.words}>
        <span className={classes.name}>
          <Body1Strong>{name}</Body1Strong>
          <Body1 className={classes.size}>{formatScreen(mode)}</Body1>
        </span>
        <Quiet isSmall>{plural(storyCount, "story", "stories")}</Quiet>
      </span>
    </Card>
  )
}
