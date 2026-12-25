import type { Conversation, RunDetails } from "../../../../../../review/model.ts"
import { sheetsOf } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "../../../../../shared/components/PictureSpread/PictureSpread.tsx"
import { Thumbnail } from "../../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { leadShot } from "../../../../../shared/state/review.ts"
import { findChange } from "./Comments.utils.ts"
import { useConversationPictureStyles } from "./ConversationPicture.styles.ts"

export interface ConversationPictureProps {
  run: RunDetails
  conversation: Conversation
}

const WIDTH = 64
const HEIGHT = 52

const PLACES = [
  { left: "50%", top: "62%", width: 36, height: 31, rotation: 0 },
  { left: "32%", top: "36%", width: 36, height: 31, rotation: -6 },
  { left: "68%", top: "36%", width: 36, height: 31, rotation: 6 }
]

/** What a conversation is about. One about the whole run shows a few of its pictures. */
export function ConversationPicture({ run, conversation }: ConversationPictureProps) {
  const classes = useConversationPictureStyles()
  const change = findChange(run, conversation)

  if (change) {
    const shot = change.shots.find(({ id }) => id === conversation.place?.shotId) ?? leadShot(change)

    return <Thumbnail picture={shot?.after ?? shot?.before ?? null} kind={change.kind} width={WIDTH} height={HEIGHT} />
  }

  return (
    <span className={classes.fan} style={{ width: WIDTH, height: HEIGHT }}>
      <PictureSpread
        sheets={sheetsOf(run.changes).map(({ picture }) => ({ picture }))}
        places={PLACES}
        sheetClassName={classes.sheet}
      />
    </span>
  )
}
