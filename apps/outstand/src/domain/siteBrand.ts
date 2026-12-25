import { z } from "zod"

export const siteBrand = z.object({
  title: z.string(),
  text: z.string(),
  voice: z.string(),
  tones: z.array(z.string()).max(6),
  colors: z.array(z.string().regex(/^#[\da-f]{6}$/i)).max(6),
  logo: z.url({ protocol: /^https$/ }).optional()
})

export type SiteBrand = z.infer<typeof siteBrand>

export function publicSite(raw: string) {
  try {
    const url = new URL(raw)

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname) ||
      /\.(localhost|local|internal|home|arpa)$/.test(url.hostname)
    ) {
      return
    }

    return url
  } catch {
    return
  }
}
