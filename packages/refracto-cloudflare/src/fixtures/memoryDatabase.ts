import { readdir, readFile } from "node:fs/promises"
import { DatabaseSync } from "node:sqlite"
import type { D1Database, D1Statement, SqlValue } from "../companyRecords.ts"

const MIGRATIONS = new URL("../../migrations/", import.meta.url)

/** Stands in for a database that is connected to a Worker. Cloudflare's is SQLite too. */
export async function memoryDatabase(): Promise<D1Database> {
  const database = new DatabaseSync(":memory:")
  const files = (await readdir(MIGRATIONS)).filter((file) => file.endsWith(".sql")).toSorted()

  for (const file of files) {
    database.exec(await readFile(new URL(file, MIGRATIONS), "utf8"))
  }

  function toStatement(query: string, values: readonly SqlValue[] = []): D1Statement {
    const readAll = (returnsArrays: boolean) => {
      const statement = database.prepare(query)
      statement.setReturnArrays(returnsArrays)

      return statement.all(...values)
    }

    const run = async () => ({ results: readAll(false) })

    return {
      bind: (...bound) => toStatement(query, bound),
      run,
      all: run,
      raw: async () => readAll(true)
    }
  }

  return {
    prepare: (query) => toStatement(query),
    async batch(statements) {
      database.exec("begin")

      try {
        const answers = []

        for (const statement of statements) {
          answers.push(await statement.run())
        }

        database.exec("commit")

        return answers
      } catch (error) {
        database.exec("rollback")
        throw error
      }
    }
  }
}
