/**
 * Leads to an entry in the database, but not back to the text. It takes the server's secret, so nobody can find a short text by
 * trying all of them.
 */
export type Fingerprint = (purpose: string, text: string) => Promise<string>

export function fingerprintWith(secret: string): Fingerprint {
  const encode = (text: string) => new TextEncoder().encode(text)
  let key: Promise<CryptoKey> | undefined

  return async (purpose, text) => {
    key ??= crypto.subtle.importKey("raw", encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])

    return Buffer.from(await crypto.subtle.sign("HMAC", await key, encode(`${purpose}\n${text}`))).toString("base64url")
  }
}
