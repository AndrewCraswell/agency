export interface PublishedImage {
  /** What `captureImageName` said when it was built. After any change to the image's files, it no longer matches. */
  builtFrom: string
  /** Ends in the image's digest, so nobody can ever get another image from this address. */
  address: string
}

/** The finished image in the registry. The workflow "Refracto image" publishes it and prints this. */
const PUBLISHED_IMAGE: PublishedImage | null = {
  builtFrom: "refracto-capture-linux:2d1b865f36a1984f",
  address:
    "ghcr.io/andrewcraswell/refracto-capture-linux@sha256:0fb674c3ad8855f32c13ebe65f48ff37df61afddb8508f379f26fa714e73e1af"
}

/** Returns the published image if it was made from the same files as an image with this name. */
export function findPublishedImage(
  ownName: string,
  published: PublishedImage | null = PUBLISHED_IMAGE
): PublishedImage | null {
  return published?.builtFrom === ownName ? published : null
}
