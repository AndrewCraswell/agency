import { Body1Strong, Button, Card, CardFooter } from "@fluentui/react-components"
import type { ReactNode } from "react"
import type { Picture } from "../../../../review/model.ts"
import { Desk } from "../Desk/Desk.tsx"
import { MissingPicture } from "../MissingPicture/MissingPicture.tsx"
import { PictureSheet } from "../PictureSheet/PictureSheet.tsx"
import { Quiet } from "../Quiet/Quiet.tsx"
import { usePictureCardStyles } from "./PictureCard.styles.ts"

export interface PictureCardProps {
  name: string
  kind: string
  picture: Picture | null
  /** The line below the name, such as "4 stories". */
  fact: string
  /** What stands beside the name. */
  children?: ReactNode
  onOpen: () => void
}

const LARGEST_SCALE = 1.2

/** A component as one large picture. */
export function PictureCard({ name, kind, picture, fact, children, onOpen }: PictureCardProps) {
  const classes = usePictureCardStyles()

  return (
    <Card aria-label={name} focusMode="off" className={classes.card} onClick={onOpen}>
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
              onOpen()
            }}
          >
            <Body1Strong wrap={false} truncate>
              {name}
            </Body1Strong>
          </Button>
          <Quiet>{fact}</Quiet>
        </span>
        {children}
      </CardFooter>
    </Card>
  )
}
