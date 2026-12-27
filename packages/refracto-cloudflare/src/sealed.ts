const NONCE_BYTES = 12

/** Encrypts texts that the browser keeps. Only this server can read them, and only for the person they were sealed for. */
export function sealWith(secret: string, purpose: string) {
  const encode = (text: string) => new TextEncoder().encode(text)
  let key: Promise<CryptoKey> | undefined

  /** Another purpose gives another key, so one kind of text can't stand in for another. */
  async function deriveKey(): Promise<CryptoKey> {
    const source = await crypto.subtle.importKey("raw", encode(secret), "HKDF", false, ["deriveKey"])

    return crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encode(purpose) },
      source,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt", "encrypt"]
    )
  }

  const openKey = () => (key ??= deriveKey())

  return {
    async seal(text: string, personId: string): Promise<string> {
      const iv = crypto.getRandomValues(new Uint8Array(NONCE_BYTES))
      const rules = { name: "AES-GCM", iv, additionalData: encode(personId) }
      const sealed = await crypto.subtle.encrypt(rules, await openKey(), encode(text))

      return Buffer.concat([iv, new Uint8Array(sealed)]).toString("base64url")
    },
    /** Returns null for anything that wasn't sealed here, or was sealed for someone else. */
    async open(sealed: string, personId: string): Promise<string | null> {
      const bytes = Uint8Array.from(Buffer.from(sealed, "base64url"))
      const rules = { name: "AES-GCM", iv: bytes.slice(0, NONCE_BYTES), additionalData: encode(personId) }
      const text = await crypto.subtle.decrypt(rules, await openKey(), bytes.slice(NONCE_BYTES)).catch(() => null)

      return text && new TextDecoder().decode(text)
    }
  }
}
