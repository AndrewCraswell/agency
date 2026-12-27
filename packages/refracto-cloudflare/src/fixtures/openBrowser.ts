/** Keeps cookies between requests, as a browser does. */
export function openBrowser(address: string) {
  const cookies = new Map<string, string>()

  const toRequest = (path: string, init: RequestInit = {}) =>
    new Request(new URL(path, address), {
      ...init,
      headers: {
        ...Object.fromEntries(new Headers(init.headers)),
        cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ")
      }
    })

  return {
    cookies,
    toRequest,
    /** As the app's own code sends it. */
    toPost: (path: string, body: Readonly<Record<string, string>> = {}, origin = address) =>
      toRequest(path, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify(body)
      }),
    keepCookies(this: void, response: Response) {
      for (const cookie of response.headers.getSetCookie()) {
        const [pair = ""] = cookie.split(";")
        const [name = "", ...value] = pair.split("=")

        if (/max-age=0/i.test(cookie)) {
          cookies.delete(name)
        } else {
          cookies.set(name, value.join("="))
        }
      }

      return response
    }
  }
}
