import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"

const indexSchema = z.object({
  entries: z.record(
    z.string(),
    z.object({
      type: z.string(),
      id: z.string(),
      title: z.string(),
      name: z.string(),
      importPath: z.string().optional(),
      tags: z.array(z.string()).default([])
    })
  )
})

const projectSchema = z.object({ builder: z.string().optional() })

export interface Story {
  id: string
  title: string
  name: string
  /** The file that defines it, relative to the project's folder. */
  file: string | null
  /** Whether it has a play function. */
  hasTest: boolean
}

/** Lists the stories in a finished build. Stories tagged `!test` are left out, as in Storybook's own tests. */
export async function readStories(buildDir: string): Promise<Story[]> {
  const file = path.join(buildDir, "index.json")
  const content = await readFile(file, "utf8").catch(() => null)

  if (content === null) {
    throw new Error(`${buildDir} doesn't contain a finished Storybook. It has no index.json file.`)
  }

  const { entries } = indexSchema.parse(JSON.parse(content))

  return Object.values(entries)
    .filter((entry) => entry.type === "story" && entry.tags.includes("test"))
    .map(({ id, title, name, importPath, tags }) => ({
      id,
      title,
      name,
      file: importPath?.replace(/^\.\//, "") ?? null,
      hasTest: tags.includes("play-fn")
    }))
}

/** Rejects a build made by a different builder than the configured one. */
export async function checkBuilder(buildDir: string, builderPackages: readonly string[]): Promise<void> {
  const content = await readFile(path.join(buildDir, "project.json"), "utf8").catch(() => null)
  const { builder } = content === null ? {} : projectSchema.parse(JSON.parse(content))

  if (builder && !builderPackages.some((name) => builder.replaceAll("\\", "/").includes(name))) {
    throw new Error(
      `This Storybook uses the builder ${builder}, but Refracto is set up for ${builderPackages.join(", ")}.`
    )
  }
}
