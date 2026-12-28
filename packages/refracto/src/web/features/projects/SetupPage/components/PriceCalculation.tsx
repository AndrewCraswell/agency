import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Body1Strong,
  Caption1,
  Link,
  Table,
  TableBody,
  TableHeader,
  TableHeaderCell,
  TableRow
} from "@fluentui/react-components"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useNow } from "../../../../shared/hooks/useNow.ts"
import { arePricesRecent, type Comparison, type Usage } from "../prices/estimatePrices.ts"
import { formatDollarRange } from "../prices/formatPrices.ts"
import { CHROMATIC_FREE_PLAN_URL, CHROMATIC_PRICES_READ_AT, CHROMATIC_PRICES_URL } from "../prices/prices.ts"
import { BillRows } from "./BillRows.tsx"
import { usePriceCalculationStyles } from "./PriceCalculation.styles.ts"

export interface PriceCalculationProps {
  usage: Usage
  comparison: Comparison
  /** Some of the projects with public code get Chromatic for free. */
  isPublic: boolean
}

const REFRACTO_PRICES_URL = "https://github.com/AndrewCraswell/agency/blob/main/packages/refracto/docs/pricing.md"
const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" })

/** Every step from the runs to the price, and what the same month costs at Chromatic. */
export function PriceCalculation({ usage, comparison, isPublic }: PriceCalculationProps) {
  const classes = usePriceCalculationStyles()
  const now = useNow()
  const [isOpen, setIsOpen] = useState(false)
  const { runs, stories, sizes, changed } = usage
  const { pictures, usual, all } = comparison
  const factors = [plural(runs, "run"), plural(stories, "story", "stories"), ...(sizes > 1 ? [`${sizes} sizes`] : [])]
  const isRecent = arePricesRecent(now.getTime())

  return (
    <Accordion collapsible className={classes.card} onToggle={(_, { openItems }) => setIsOpen(openItems.length > 0)}>
      <AccordionItem value="calculation">
        <AccordionHeader as="h3">
          <span className={classes.header}>
            {isRecent ? "The same on Chromatic" : "How it’s calculated"}
            {isRecent && !isOpen && (
              <span className={classes.amount}>
                <Body1Strong wrap={false}>{formatDollarRange(usual.chromatic.price, all.chromatic.price)}</Body1Strong>
                <Quiet isSmall>a month</Quiet>
              </span>
            )}
          </span>
        </AccordionHeader>
        <AccordionPanel className={classes.panel}>
          <Table size="small" aria-label="How the prices are calculated">
            <TableHeader>
              <TableRow>
                <TableHeaderCell className={classes.sum}>
                  <Caption1>{`${factors.join(" × ")} = ${plural(pictures, "picture")}`}</Caption1>
                </TableHeaderCell>
                <TableHeaderCell className={classes.numberHeader}>
                  <Caption1>{changed}% change</Caption1>
                </TableHeaderCell>
                <TableHeaderCell className={classes.numberHeader}>
                  <Caption1>All change</Caption1>
                </TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isRecent && (
                <BillRows
                  name="Chromatic"
                  rule="Unchanged ones count as a fifth"
                  bills={[usual.chromatic, all.chromatic]}
                />
              )}
              <BillRows name="Refracto" rule="Unchanged ones are free" bills={[usual.refracto, all.refracto]} />
            </TableBody>
          </Table>
          <span className={classes.sources}>
            <Caption1>
              <Link href={CHROMATIC_PRICES_URL} target="_blank" rel="noreferrer">
                Chromatic’s prices
              </Link>
              {isRecent && ` from ${DATE.format(new Date(CHROMATIC_PRICES_READ_AT))}`}
            </Caption1>
            {isPublic && (
              <Caption1>
                <Link href={CHROMATIC_FREE_PLAN_URL} target="_blank" rel="noreferrer">
                  Chromatic’s free plan for open source
                </Link>
              </Caption1>
            )}
            <Caption1>
              <Link href={REFRACTO_PRICES_URL} target="_blank" rel="noreferrer">
                Refracto’s prices
              </Link>
            </Caption1>
          </span>
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  )
}
