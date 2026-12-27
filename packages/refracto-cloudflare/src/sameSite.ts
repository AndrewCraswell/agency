/** Browsers send another site's address with its requests, and don't let it send JSON without asking first. */
export function isSameSite({ headers, url }: Request): boolean {
  return headers.get("origin") === new URL(url).origin && headers.get("content-type") === "application/json"
}

export function refuse(status: number, message: string): Response {
  return Response.json({ message }, { status })
}
