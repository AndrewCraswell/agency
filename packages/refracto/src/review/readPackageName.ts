import { z } from "zod"

const packageSchema = z.object({ name: z.string() })

/** The first name in a file that isn't JSON. */
const NAME = /"name"\s*:\s*"([^"\n]*)"/

/** Reads a package's name, or null without one. The `package.json` of a template often isn't valid until someone fills it in. */
export function readPackageName(packageJson: string | null): string | null {
  try {
    return packageSchema.parse(JSON.parse(packageJson ?? "")).name
  } catch {
    return NAME.exec(packageJson ?? "")?.[1] ?? null
  }
}
