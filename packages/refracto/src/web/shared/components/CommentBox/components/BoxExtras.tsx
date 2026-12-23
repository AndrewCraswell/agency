import { Button, Tag, TagGroup } from "@fluentui/react-components"
import { Dismiss12Regular, LockClosed16Regular } from "@fluentui/react-icons"
import { Hint } from "../../Hint/Hint.tsx"
import type { CommentDraft } from "../commentDraft.ts"
import { useBoxExtrasStyles } from "./BoxExtras.styles.ts"

export interface BoxExtrasProps {
  draft: CommentDraft
  onChange: (draft: CommentDraft) => void
}

/** What goes along with the words: pictures, and that it blocks approval. */
export function BoxExtras({ draft, onChange }: BoxExtrasProps) {
  const classes = useBoxExtrasStyles()

  if (draft.pictures.length === 0 && !draft.isBlocking) {
    return null
  }

  return (
    <div className={classes.root}>
      {draft.pictures.map((picture, index) => (
        // The same picture can be in there twice, so only its place tells them apart.
        <span key={`${index} ${picture.url.length}`} className={classes.picture}>
          <img
            src={picture.url}
            alt="Added by you"
            className={classes.image}
            style={{ aspectRatio: `${picture.width} / ${picture.height}`, background: picture.background }}
          />
          <Hint label="Remove the picture">
            <Button
              size="small"
              icon={<Dismiss12Regular />}
              className={classes.remove}
              onClick={() => onChange({ ...draft, pictures: draft.pictures.filter((other) => other !== picture) })}
            />
          </Hint>
        </span>
      ))}
      {draft.isBlocking && (
        <TagGroup aria-label="About this comment" onDismiss={() => onChange({ ...draft, isBlocking: false })}>
          <Tag
            dismissible
            size="small"
            value="blocking"
            icon={<LockClosed16Regular />}
            dismissIcon={{ "aria-label": "Don’t block approval" }}
            className={classes.blocking}
          >
            Blocks approval
          </Tag>
        </TagGroup>
      )}
    </div>
  )
}
