/** Turns "run this project binary" into the right command for a package manager. */
export interface PackageManager {
  name: string
  commandFor(binary: string, args: readonly string[]): { command: string; args: string[] }
}
