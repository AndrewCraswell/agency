import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Dropdown,
  Field,
  Input,
  Option
} from "@fluentui/react-components"
import { useState, type FormEvent } from "react"
import { plural } from "../../../../../plural.ts"
import type { ProjectUsage } from "../../../../../review/model.ts"
import type { Usage } from "../prices/estimatePrices.ts"
import { useSetupChoice } from "../useSetupChoice.ts"
import { useAdjustDialogStyles } from "./AdjustDialog.styles.ts"

export interface AdjustDialogProps {
  known: ProjectUsage | null
  usage: Usage | null
  onClose: () => void
}

const CHANGED_CHOICES = [1, 5, 10, 25, 50]
const USUAL_CHANGED = 5

/** Changes the numbers behind the price, and says where each one came from. */
export function AdjustDialog({ known, usage, onClose }: AdjustDialogProps) {
  const classes = useAdjustDialogStyles()
  const { setUsage } = useSetupChoice()
  const [runs, setRuns] = useState(String(usage?.runs ?? (known?.pushes || "")))
  const [stories, setStories] = useState(String(usage?.stories ?? ""))
  const [sizes, setSizes] = useState(String(usage?.sizes ?? 1))
  const [changed, setChanged] = useState(usage?.changed ?? USUAL_CHANGED)
  const next = { runs: Number(runs), stories: Number(stories), sizes: Number(sizes), changed }
  const isValid = [next.runs, next.stories, next.sizes].every((count) => Number.isInteger(count) && count > 0)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (isValid) {
      void setUsage(next)
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <form onSubmit={handleSubmit}>
          <DialogBody>
            <DialogTitle>Adjust the estimate</DialogTitle>
            <DialogContent className={classes.fields}>
              <Field
                label="Runs a month"
                className={classes.field}
                hint={known?.pushes ? `${plural(known.pushes, "push", "pushes")} last month` : undefined}
              >
                <Input type="number" min={1} value={runs} onChange={(_, { value }) => setRuns(value)} />
              </Field>
              <Field
                label="Stories"
                className={classes.field}
                hint={known?.storyFiles ? `Guessed from ${plural(known.storyFiles, "story file")}` : undefined}
              >
                <Input type="number" min={1} value={stories} onChange={(_, { value }) => setStories(value)} />
              </Field>
              <Field label="Screen sizes" className={classes.field}>
                <Input type="number" min={1} value={sizes} onChange={(_, { value }) => setSizes(value)} />
              </Field>
              <Field label="Usually changed" className={classes.field}>
                <Dropdown
                  className={classes.dropdown}
                  value={`${changed}% of stories`}
                  selectedOptions={[String(changed)]}
                  onOptionSelect={(_, { optionValue }) => setChanged(Number(optionValue))}
                >
                  {CHANGED_CHOICES.map((percent) => (
                    <Option key={percent} value={String(percent)}>
                      {`${percent}% of stories`}
                    </Option>
                  ))}
                </Dropdown>
              </Field>
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" disabled={!isValid}>
                Save
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
