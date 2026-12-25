import { z } from "zod"

/** Publisher chamber/code, never a committee-name inference. */
export function washingtonCommitteeIdentifiers<Input>(input: Input, chamber: string | null) {
  const links = z.array(z.object({ url: z.string() }).passthrough()).safeParse(input)

  if (!links.success) {
    return {}
  }

  const result: Record<string, string> = {}

  for (const { url } of links.data) {
    let parsed: URL

    try {
      parsed = new URL(url)
    } catch {
      continue
    }

    const match =
      /^\/about-the-legislature\/committees\/(house-of-representatives|house|senate|joint)\/([a-z0-9]+)\/?$/.exec(
        parsed.pathname
      ) ?? /^\/(House|Senate)\/Committees\/([A-Z0-9]+)\/?$/.exec(parsed.pathname)

    const sourceAgency = match?.[1]?.toLowerCase()

    // Joint committees can be hosted as legislative agencies; the retained roster supplies the chamber.
    const jointMatch =
      /^\/about-the-legislature\/legislative-agencies\/([a-z0-9]+)\/?$/.exec(parsed.pathname) ??
      /^\/([A-Za-z0-9]+)\/Pages\/default\.aspx$/.exec(parsed.pathname)

    const sourceChamber = sourceAgency?.startsWith("house")
      ? "house"
      : (sourceAgency ?? (jointMatch ? "joint" : undefined))

    const code = match?.[2] ?? jointMatch?.[1]
    let expectedChamber

    if (sourceChamber === "house") {
      expectedChamber = "lower"
    } else if (sourceChamber === "senate") {
      expectedChamber = "upper"
    } else {
      expectedChamber = "legislature"
    }

    if (
      parsed.origin !== "https://leg.wa.gov" ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !code ||
      chamber !== expectedChamber
    ) {
      continue
    }

    result[`waCommittee:${sourceChamber}:${code.toUpperCase()}`] = url
  }

  return result
}

/** Exact publisher URLs bind a source organization to a session/code, not a name match. */
export function alaskaCommitteeIdentifiers<Input>(input: Input, chamber: string | null) {
  const links = z.array(z.object({ url: z.string() }).passthrough()).safeParse(input)

  if (!links.success) {
    return {}
  }

  const result: Record<string, string> = {}

  for (const { url } of links.data) {
    let parsed: URL

    try {
      parsed = new URL(url)
    } catch {
      continue
    }

    const session = /^\/basis\/Committee\/Details\/([1-9][0-9]*)$/.exec(parsed.pathname)?.[1]
    const code = parsed.searchParams.get("code")

    if (
      parsed.origin !== "https://www.akleg.gov" ||
      parsed.username ||
      parsed.password ||
      parsed.hash ||
      !session ||
      !code ||
      !/^[HSJ][A-Z0-9&]+$/.test(code) ||
      parsed.searchParams.size !== 1 ||
      (chamber === "upper" && !code.startsWith("S")) ||
      (chamber === "lower" && !code.startsWith("H")) ||
      !["upper", "lower", "legislature"].includes(chamber ?? "")
    ) {
      continue
    }

    result[`akCommittee:${session}:${code}`] = url
  }

  return result
}

/** NC committee type and numeric ID are explicit in the publisher URL; names are never identity evidence. */
export function northCarolinaCommitteeIdentifiers<Input>(input: Input) {
  const links = z.array(z.object({ url: z.string() }).passthrough()).safeParse(input)

  if (!links.success) {
    return {}
  }

  const result: Record<string, string> = {}

  for (const { url } of links.data) {
    let parsed: URL

    try {
      parsed = new URL(url)
    } catch {
      continue
    }

    const match =
      /^\/Committees\/CommitteeInfo\/(HouseSelect|HouseStanding|NonStanding|Senate%20Standing|SenateSelect|SenateStanding)\/([1-9][0-9]*)$/.exec(
        parsed.pathname
      )

    if (
      parsed.origin !== "https://www.ncleg.gov" ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !match
    ) {
      continue
    }

    result[`ncCommittee:${match[1]}:${match[2]}`] = url
  }

  return result
}
