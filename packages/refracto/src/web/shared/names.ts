export interface JoinNamesOptions {
  /** How many names to say before the rest becomes a number. One more than that still fits. */
  most?: number
  /** What to call the rest. */
  rest?: string
}

/** Lists names the way people say them, such as "Button, Card and Dialog" or "Button, Card and 12 others". */
export function joinNames(names: readonly string[], { most = 2, rest = "others" }: JoinNamesOptions = {}): string {
  const isLong = names.length > most + 1
  const shown = isLong ? names.slice(0, most) : names.slice(0, -1)
  const last = isLong ? `${names.length - most} ${rest}` : (names.at(-1) ?? "")

  return shown.length > 0 ? `${shown.join(", ")} and ${last}` : last
}

export function firstNameOf(name: string): string {
  return name.split(" ")[0] ?? name
}
