import type { DeletableObjects, ObjectStore } from "../contracts/objectStore.ts"

/** Bound the memory of an inventory even when a project has years of history. Never use a partial listing. */
export async function listImages(list: ObjectStore["list"]) {
  const limit = 50_000
  const prefix = "images/"
  const entries = await list(prefix, limit + 1)

  return entries.length > limit
    ? null
    : entries.flatMap(({ key }) => (key.endsWith(".png") ? [key.slice(prefix.length, -4)] : []))
}

/** Where everything of one project is kept. Both are IDs and not names, because names change, and two projects can share one. */
export interface ProjectPlace {
  /** The organization or the team that the project belongs to. */
  organization: string
  project: string
}

/** A Storybook's address contains the project's ID. Hosts don't tell capital letters from small ones, and are short. */
const ID = /^[a-z\d]{1,20}$/

/**
 * Limits an object store to one project. Whoever gets the result can't reach the files of another one, so this is what keeps
 * organizations apart.
 */
export function projectObjects(objects: ObjectStore, place: ProjectPlace): ObjectStore {
  const folder = folderOf(place)

  return {
    name: objects.name,
    ...(objects.conditionalCreate && { conditionalCreate: true }),
    has: async (key) => objects.has(folder + checkKey(key)),
    read: async (key, length) => objects.read(folder + checkKey(key), length),
    write: async (key, bytes, options) => objects.write(folder + checkKey(key), bytes, options),
    async list(prefix, limit, after) {
      const start = after === undefined ? undefined : folder + checkKey(after)
      const found = await objects.list(folder + checkKey(prefix), limit, start)

      return found.map(({ key, version }) => ({ key: key.slice(folder.length), version }))
    }
  }
}

/** Trusted publishers and maintenance jobs may remove files inside this project only. */
export function projectFiles(objects: DeletableObjects, place: ProjectPlace): DeletableObjects {
  const folder = folderOf(place)

  return {
    ...projectObjects(objects, place),
    delete: async (keys) => objects.delete(keys.map((key) => folder + checkKey(key)))
  }
}

/** Deletes up to `most` files of a project, and nothing of another one. Returns whether there can be more. */
export async function deleteProjectObjects(
  objects: DeletableObjects,
  place: ProjectPlace,
  most: number
): Promise<boolean> {
  const found = await objects.list(folderOf(place), most)

  if (found.length > 0) {
    await objects.delete(found.map(({ key }) => key))
  }

  return found.length === most
}

/** It ends in a slash, so the folder of a project whose ID only starts the same is another one. */
const folderOf = ({ organization, project }: ProjectPlace) => `${checkId(organization)}/${checkId(project)}/`

/** Another ID is refused and not changed, because then two of them could end up in the same folder. */
function checkId(id: string): string {
  if (!ID.test(id)) {
    throw new Error(`"${id}" can’t be an ID. Use up to 20 small letters and digits.`)
  }

  return id
}

/** Some clouds read a key as a path, where two dots lead out of the project's folder. */
function checkKey(key: string): string {
  if (key.split("/").some((part) => part === "." || part === "..")) {
    throw new Error("This name leads out of the project’s folder.")
  }

  return key
}
