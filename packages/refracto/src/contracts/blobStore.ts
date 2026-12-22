/** Stores immutable bytes under their SHA-256 hash. */
export interface BlobStore {
  name: string
  read(hash: string): Promise<Uint8Array | null>
  /** Writing the same hash twice is safe. */
  write(hash: string, bytes: Uint8Array): Promise<void>
}
