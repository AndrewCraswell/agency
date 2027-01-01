import { localRunner } from "../adapters/localRunner.ts"
import { browserNames } from "../contracts/captureRunner.ts"
import { openBrowsers } from "../engine/browserSession.ts"

const { sessions, environment } = await openBrowsers(localRunner(), browserNames)

try {
  process.stdout.write(JSON.stringify({ rendererId: process.env.REFRACTO_RENDERER, environment }))
} finally {
  await sessions.close()
}
