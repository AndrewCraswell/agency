import { Dropdown, Option } from "@fluentui/react-components"
import { useWaitingForYouStyles } from "./WaitingForYou.styles.ts"
import { WAITING_ORDERS, type WaitingOrder } from "./WaitingForYou.utils.ts"

export interface WaitingOrderMenuProps {
  order: WaitingOrder
  onChange: (order: WaitingOrder) => void
}

const LABELS: Record<WaitingOrder, string> = {
  quickest: "Quickest first",
  newest: "Newest first",
  oldest: "Oldest first"
}

export function WaitingOrderMenu({ order, onChange }: WaitingOrderMenuProps) {
  const classes = useWaitingForYouStyles()

  return (
    <Dropdown
      aria-label="Order"
      appearance="filled-lighter"
      value={LABELS[order]}
      selectedOptions={[order]}
      className={classes.order}
      onOptionSelect={(_, { optionValue }) =>
        onChange(WAITING_ORDERS.find((candidate) => candidate === optionValue) ?? order)
      }
    >
      {WAITING_ORDERS.map((candidate) => (
        <Option key={candidate} value={candidate}>
          {LABELS[candidate]}
        </Option>
      ))}
    </Dropdown>
  )
}
