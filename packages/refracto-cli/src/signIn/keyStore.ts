/** Where the system keeps small secrets. Each function rejects when there is no such place, or when it stays locked. */
export interface KeyStore {
  read(this: void, name: string): Promise<string | null>
  save(this: void, name: string, key: string): Promise<void>
  remove(this: void, name: string): Promise<void>
}

const SERVICE = "Refracto"

/** Windows Credential Manager, the macOS Keychain, or the Secret Service of Linux. */
export const systemKeys: KeyStore = {
  read: async (name) => (await openEntry(name)).getPassword(),
  save: async (name, key) => (await openEntry(name)).setPassword(key),
  remove: async (name) => void (await (await openEntry(name)).deletePassword())
}

async function openEntry(name: string) {
  // Loading it can fail on a system that it has no file for. Then there is no store either.
  const { AsyncEntry } = await import("@napi-rs/keyring")

  // The other store of Linux is empty after a restart.
  return new AsyncEntry(SERVICE, name, { linux: { store: "secret-service" } })
}
