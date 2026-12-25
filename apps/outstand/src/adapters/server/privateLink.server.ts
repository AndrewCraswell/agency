type Purpose = "connection-portal" | "report" | "guest"

// Reconstruct the same private link without persisting the bearer token.
async function signingKey(secret: string) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify"
  ])
}

export function privateLink(purpose: Purpose) {
  function payload(id: string) {
    return new TextEncoder().encode("outstand:" + purpose + ":" + id)
  }

  async function link(origin: string, secret: string, id: string) {
    const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), payload(id))
    const tag = Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("")

    return origin + (purpose === "connection-portal" ? "/connect#" : "/" + purpose + "#") + id + "." + tag
  }

  async function verify(value: string, secret: string) {
    const match = /^([a-f0-9-]{36})\.([0-9a-f]{64})$/.exec(value)

    if (!match) {
      return
    }

    const [, id, tag] = match
    const signature = Uint8Array.from(tag.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))

    if (await crypto.subtle.verify("HMAC", await signingKey(secret), signature, payload(id))) {
      return id
    }
  }

  return { link, verify }
}
