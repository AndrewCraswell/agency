import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Input
} from "@fluentui/react-components"
import { PeopleAdd20Regular } from "@fluentui/react-icons"
import { useState, type FormEvent } from "react"
import { z } from "zod"
import { useInviteMutation } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useInviteDialogStyles } from "./InviteDialog.styles.ts"

export interface InviteDialogProps {
  isPrimary?: boolean
  /** Left out next to buttons that have none. */
  hasIcon?: boolean
}

const emailSchema = z.email()

export function InviteDialog({ isPrimary = false, hasIcon = true }: InviteDialogProps) {
  const classes = useInviteDialogStyles()
  const attempt = useAttempt()
  const notify = useNotify()
  const [invite, { isLoading }] = useInviteMutation()
  const [isOpen, setIsOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [wasTried, setWasTried] = useState(false)
  const isValid = emailSchema.safeParse(email.trim()).success

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (!isValid) {
      setWasTried(true)

      return
    }

    const address = email.trim()

    if (await attempt(() => invite({ email: address }).unwrap())) {
      setIsOpen(false)
      setEmail("")
      setWasTried(false)
      notify({ title: "Invitation sent", body: address })
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(_, { open }) => setIsOpen(open)}>
      <DialogTrigger disableButtonEnhancement>
        <Button appearance={isPrimary ? "primary" : "secondary"} icon={hasIcon ? <PeopleAdd20Regular /> : undefined}>
          Invite people
        </Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <form noValidate onSubmit={handleSubmit}>
          <DialogBody>
            <DialogTitle>Invite people</DialogTitle>
            <DialogContent className={classes.content}>
              <Field
                label="Email"
                required
                validationMessage={wasTried && !isValid ? "Enter an email address" : undefined}
              >
                <Input type="email" value={email} onChange={(_, { value }) => setEmail(value)} />
              </Field>
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" disabledFocusable={isLoading}>
                Send invitation
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
