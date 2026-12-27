import { Body1, Body1Strong, TableCell, TableRow } from "@fluentui/react-components"
import { uniq } from "es-toolkit"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import type { Bill } from "../prices/estimatePrices.ts"
import { formatDollars } from "../prices/formatPrices.ts"
import { usePriceCalculationStyles } from "./PriceCalculation.styles.ts"

export interface BillRowsProps {
  name: string
  /** How unchanged pictures count. */
  rule: string
  /** The usual month, and one where everything changes. */
  bills: readonly [Bill, Bill]
}

/** The steps from the pictures to the price, for one provider. */
export function BillRows({ name, rule, bills }: BillRowsProps) {
  const classes = usePriceCalculationStyles()
  const limits = uniq(bills.map(({ plan }) => plan.pictures)).map((count) => count.toLocaleString("en-US"))
  const extraPrice = bills.find(({ extra }) => extra > 0)?.plan.extraPicture ?? null

  const rows = [
    {
      title: "Pictures that count",
      text: rule,
      values: bills.map(({ counted }) => counted.toLocaleString("en-US"))
    },
    { title: "Plan", text: `Includes ${limits.join(" or ")}`, values: bills.map(({ plan }) => plan.name) },
    ...(extraPrice === null
      ? []
      : [
          {
            title: "Pictures above the plan",
            text: `$${extraPrice} each`,
            values: bills.map(({ extra }) => extra.toLocaleString("en-US"))
          }
        ])
  ]

  return (
    <>
      <TableRow>
        <TableCell colSpan={3} className={classes.provider}>
          <Body1Strong>{name}</Body1Strong>
        </TableCell>
      </TableRow>
      {rows.map(({ title, text, values: [usual, all] }) => (
        <TableRow key={title}>
          <TableCell>
            <span className={classes.label}>
              <Body1>{title}</Body1>
              <Quiet isSmall>{text}</Quiet>
            </span>
          </TableCell>
          <TableCell className={classes.number}>{usual}</TableCell>
          <TableCell className={classes.number}>{all}</TableCell>
        </TableRow>
      ))}
      <TableRow>
        <TableCell>
          <Body1Strong>A month</Body1Strong>
        </TableCell>
        <TableCell className={classes.number}>
          <Body1Strong>{formatDollars(bills[0].price)}</Body1Strong>
        </TableCell>
        <TableCell className={classes.number}>
          <Body1Strong>{formatDollars(bills[1].price)}</Body1Strong>
        </TableCell>
      </TableRow>
    </>
  )
}
