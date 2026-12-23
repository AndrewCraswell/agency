import { Body1Strong, Button, Card, CardFooter } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../../plural.ts"
import type { ComponentSummary } from "../../../../../review/model.ts"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { MissingPicture } from "../../../../shared/components/MissingPicture/MissingPicture.tsx"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useComponentCardStyles } from "./ComponentCard.styles.ts"
import { ComponentHealth } from "./ComponentHealth.tsx"

export interface ComponentCardProps {
  component: ComponentSummary
}

const LARGEST_SCALE = 1.2

export function ComponentCard({ component }: ComponentCardProps) {
  const classes = useComponentCardStyles()
  const navigate = useNavigate()
  const { id, name, kind, picture, storyCount } = component

  const handleOpen = () => navigate({ to: "/library/$componentId", params: { componentId: id } })

  return (
    <Card aria-label={name} focusMode="off" className={classes.card} onClick={handleOpen}>
      <Desk kind={kind} height={164}>
        {picture ? (
          <PictureSheet picture={picture} width={200} height={128} maxScale={LARGEST_SCALE} />
        ) : (
          <MissingPicture />
        )}
      </Desk>
      <CardFooter className={classes.footer}>
        <span className={classes.words}>
          <Button
            appearance="transparent"
            className={classes.title}
            onClick={(event) => {
              event.stopPropagation()
              void handleOpen()
            }}
          >
            <Body1Strong wrap={false} truncate>
              {name}
            </Body1Strong>
          </Button>
          <Quiet>{plural(storyCount, "story", "stories")}</Quiet>
        </span>
        <ComponentHealth component={component} />
      </CardFooter>
    </Card>
  )
}
