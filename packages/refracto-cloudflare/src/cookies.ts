/** The value of one of the browser's cookies, or an empty text. */
export function readCookie({ headers }: Request, name: string): string {
  const cookies = headers.get("cookie")?.split("; ") ?? []

  return cookies.find((cookie) => cookie.startsWith(`${name}=`))?.slice(name.length + 1) ?? ""
}

interface CookieOptions {
  seconds: number
  path?: string
}

/** A cookie that only the server can read. Another website's requests don't send it along, but its links do. */
export function writeCookie(name: string, value: string, { seconds, path = "/" }: CookieOptions): string {
  return `${name}=${value}; Path=${path}; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`
}
