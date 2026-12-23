import { isBuildMachine } from "@better-apps/refracto/adapters/buildMachine"

export interface Connection {
  /** What the container is started with. */
  startArgs: readonly string[]
  /** What Playwright connects with. */
  options: { exposeNetwork?: string }
}

/**
 * How the browsers in the container reach the Storybook on this computer.
 *
 * A Linux build machine shares its network with the container, so pages load directly. That made captures 4% to 5%
 * faster.
 * Elsewhere, Playwright passes every file on, because most computers run containers in a virtual machine that has a
 * network of its own.
 */
export function planConnection(
  port: number,
  { platform = process.platform, environment = process.env } = {}
): Connection {
  if (platform === "linux" && isBuildMachine(environment)) {
    return {
      startArgs: ["--network", "host", "--env", `REFRACTO_PORT=${port}`, "--env", "REFRACTO_HOST=127.0.0.1"],
      options: {}
    }
  }

  // Only this computer can connect.
  return { startArgs: ["--publish", `127.0.0.1:${port}:3000`], options: { exposeNetwork: "<loopback>" } }
}
