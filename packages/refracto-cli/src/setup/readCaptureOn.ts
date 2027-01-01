import { CommandError } from "@better-apps/refracto/commandError"
import { workflowChoiceSchema } from "@better-apps/refracto/review/schemas"

export function readCaptureOn(captureOn: string | null) {
  const choice = workflowChoiceSchema.safeParse({ captureOn })

  if (!choice.success) {
    throw new CommandError("Set --capture-on to refracto, github or the HTTPS address of your capture service.", {
      code: "invalidOption"
    })
  }

  return choice.data
}
