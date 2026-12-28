/** Where anyone can get an address, so it says nothing about where someone works. */
const PUBLIC_DOMAINS: ReadonlySet<string> = new Set([
  "163.com",
  "aol.com",
  "fastmail.com",
  "gmail.com",
  "gmx.com",
  "gmx.de",
  "gmx.net",
  "googlemail.com",
  "hey.com",
  "hotmail.com",
  "icloud.com",
  "live.com",
  "mac.com",
  "mail.com",
  "me.com",
  "msn.com",
  "outlook.com",
  "proton.me",
  "protonmail.com",
  "qq.com",
  "web.de",
  "yahoo.com",
  "yandex.com",
  "zoho.com"
])

/** Those that have an ending for each country, such as `yahoo.co.uk`. */
const PUBLIC_IN_COUNTRIES = /^(?:gmx|hotmail|live|outlook|yahoo|yandex)\.(?:com?\.)?[a-z]{2}$/

const DOMAIN = /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d-]{2,}$/

export type TypedDomain = { domain: string; problem: null } | { domain: null; problem: string }

/** Reads the domain in what someone typed, which can also be an email address or a link. */
export function readDomain(text: string): TypedDomain {
  const domain = hostOf(text.trim().split("@").at(-1) ?? "")

  if (!DOMAIN.test(domain) || /^[\d.]+$/.test(domain)) {
    return { domain: null, problem: "Enter a domain, such as contoso.com." }
  }

  return PUBLIC_DOMAINS.has(domain) || PUBLIC_IN_COUNTRIES.test(domain)
    ? { domain: null, problem: `Anyone can have a ${domain} address. Use your organization’s own.` }
    : { domain, problem: null }
}

function hostOf(text: string): string {
  const url = `https://${text.replace(/^https?:\/\//i, "")}`

  return URL.canParse(url) ? new URL(url).hostname : ""
}
