import { useOrganization } from "../context"
import { type PlanChange, getBillingExample } from "./billingPreview"
import { useSettingsSave } from "./useSettingsSave"

type PreviewEdit = { email: string } | { change: PlanChange | undefined } | { reason: string | undefined }

export function useBillingPreview() {
  const { account, data, change } = useOrganization()
  const { saving, error, submit } = useSettingsSave()
  const sample = account.demo ? getBillingExample(data.preferences.billingExample) : undefined

  async function update(edit: PreviewEdit, message: string, destination = "14.01") {
    if (!sample) {
      return false
    }

    return submit(
      () =>
        change((w) => {
          const next = { ...sample, ...edit }

          if ("change" in edit) {
            delete next.reason
          }

          w.preferences.billingExample = JSON.stringify(next)
        }, message),
      message,
      destination
    )
  }

  return { saving, error, sample, update }
}
