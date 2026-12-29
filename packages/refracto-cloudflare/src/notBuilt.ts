import { remainingFeatures, type RemainingFeature } from "@better-apps/refracto/review/notImplemented"

/** The app says that something isn't there yet, instead of that it failed. */
export const notBuilt = (feature: RemainingFeature) =>
  Response.json({ message: remainingFeatures[feature], code: "notBuilt", feature }, { status: 501 })
