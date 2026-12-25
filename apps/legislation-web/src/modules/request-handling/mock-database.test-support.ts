import * as schema from "@repo/legislation-core/database/schema/schema"
import { drizzle } from "drizzle-orm/node-postgres"

/** A schema-aware Drizzle client without a live connection. */
export function createMockDatabase() {
  return drizzle.mock({ schema })
}
