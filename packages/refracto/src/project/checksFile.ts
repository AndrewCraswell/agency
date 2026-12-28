import { readFile } from "node:fs/promises"
import path from "node:path"
import { isMissing } from "../adapters/files.ts"
import { CHECKS_FILE, parseChecks, type Checks } from "../checks.ts"

/** Reads what the project's runs let pass, from the checked out branch. */
export async function readChecks(projectDir: string): Promise<Checks> {
  const content = await readFile(path.join(projectDir, CHECKS_FILE), "utf8").catch(<Failure>(error: Failure) => {
    if (isMissing(error)) {
      return null
    }

    throw error
  })

  return parseChecks(content, CHECKS_FILE)
}
