import { Compose } from "../compose/Compose"
import { DraftNotice } from "../compose/DraftNotice"
import { ClientConnection } from "../connections/ClientConnection"
import { useOrganization } from "../context"
import { ReportReader } from "../reports/ReportReader"
import { ClientReview } from "../review/ClientReview"
import { Review } from "../review/Review"
import { Setup } from "../setup/Setup"
import { OrganizationShell } from "./OrganizationShell"
import { editorPage } from "./useDraftEditor"

export function OrganizationPage() {
  const { id: page, workspace, queries, draft } = useOrganization()
  const setup = (page.startsWith("12.") && !["12.05", "12.07", "12.09"].includes(page)) || !workspace

  const editor = editorPage(page)

  if (setup) {
    return <Setup key={workspace?.id || "new"} />
  }

  if (["11.07", "11.08", "11.10", "11.11", "11.12"].includes(page)) {
    return <ClientConnection />
  }

  if (page === "07.11") {
    return <Review />
  }

  if (["07.05", "07.06", "07.07", "07.08", "07.09", "07.12", "07.13"].includes(page)) {
    return <ClientReview />
  }

  if (queries.report && ["09.10", "09.11", "09.14", "09.18"].includes(page)) {
    return <ReportReader />
  }

  if (editor) {
    return (
      <main className="min-w-[960px]">
        <DraftNotice />
        <Compose key={page + draft.id} />
      </main>
    )
  }

  return <OrganizationShell />
}
