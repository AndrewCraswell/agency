/** A link can carry any address, so only one of this website counts. */
export function findPage(page: string, origin: string): string {
  const url = URL.canParse(page, origin) ? new URL(page, origin) : null

  return url?.origin === origin ? `${url.pathname}${url.search}${url.hash}` : "/"
}

/** Such as "0:42". */
export function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}
