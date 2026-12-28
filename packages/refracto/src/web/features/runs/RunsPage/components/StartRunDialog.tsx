import { Button, Dialog, DialogSurface, DialogTrigger } from "@fluentui/react-components"
import { Play20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { RunSummary } from "../../../../../review/model.ts"
import { useStartRunDialogStyles } from "./StartRunDialog.styles.ts"
import { StartRunForm } from "./StartRunForm.tsx"

export interface StartRunDialogProps {
  /** The newest runs, because a branch that has one going doesn't need another. */
  runs: readonly RunSummary[]
  isPrimary?: boolean
}

export function StartRunDialog({ runs, isPrimary = false }: StartRunDialogProps) {
  const classes = useStartRunDialogStyles()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Dialog open={isOpen} onOpenChange={(_, { open }) => setIsOpen(open)}>
      <DialogTrigger disableButtonEnhancement>
        <Button appearance={isPrimary ? "primary" : "secondary"} icon={<Play20Regular />}>
          Start a run
        </Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <StartRunForm runs={runs} onStarted={() => setIsOpen(false)} />
      </DialogSurface>
    </Dialog>
  )
}
