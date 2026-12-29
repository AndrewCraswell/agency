import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "sqlite",
  schema: ["./src/database/schema.ts", "./src/database/comments.ts"],
  out: "./migrations",
  casing: "snake_case",
  strict: true,
  verbose: true
})
