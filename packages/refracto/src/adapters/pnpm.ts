import type { PackageManager } from "../contracts/packageManager.ts"

export function pnpm(): PackageManager {
  return {
    name: "pnpm",
    commandFor: (binary, args) => ({ command: "pnpm", args: ["exec", binary, ...args] })
  }
}
