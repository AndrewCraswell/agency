import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger
} from "@fluentui/react-components"
import type { CommentPlace, Conversation, Picture } from "../../../../../review/model.ts"
import { Pin } from "../../Pin/Pin.tsx"
import { useOldPictureDialogStyles } from "./OldPictureDialog.styles.ts"

export interface OldPictureDialogProps {
  conversation: Conversation
  place: CommentPlace
  picture: Picture
}

/** The picture that people were looking at when they said this. */
export function OldPictureDialog({ conversation, place, picture }: OldPictureDialogProps) {
  const classes = useOldPictureDialogStyles()
  const { url, width, height, background } = picture

  return (
    <Dialog>
      <DialogTrigger disableButtonEnhancement>
        <Button size="small">Show old picture</Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>{place.part ?? "Old picture"}</DialogTitle>
          <DialogContent>
            <div className={classes.table}>
              <span className={classes.sheet}>
                <img
                  src={url}
                  alt="The story when this was said"
                  width={width}
                  height={height}
                  className={classes.picture}
                  style={{ background }}
                />
                <span className={classes.pin} style={{ left: `${place.x * 100}%`, top: `${place.y * 100}%` }}>
                  <Pin conversations={[conversation]} isOpen />
                </span>
              </span>
            </div>
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Close</Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
