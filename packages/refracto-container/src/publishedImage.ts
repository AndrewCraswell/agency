export interface PublishedImage {
  /** What `captureImageName` said when it was built. After any change to the image's files, it no longer matches. */
  builtFrom: string
  /** Ends in the image's digest, so nobody can ever get another image from this address. */
  address: string
}

/** The finished image in the registry. The workflow "Refracto image" publishes it and prints this. */
const PUBLISHED_IMAGE: PublishedImage | null = {
  builtFrom: "refracto-capture:ff5dc2447842d374",
  address:
    "ghcr.io/andrewcraswell/refracto-capture@sha256:a943ded7edbdc590918d1876531922dff6ac7d8482510900fb9c43de8df71fc5"
}

/** Returns the published image if it was made from the same files as an image with this name. */
export function findPublishedImage(
  ownName: string,
  published: PublishedImage | null = PUBLISHED_IMAGE
): PublishedImage | null {
  return published?.builtFrom === ownName ? published : null
}
