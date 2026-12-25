import { Badge } from "@buildkitgg/shadcn/badge"
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@buildkitgg/shadcn/table"
import type { DeliverySnapshot } from "../domain/model"

type DeliverySummaryProps = { results: DeliverySnapshot | undefined }

function deliveryMessage(results?: DeliverySnapshot) {
  if (!results) {
    return "Delivery figures were not recorded for this report."
  }

  const { published, planned } = results

  if (!planned) {
    return "No posts were planned for this period."
  }

  if (published === planned) {
    return planned === 1 ? "The planned post went live." : "All " + planned + " planned posts went live."
  }

  return published + " of " + planned + " planned posts went live."
}

export function DeliverySummary({ results }: DeliverySummaryProps) {
  const articles = results?.rows.find((r) => r.name === "Blog article" || r.name === "Blog articles")

  return (
    <>
      <h1 className="font-serif text-[44px] leading-[48px] font-medium mb-8">What we delivered</h1>
      <p className="max-w-[820px] text-lg leading-6 min-h-[52px]">
        {deliveryMessage(results)}
        {articles &&
          articles.pending > 0 &&
          (articles.published === 1 && articles.goal === 2 && articles.pending === 1
            ? " We published one of the two planned articles. The second article is with you for review."
            : " We published " +
              articles.published +
              " of " +
              articles.goal +
              " planned articles. " +
              articles.pending +
              (articles.pending === 1 ? " article is" : " articles are") +
              " awaiting review.")}
      </p>
      {results?.rows.length ? (
        <Table className="border-t table-fixed min-w-[580px] [&_th]:px-1 [&_td]:px-1 [&_td]:py-1.5">
          <colgroup>
            <col className="w-[34.8%]" />
            <col className="w-[17.8%]" />
            <col className="w-[25.5%]" />
            <col />
          </colgroup>
          <TableHeader>
            <TableRow>
              {["Commitment", "Goal", "Published", "Result"].map((label) => (
                <TableHead className="h-[59px]" key={label}>
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.rows.map(({ name, published, pending, goal }) => (
              <TableRow key={name}>
                <TableCell className={results.rows.length > 4 ? "h-[39px] font-semibold" : "h-[59px] font-semibold"}>
                  {name}
                </TableCell>
                <TableCell>{goal}</TableCell>
                <TableCell className="font-semibold">{published}</TableCell>
                <TableCell>
                  <Badge
                    variant="secondary"
                    className={
                      published >= goal
                        ? "w-[119px] h-[25px] rounded-md bg-[#e6f6ed] text-[#006e53] dark:bg-secondary dark:text-secondary-foreground"
                        : "w-[119px] h-[25px] rounded-md bg-[#fff2d9] text-amber-900"
                    }
                  >
                    {deliveryLabel(published, goal, pending)}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </>
  )
}

function deliveryLabel(published: number, goal: number, pending: number) {
  if (published === goal) {
    return "Met"
  }

  if (published > goal) {
    return published - goal + " extra"
  }

  if (pending) {
    return pending + " in review"
  }

  return goal - published + " remaining"
}
