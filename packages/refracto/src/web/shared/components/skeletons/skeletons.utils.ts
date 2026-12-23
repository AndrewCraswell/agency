/** Lets a loading list fade out toward its end. */
export function fadeOut(index: number, count: number): number {
  return 1 - (index / count) * 0.75
}

/** Repeats a few widths, so that loading text looks like text. */
export function pickWidth(widths: readonly number[], index: number): string {
  return `${widths[index % widths.length]}%`
}

export function range(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index)
}
