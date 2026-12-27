/** GitHub didn't answer in time, or not with what the sign-in needs. */
const GITHUB_IS_SILENT = new Set(["invalid_code", "unable_to_get_user_info"])

/** The page for someone whose sign-in failed. Its button leads to the page that they asked for, which signs them in. */
export function signInProblem({ searchParams, origin }: URL): Response {
  const [status, title, text] = GITHUB_IS_SILENT.has(searchParams.get("error") ?? "")
    ? [503, "GitHub isn’t answering", "We couldn’t finish signing you in."]
    : [400, "You’re not signed in yet", "Your sign-in with GitHub was interrupted."]

  const address = escapeHtml(findPage(searchParams.get("page"), origin))

  return new Response(
    `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title} - Refracto</title>
<link rel="icon" href="/comment/logo.svg">
<style>${STYLES}</style>
<header><img src="/comment/logo.svg" alt="" width="28" height="28">Refracto</header>
<main>
<h1>${title}</h1>
<p>${text}</p>
<a href="${address}">Try again</a>
</main>
</html>`,
    {
      status,
      headers: {
        "cache-control": "no-store",
        "content-security-policy":
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        "content-type": "text/html; charset=utf-8",
        "x-content-type-options": "nosniff"
      }
    }
  )
}

/** Where someone gets to after signing in. Anyone can write such a link, so it only leads to the dashboard's own pages. */
export function findPage(page: string | null, origin: string): string {
  const url = URL.parse(page ?? "/", origin)

  // The whole address, because a browser takes a path that starts with two slashes for another website.
  return url?.origin === origin ? url.href : origin
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")
}

/** The colors and sizes of the app, which only loads for people who are signed in. */
const STYLES = `
:root { color-scheme: light dark; --text: #242424; --quiet: #424242; --canvas: #fafafa; --blue: #a9d3f2; --lavender: #d2ccf8 }
body { display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; margin: 0; padding: 40px 24px; box-sizing: border-box; color: var(--text); font: 14px/20px "Segoe UI", "Segoe UI Web (West European)", system-ui, sans-serif; background: radial-gradient(55% 75% at 0% 0%, color-mix(in srgb, var(--blue) 62%, transparent), transparent 72%), radial-gradient(48% 70% at 100% 0%, color-mix(in srgb, var(--lavender) 70%, transparent), transparent 74%), var(--canvas) }
header { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600 }
main { display: grid; flex: 1; align-content: center; justify-items: center; text-align: center; padding-bottom: 68px }
h1 { margin: 0; font-size: 32px; line-height: 40px; font-weight: 600; text-wrap: balance }
p { margin: 12px 0 32px; color: var(--quiet); text-wrap: balance }
a { padding: 9px 20px; border-radius: 4px; color: #fff; background: #0f6cbd; font-size: 16px; line-height: 22px; font-weight: 600; text-decoration: none }
a:hover { background: #115ea3 }
a:active { background: #0c3b5e }
a:focus-visible { outline: 2px solid var(--text); outline-offset: 2px }
@media (prefers-color-scheme: dark) { :root { --text: #fff; --quiet: #d6d6d6; --canvas: #1f1f1f; --blue: #004377; --lavender: #3f3682 } a { background: #115ea3 } a:hover { background: #0f6cbd } }
`
