export interface PublishedImage {
  /** What `captureImageName` said when it was built. After any change to the image's files, it no longer matches. */
  builtFrom: string
  /** Ends in the image's digest, so nobody can ever get another image from this address. */
  address: string
}

/** The finished image in the registry. The workflow "Refracto image" publishes it and prints this. */
const PUBLISHED_IMAGE: PublishedImage | null = {
  builtFrom: "refracto-capture-linux:1f881ebba483ca39",
  address:
    "ghcr.io/andrewcraswell/refracto-capture-linux@sha256:eea522864c6db6af701a451f2818cd69c4ad87c959a188d6ec45bdf73279965b"
}

/** Returns the published image if it was made from the same files as an image with this name. */
export function findPublishedImage(
  ownName: string,
  published: PublishedImage | null = PUBLISHED_IMAGE
): PublishedImage | null {
  return published?.builtFrom === ownName ? published : null
}
