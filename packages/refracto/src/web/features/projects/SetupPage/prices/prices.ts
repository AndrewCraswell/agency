export interface Plan {
  name: string
  /** For one month, in dollars. */
  price: number
  /** How many pictures a month it covers. */
  pictures: number
  /** What each picture above that costs. Null when there are none above it. */
  extraPicture: number | null
}

export interface PriceList {
  plans: readonly Plan[]
  /** How much of a picture an unchanged one counts as. */
  unchangedCountsAs: number
}

/** The planned prices from docs/pricing.md. The two have to say the same. */
export const REFRACTO: PriceList = {
  plans: [
    { name: "Team", price: 99, pictures: 100_000, extraPicture: 0.001 },
    { name: "Organization", price: 499, pictures: 1_000_000, extraPicture: 0.001 },
    // Paid by the year, with $24,000.
    { name: "Enterprise", price: 2000, pictures: 4_000_000, extraPicture: 0.001 }
  ],
  unchangedCountsAs: 0
}

/** Chromatic's own page of prices. Whoever reads it again also changes the date. */
export const CHROMATIC: PriceList = {
  plans: [
    { name: "Free", price: 0, pictures: 5000, extraPicture: null },
    { name: "Starter", price: 179, pictures: 35_000, extraPicture: 0.008 },
    { name: "Pro", price: 399, pictures: 85_000, extraPicture: 0.008 }
  ],
  unchangedCountsAs: 0.2
}

export const CHROMATIC_PRICES_URL = "https://www.chromatic.com/pricing"

/** Public code isn't enough for it. It is for design systems and component libraries of a certain size, which have to ask. */
export const CHROMATIC_FREE_PLAN_URL = "https://www.chromatic.com/docs/open-source"

export const CHROMATIC_PRICES_READ_AT = "2026-12-26"

/** After this, nobody can say whether the prices still hold, so the app only links to them. */
export const PRICES_LAST_DAYS = 90
