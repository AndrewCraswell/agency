import { type Identity } from "../domain/identity"
import { imageLimit } from "../domain/media"
import { siteBrand } from "../domain/siteBrand"
import { postJson, readJson } from "./httpClient"
import { scopeHeaders } from "./scope"

export async function importBrand(site: string, session?: Identity) {
  const url = site.includes("://") ? site : "https://" + site

  return siteBrand.parse(await readJson(await postJson("/api/site", { url }, scopeHeaders(session))))
}

export async function readLogo(url: string) {
  const res = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal: AbortSignal.timeout(12000)
  })

  if (!res.ok || Number(res.headers.get("content-length")) > imageLimit) {
    throw new Error()
  }

  const blob = await res.blob()

  if (!blob.type.startsWith("image/")) {
    throw new Error()
  }

  const file = new File([blob], "Brand logo." + blob.type.slice(6), { type: blob.type })

  return file
}
