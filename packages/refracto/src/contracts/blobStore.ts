/** Addresses each picture by the SHA-256 of its original PNG. */
export interface BlobStore {
  name: string
  /** A fresh project inventory. Null asks the caller to check individual keys instead. */
  inventory?(this: void, hashes?: readonly string[]): Promise<((hash: string) => boolean) | null>
  /** The publisher reads from this same store, so parts need only carry references. */
  sharedWithPublisher?: boolean
  /** Whether a named image is still present, without reading its bytes. */
  has?(hash: string): Promise<boolean>
  /** With `length`, a store may return only that many bytes from the start. */
  read(hash: string, length?: number): Promise<Uint8Array | null>
  /**
   * Writing the same hash twice is safe. It should also be cheap, because every run writes the images of its unchanged
   * stories, to bring back the ones that are missing.
   */
  write(hash: string, bytes: Uint8Array): Promise<void>
  /** Trusted stores can replace a PNG with a lossless encoding under its original hash. */
  promote?(
    this: void,
    hash: string,
    encode: (png: Uint8Array) => Promise<Uint8Array>,
    source?: Uint8Array
  ): Promise<void>
  /** Small WebP copies for lists. Without them, lists show the images themselves. */
  previews?: PreviewStore
}

/** Stores the small copy of an image under the hash of that image. */
export type PreviewStore = Pick<BlobStore, "read" | "write">

export type ImageStore = BlobStore & Required<Pick<BlobStore, "has" | "previews">>
