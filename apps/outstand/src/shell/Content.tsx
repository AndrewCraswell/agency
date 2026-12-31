import { lazy } from "react"
import { ArticleReview } from "../compose/ArticleReview"
import { useOrganization } from "../context"
import { Delivery } from "../delivery/Delivery"
import { Library } from "../library/Library"
import { Planning } from "../planner/Planning"
import { Review } from "../review/Review"
import { FirstWeek } from "../setup/FirstWeek"
import { Today } from "../today/Today"

const Connections = lazy(async () => ({ default: (await import("../connections/Connections")).Connections }))
const InboxView = lazy(async () => ({ default: (await import("../inbox/InboxView")).InboxView }))
const SettingsView = lazy(async () => ({ default: (await import("../settings/SettingsView")).SettingsView }))

const Reports = lazy(async () => ({ default: (await import("../reports/Reports")).Reports }))

export function Content() {
  const { id, workspace } = useOrganization()

  if (id === "04.06" || id === "04.07") {
    return <ArticleReview />
  }

  switch (id.slice(0, 2)) {
    case "01":
      return <Today />
    case "02":
    case "04":
      return <Planning />
    case "05":
    case "11":
      return <Connections />
    case "06":
      return <Delivery />
    case "07":
      return <Review />
    case "08":
      return <InboxView />
    case "09":
      return <Reports />
    case "10":
      return <Library key={workspace.id} />
    case "12":
      return <FirstWeek />
    case "13":
    case "14":
      return <SettingsView />
    default:
      throw new Error("No workspace view for " + id)
  }
}
