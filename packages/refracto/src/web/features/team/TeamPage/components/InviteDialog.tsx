import { Button, Dialog, DialogTrigger } from "@fluentui/react-components"
import { PeopleAdd20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import { InviteForm } from "./InviteForm.tsx"

export interface InviteDialogProps {
  isPrimary?: boolean
  /** Left out next to buttons that have none. */
  hasIcon?: boolean
}

export function InviteDialog({ isPrimary = false, hasIcon = true }: InviteDialogProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Dialog open={isOpen} onOpenChange={(_, { open }) => setIsOpen(open)}>
      <DialogTrigger disableButtonEnhancement>
        <Button appearance={isPrimary ? "primary" : "secondary"} icon={hasIcon ? <PeopleAdd20Regular /> : undefined}>
          Invite people
        </Button>
      </DialogTrigger>
      <InviteForm onSent={() => setIsOpen(false)} />
    </Dialog>
  )
}
