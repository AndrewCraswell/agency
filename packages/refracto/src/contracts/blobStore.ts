/** Stores immutable bytes under their SHA-256 hash. */
export interface BlobStore {
  name: string
  /** With `length`, a store may return only that many bytes from the start. */
  read(hash: string, length?: number): Promise<Uint8Array | null>
  /**
   * Writing the same hash twice is safe. It should also be cheap, because every run writes the images of its unchanged
   * stories, to bring back the ones that are missing.
   */
  write(hash: string, bytes: Uint8Array): Promise<void>
  /** Small WebP copies for lists. Without them, lists show the images themselves. */
  previews?: PreviewStore
}

/** Stores the small copy of an image under the hash of that image. */
export type PreviewStore = Pick<BlobStore, "read" | "write">
