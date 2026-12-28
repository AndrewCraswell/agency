import { Body1Strong, Card, CardFooter, mergeClasses } from "@fluentui/react-components"
import type { ReactNode } from "react"
import type { Picture } from "../../../../review/model.ts"
import type { PageAddress } from "../../hooks/usePageLink.ts"
import { useCoverLinkStyles } from "../CoverLink/CoverLink.styles.ts"
import { CoverLink } from "../CoverLink/CoverLink.tsx"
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
  /** Its page. */
  address: PageAddress
}

const LARGEST_SCALE = 1.2

/** A component as one large picture. */
export function PictureCard({ name, kind, picture, fact, children, address }: PictureCardProps) {
  const classes = usePictureCardStyles()
  const cover = useCoverLinkStyles()

  return (
    <Card aria-label={name} focusMode="off" className={mergeClasses(cover.card, classes.card)}>
      <Desk kind={kind} height={164}>
        {picture ? (
          <PictureSheet picture={picture} width={200} height={128} maxScale={LARGEST_SCALE} />
        ) : (
          <MissingPicture />
        )}
      </Desk>
      <CardFooter className={classes.footer}>
        <span className={classes.words}>
          <CoverLink address={address}>
            <Body1Strong block wrap={false} truncate className={classes.title}>
              {name}
            </Body1Strong>
          </CoverLink>
          <Quiet>{fact}</Quiet>
        </span>
        {children}
      </CardFooter>
    </Card>
  )
}
