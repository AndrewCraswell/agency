/** Shows a share from 0 to 1 as a percentage. A tiny one still shows that there is something. */
export function formatShare(share: number): string {
  const percent = share * 100

  return percent < 0.01 ? "under 0.01%" : `${percent.toFixed(2)}%`
}
