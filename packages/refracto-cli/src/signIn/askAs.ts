import { CONNECTIONS_HEADER } from "@better-apps/refracto/review/terminalSignIn"
import { askDashboard, type DashboardQuestion } from "./askDashboard.ts"
import { systemKeys, type KeyStore } from "./keyStore.ts"
import { saveConnections, type Connections, type SavedSignIn } from "./savedSignIn.ts"

/** What this command has got since it read the file. An old connection only works for some minutes after there is a new one. */
const newConnections = new WeakMap<SavedSignIn, Connections>()

/**
 * Asks the dashboard as the person who is signed in, with their connections, such as to GitHub. The dashboard renews a
 * connection when it needs to, and sends the new one along. That one is saved at once, because the old one has run out.
 */
export async function askAs(
  signIn: SavedSignIn,
  path: string,
  question: Omit<DashboardQuestion, "connections" | "token"> = {},
  keys: KeyStore = systemKeys
): Promise<Response> {
  const { address, token } = signIn
  const connections = { ...signIn.connections, ...newConnections.get(signIn) }
  const response = await askDashboard(address, path, { ...question, token, connections: toHeader(connections) })
  const renewed = readHeader(response.headers.get(CONNECTIONS_HEADER))

  if (renewed) {
    newConnections.set(signIn, { ...newConnections.get(signIn), ...renewed })
    await saveConnections(token, renewed, keys)
  }

  return response
}

const toHeader = (connections: Connections) =>
  Object.entries(connections)
    .map(([host, connection]) => `${host}=${connection}`)
    .join(", ")

function readHeader(header: string | null): Connections | null {
  const pairs = header?.split(", ").map((pair) => pair.split("=")) ?? []
  const connections = pairs.flatMap(([host, connection]) => (host && connection ? [[host, connection] as const] : []))

  return connections.length > 0 ? Object.fromEntries(connections) : null
}
