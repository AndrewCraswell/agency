import { readdir, readFile } from "node:fs/promises"
import { DatabaseSync } from "node:sqlite"
import type { D1Database, D1Statement, SqlValue } from "../organizationRecords.ts"

const MIGRATIONS = new URL("../../migrations/", import.meta.url)

/** Stands in for a database that is connected to a Worker. Cloudflare's is SQLite too. */
export async function memoryDatabase(extraSchema?: string): Promise<D1Database> {
  const database = new DatabaseSync(":memory:")
  const files = (await readdir(MIGRATIONS)).filter((file) => file.endsWith(".sql")).toSorted()

  for (const file of files) {
    database.exec(await readFile(new URL(file, MIGRATIONS), "utf8"))
  }

  if (extraSchema) {
    database.exec(extraSchema)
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

  async function runAll(statements: readonly D1Statement[]) {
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

  /** Two that arrive at the same moment run one after the other, as they do at Cloudflare. */
  let last: Promise<unknown> = Promise.resolve()

  return {
    prepare: (query) => toStatement(query),
    batch(statements) {
      const answers = last.then(() => runAll(statements))
      last = answers.catch(() => undefined)

      return answers
    }
  }
}
