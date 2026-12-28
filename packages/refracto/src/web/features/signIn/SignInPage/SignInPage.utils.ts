/** Where someone gets to after signing in. Anyone can write such a link, so it only leads to pages of this website. */
export function findPage(page: string, origin: string): string {
  const url = URL.canParse(page, origin) ? new URL(page, origin) : null

  // The whole address, because a browser takes a path that starts with two slashes for another website.
  return url?.origin === origin ? url.href : `${origin}/`
}
