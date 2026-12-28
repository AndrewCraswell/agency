/** Where the system keeps small secrets. Each function rejects when there is no such place, or when it stays locked. */
export interface KeyStore {
  read(this: void): Promise<string | null>
  save(this: void, key: string): Promise<void>
  remove(this: void): Promise<void>
}

const SERVICE = "Refracto"
const ACCOUNT = "sign-in"

/** Windows Credential Manager, the macOS Keychain, or the Secret Service of Linux. */
export const systemKeys: KeyStore = {
  read: async () => (await openEntry()).getPassword(),
  save: async (key) => (await openEntry()).setPassword(key),
  remove: async () => void (await (await openEntry()).deletePassword())
}

async function openEntry() {
  // Loading it can fail on a system that it has no file for. Then there is no store either.
  const { AsyncEntry } = await import("@napi-rs/keyring")

  // The other store of Linux is empty after a restart.
  return new AsyncEntry(SERVICE, ACCOUNT, { linux: { store: "secret-service" } })
}
