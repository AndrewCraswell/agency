import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { Download, Printer, ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react"
import { clientCopy } from "../domain/clientCopy"
import { canManage } from "../domain/identity"
import { reportSetting } from "../domain/reportSettings"
import { useReportDownload } from "./DownloadReport"
import { reportRoute } from "./reportRoute"
import { useReportContext } from "./useReportContext"

export function ReportToolbar() {
  const { report, data, account, id, go } = useReportContext()

  const { onDownload, pending, error } = useReportDownload(() => clientCopy(data, report))
  const delivery = id === "09.18"
  const editorial = id === "09.14"
  const highlights = id === "09.11"
  const summary = reportRoute(data, report.id)
  const canEdit = !report.sentAt
  const backToEditor = (editorial || delivery) && canEdit
  const returnTo = backToEditor ? "09.09" : "09.07"
  const returnLabel = backToEditor ? "Edit report" : "All reports"

  const pages = new Map([
    ["09.18", "Delivery detail"],
    ["09.14", "1 of 1"],
    ["09.11", "2 of 2"]
  ])

  const showDelivery = data.preferences[reportSetting(report.id, "deliveryNotes")] !== "off"

  return (
    <header className="max-w-[1060px] mx-auto min-h-[86px] py-3 flex flex-wrap items-center gap-4 lg:relative print:hidden">
      <Button
        variant="outline"
        className={backToEditor ? "w-40" : "w-[116px]"}
        onClick={() => go(highlights ? summary : returnTo)}
      >
        <ChevronLeft />
        {highlights ? "Previous" : returnLabel}
      </Button>
      <strong className="lg:absolute lg:left-1/2 lg:-translate-x-1/2">{pages.get(id) ?? "1 of 2"}</strong>
      <div className="grow" />
      {!delivery && !editorial && (
        <Button variant="outline" className="w-[120px]" onClick={() => go(highlights ? "09.07" : "09.11")}>
          <ChevronRight />
          {highlights ? "Done" : "Next"}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Report actions" />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => window.print()}>
            <Printer />
            Print report
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => go("09.07")}>All reports</DropdownMenuItem>
          {id !== summary && <DropdownMenuItem onClick={() => go(summary)}>Summary</DropdownMenuItem>}
          {!highlights && <DropdownMenuItem onClick={() => go("09.11")}>Highlights</DropdownMenuItem>}
          {!delivery && showDelivery && <DropdownMenuItem onClick={() => go("09.18")}>Delivery</DropdownMenuItem>}
          {canEdit && (
            <>
              <DropdownMenuItem onClick={() => go("09.09")}>Edit report</DropdownMenuItem>
              <DropdownMenuItem onClick={() => go("09.13")}>Options</DropdownMenuItem>
            </>
          )}
          {canManage(account.session) && (
            <>
              <DropdownMenuItem onClick={() => go("09.12")}>
                {canEdit ? "Delivery preferences" : "Share report"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => go("09.15")}>Delivery history</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <p role="alert" className="text-destructive">
          Couldn’t download. Try printing instead.
        </p>
      )}
      <Button className="w-[196px] bg-[#143832] text-white" disabled={pending} onClick={onDownload}>
        <Download />
        {pending ? "Preparing PDF…" : "Download PDF"}
      </Button>
    </header>
  )
}
