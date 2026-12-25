import type { Organization } from "../domain/model"
import { reportSetting } from "../domain/reportSettings.ts"

export function reportRoute(data: Pick<Organization, "preferences">, id: string) {
  return data.preferences[reportSetting(id, "layout")] === "Editorial" ? "09.14" : "09.10"
}
