/**
 * Keeps files under names, such as a bucket in the cloud does. This is all that a cloud provider needs: Refracto keeps its
 * images and its runs in it.
 */
export interface ObjectStore {
  name: string
  has(key: string): Promise<boolean>
  /** With `length`, a store may return only that many bytes from the start. */
  read(key: string, length?: number): Promise<StoredObject | null>
  /**
   * With `replaces`, it only saves while the stored object still has that version, so that two people can't undo each
   * other's changes. Returns whether it saved.
   */
  write(key: string, bytes: Uint8Array, options: WriteOptions): Promise<boolean>
  /**
   * Returns the first `limit` objects whose names start with `prefix`, in the order of their names. With `after`, it starts
   * behind that name, whether there is such an object or not.
   */
  list(prefix: string, limit: number, after?: string): Promise<readonly ObjectVersion[]>
}

/** Only a dashboard that deletes whole projects needs this. What runs in CI, or on a farm, never gets it. */
export interface DeletableObjects extends ObjectStore {
  /** Names without an object don't matter. */
  delete(keys: readonly string[]): Promise<void>
}

export interface ObjectVersion {
  key: string
  /** Changes every time the object is saved with other content. */
  version: string
}

export interface StoredObject {
  bytes: Uint8Array
  version: string
}

export interface WriteOptions {
  contentType: string
  /** The object never changes, so browsers can keep it. */
  isImmutable?: boolean
  replaces?: string
}
