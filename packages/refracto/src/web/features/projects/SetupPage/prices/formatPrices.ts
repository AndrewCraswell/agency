export function formatDollars(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`
}

/** Such as "$179–399", or only "$99" when both are the same. */
export function formatDollarRange(low: number, high: number): string {
  return low === high ? formatDollars(low) : `${formatDollars(low)}–${high.toLocaleString("en-US")}`
}
