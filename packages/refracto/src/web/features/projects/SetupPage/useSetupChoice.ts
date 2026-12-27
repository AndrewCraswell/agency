import { createParser, parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs"

export const CAPTURE_PLACES = ["refracto", "github", "own"] as const
export const CLOUDS = ["azure", "cloudflare", "aws"] as const

export type CapturePlace = (typeof CAPTURE_PLACES)[number]

export type Cloud = (typeof CLOUDS)[number]

/** Keeps a web address in the page's own. The router would turn its "//" into "/". */
const parseAsWebAddress = createParser({ parse: decodeURIComponent, serialize: encodeURIComponent })

const params = {
  on: parseAsStringLiteral(CAPTURE_PLACES).withDefault("refracto"),
  cloud: parseAsStringLiteral(CLOUDS).withDefault("cloudflare"),
  /** Where someone's own machines answer. */
  address: parseAsWebAddress.withDefault(""),
  /** Without it, the page moves on to the first run once there is one. */
  file: parseAsStringLiteral(["open"]),
  // The numbers that someone changed in the estimate.
  runs: parseAsInteger,
  stories: parseAsInteger,
  sizes: parseAsInteger,
  changed: parseAsInteger
}

/** What someone chose for the pictures. It lives in the address, so a colleague with the link sees the same. */
export function useSetupChoice() {
  const [{ on, cloud, address, file, ...usage }, setParams] = useQueryStates(params)

  return {
    place: on,
    cloud,
    address,
    changedUsage: usage,
    keepsFileOpen: file === "open",
    choosePlace: (next: CapturePlace) => setParams({ on: next }),
    chooseCloud: (next: Cloud) => setParams({ cloud: next }),
    setAddress: (next: string) => setParams({ address: next || null }),
    setUsage: (next: { runs: number; stories: number; sizes: number; changed: number }) => setParams(next)
  }
}
