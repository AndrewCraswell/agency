import { z } from "zod"
import { siteBrand, publicSite } from "../../domain/siteBrand.ts"
import type { Bindings } from "./auth.server"

const optional = z.string().nullish()
const logo = z.union([z.string(), z.object({ url: optional }).transform((item) => item.url)]).nullish()

const response = z.object({
  data: z.object({
    markdown: optional,
    metadata: z.object({ title: optional, description: optional }).nullish(),
    branding: z
      .object({
        colors: z.record(z.string(), z.string().catch("")).nullish(),
        personality: z.object({ tone: optional, archetype: optional }).nullish(),
        logo,
        images: z.object({ logo, favicon: optional }).nullish()
      })
      .nullish()
  })
})

function hex(value: string | undefined) {
  if (!value) {
    return
  }

  const color = value.trim().toLowerCase()

  if (/^#[0-9a-f]{6}$/.test(color)) {
    return color
  }

  if (/^#[0-9a-f]{3}$/.test(color)) {
    return (
      "#" +
      color
        .slice(1)
        .split("")
        .map((s) => s + s)
        .join("")
    )
  }

  const rgb = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/.exec(color)?.slice(1).map(Number)

  if (rgb?.every((n) => n <= 255)) {
    return "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join("")
  }
}

function extractBrand({ data }: z.infer<typeof response>, origin: string) {
  const brand = data.branding
  const palette = brand?.colors ?? {}
  const colors = new Set<string>()

  for (const value of [
    palette.primary,
    palette.secondary,
    palette.accent,
    palette.background,
    palette.textPrimary,
    ...Object.values(palette)
  ]) {
    const color = hex(value)

    if (color) {
      colors.add(color)
    }
  }

  let logoUrl: string | undefined

  for (const path of [brand?.images?.logo, brand?.logo, brand?.images?.favicon]) {
    if (!path || !URL.canParse(path, origin)) {
      continue
    }

    const url = publicSite(new URL(path, origin).href)

    if (url?.origin === origin) {
      logoUrl = url.href
      break
    }
  }

  const tones = [
    ...new Set(
      [brand?.personality?.tone, brand?.personality?.archetype]
        .flatMap((s) => s?.split(/[,;/]/) ?? [])
        .flatMap((s) => (s.trim() && s.trim().length <= 40 ? [s.trim()] : []))
    )
  ].slice(0, 6)

  const text = (data.markdown ?? "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#*_`]/g, "")
    .trim()
    .slice(0, 3000)

  const sample =
    data.metadata?.description?.trim() ||
    text
      .split("\n")
      .find((s) => s.length >= 35)
      ?.trim()

  const voice = [tones.length ? "Use a " + tones.join(", ").toLowerCase() + " voice." : "", sample?.slice(0, 500)]
    .filter(Boolean)
    .join(" ")

  const title = data.metadata?.title || ""

  if (!voice && !text && !logoUrl && !colors.size) {
    throw new Error("No brand details")
  }

  return siteBrand.parse({ title, text, voice, tones, logo: logoUrl, colors: [...colors].slice(0, 6) })
}

export async function readSite(request: Request, env: Bindings) {
  const parsed = z.object({ url: z.string().max(250) }).safeParse(await request.json().catch(() => null))
  const site = parsed.success && publicSite(parsed.data.url)

  if (!site) {
    return Response.json({ error: "Enter a public HTTPS site." }, { status: 400 })
  }

  try {
    if (env.simulation) {
      return Response.json(
        siteBrand.parse({
          title: site.hostname,
          text: "A local preview of " + site.hostname,
          voice: "",
          tones: [],
          colors: ["#006b5b"]
        })
      )
    }

    const r = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: { Authorization: "Bearer " + env.FIRECRAWL_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ url: site.origin, formats: ["markdown", "branding"], onlyMainContent: true })
    })

    if (!r.ok) {
      throw new Error()
    }

    return Response.json(extractBrand(response.parse(await r.json()), site.origin))
  } catch {
    return Response.json(
      { error: "Unable to read this website. Enter the brand details yourself or try again." },
      { status: 502 }
    )
  }
}
