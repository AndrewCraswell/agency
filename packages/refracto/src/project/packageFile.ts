import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"

const packageSchema = z.object({
  name: z.string().optional(),
  scripts: z.record(z.string(), z.string()).default({})
})

/** Reads the project's `package.json`. A project without one has no name and no scripts. */
export async function readPackageFile(projectDir: string): Promise<z.output<typeof packageSchema>> {
  const content = await readFile(path.join(projectDir, "package.json"), "utf8").catch(() => null)

  return packageSchema.parse(content === null ? {} : JSON.parse(content))
}
