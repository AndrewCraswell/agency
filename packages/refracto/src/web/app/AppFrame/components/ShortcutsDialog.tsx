import {
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Subtitle2
} from "@fluentui/react-components"
import { useShortcutsDialogStyles } from "./ShortcutsDialog.styles.ts"

export interface ShortcutsDialogProps {
  isOpen: boolean
  onClose: () => void
}

const GROUPS: readonly { title: string; shortcuts: readonly (readonly [action: string, ...keys: string[]])[] }[] = [
  {
    title: "Decide",
    shortcuts: [
      ["Approve", "A"],
      ["Reject", "R"],
      ["Mark flaky", "F"],
      ["Next, previous", "J", "K"],
      ["Overview", "G"]
    ]
  },
  {
    title: "Compare",
    shortcuts: [
      ["Side by side", "1"],
      ["Slider", "2"],
      ["Overlay", "3"],
      ["Difference", "4"],
      ["Blink", "5"],
      ["Hold to see before", "Space"]
    ]
  },
  {
    title: "Look closer",
    shortcuts: [
      ["Magnifier", "M"],
      ["Zoom in, out, fit", "+", "−", "0"],
      ["Outline changes", "O"],
      ["Comment", "C"],
      ["Details", "I"]
    ]
  },
  {
    title: "Open the story",
    shortcuts: [
      ["Storybook", "S"],
      ["VS Code", "V"]
    ]
  },
  {
    title: "Anywhere",
    shortcuts: [
      ["Search", "Ctrl K"],
      ["This list", "?"]
    ]
  }
]

export function ShortcutsDialog({ isOpen, onClose }: ShortcutsDialogProps) {
  const classes = useShortcutsDialogStyles()

  return (
    <Dialog open={isOpen} onOpenChange={(_, { open }) => !open && onClose()}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogContent className={classes.content}>
            {GROUPS.map(({ title, shortcuts }) => (
              <section key={title} className={classes.group}>
                <Subtitle2 as="h3" className={classes.heading}>
                  {title}
                </Subtitle2>
                {shortcuts.map(([action, ...keys]) => (
                  <div key={action} className={classes.shortcut}>
                    <Body1>{action}</Body1>
                    <span className={classes.keys}>
                      {keys.map((key) => (
                        <Caption1 key={key} as="span" className={classes.key}>
                          {key}
                        </Caption1>
                      ))}
                    </span>
                  </div>
                ))}
              </section>
            ))}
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
