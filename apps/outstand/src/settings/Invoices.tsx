import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@buildkitgg/shadcn/table"
import { Download, ReceiptText } from "lucide-react"
import { useOrganization } from "../context"
import { download } from "../print"
import { formatDate, money } from "./billingPreview"

type Invoice = { date: string; cents: number }

type InvoicesProps = { items: Invoice[]; recent?: boolean }

function exportSamples(invoices: Invoice[]) {
  const rows = invoices.map((item) => [item.date, (item.cents / 100).toFixed(2), "Paid"].join(","))
  download("example-invoices.csv", ["Example date,Amount (USD),Status", ...rows].join("\r\n"), "text/csv")
}

export function Invoices({ items, recent }: InvoicesProps) {
  const { go } = useOrganization()
  const invoices = recent ? items.slice(0, 1) : items

  return (
    <section className="space-y-[30px]">
      <div className="flex flex-wrap gap-3 justify-between items-end">
        <h2>{recent ? "Recent invoices" : "Invoices"}</h2>
        {recent ? (
          <Button variant="outline" className="w-60 text-[13px]" onClick={() => go("14.01")}>
            <ReceiptText />
            <span className="grow">View invoice history</span>
          </Button>
        ) : (
          <Button
            variant="outline"
            className="w-60 text-[13px]"
            disabled={!items.length}
            onClick={() => exportSamples(items)}
          >
            <Download />
            <span className="grow">Download all invoices</span>
          </Button>
        )}
      </div>
      <Table>
        <TableHeader className="bg-muted [&_th]:h-11 [&_th]:text-[13px] [&_th]:text-muted-foreground [&_th]:font-medium">
          <TableRow>
            <TableHead className="w-[31%]">{recent ? "Date" : "Invoice"}</TableHead>
            <TableHead className="w-[24.5%]">Total</TableHead>
            {!recent && <TableHead className="w-[20%]">Status</TableHead>}
            <TableHead>
              <span className="sr-only">Download</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((item) => (
            <TableRow key={item.date} className="h-[65px]">
              <TableCell className="font-medium">{formatDate(item.date)}</TableCell>
              <TableCell>{money(item.cents)}</TableCell>
              {!recent && (
                <TableCell>
                  <Badge variant="secondary" className="rounded-md h-[25px]">
                    Paid
                  </Badge>
                </TableCell>
              )}
              <TableCell>
                <Button
                  variant={recent ? "link" : "outline"}
                  className="w-[156px] text-[13px] px-2"
                  aria-label={"Download example invoice for " + formatDate(item.date)}
                  onClick={() => exportSamples([item])}
                >
                  {!recent && <Download />}
                  <span className="grow">{recent ? "Download CSV" : "Download"}</span>
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {!invoices.length && (
            <TableRow>
              <TableCell colSpan={recent ? 3 : 4} className="py-7">
                Connect billing to see invoice history.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  )
}
