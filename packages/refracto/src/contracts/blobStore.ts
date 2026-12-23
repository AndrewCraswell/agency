/** Stores immutable bytes under their SHA-256 hash. */
export interface BlobStore {
  name: string
  read(hash: string): Promise<Uint8Array | null>
  /**
   * Writing the same hash twice is safe. It should also be cheap, because every run writes the images of its unchanged
   * stories, to bring back the ones that are missing.
   */
  write(hash: string, bytes: Uint8Array): Promise<void>
}
