import { Button } from "@buildkitgg/shadcn/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger
} from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { useState } from "react"
import { z } from "zod"
import { useBillingPreview } from "./useBillingPreview"

export function BillingDetails() {
  const { sample, saving, error, update } = useBillingPreview()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const valid = z.email().max(254).safeParse(email.trim()).success

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) {
          setOpen(next)

          if (next) {
            setEmail(sample?.email ?? "")
          }
        }
      }}
    >
      <DialogTrigger render={<Button className="w-48 text-[13px]" variant="outline" disabled={!sample} />}>
        Update details
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Billing details</DialogTitle>
        <DialogDescription>This changes the sample invoice address. No email will be sent.</DialogDescription>
        <form
          className="grid gap-6"
          onSubmit={async (event) => {
            event.preventDefault()

            if (valid && (await update({ email: email.trim() }, "Sample billing address updated"))) {
              setOpen(false)
            }
          }}
        >
          <Label className="grid gap-2">
            Billing email
            <Input
              type="email"
              value={email}
              disabled={saving}
              required
              maxLength={254}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Label>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving ? "Saving…" : "Save details"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
