export interface PublishedImage {
  /** What `captureImageName` said when it was built. After any change to the image's files, it no longer matches. */
  builtFrom: string
  /** Ends in the image's digest, so nobody can ever get another image from this address. */
  address: string
}

/** The finished image in the registry. The workflow "Refracto image" publishes it and prints this. */
const PUBLISHED_IMAGE: PublishedImage | null = null

/** Returns the published image if it was made from the same files as an image with this name. */
export function findPublishedImage(
  ownName: string,
  published: PublishedImage | null = PUBLISHED_IMAGE
): PublishedImage | null {
  return published?.builtFrom === ownName ? published : null
}
