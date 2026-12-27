import type { ObjectStore } from "../contracts/objectStore.ts"

/** Where everything of one project is kept. Both are IDs and not names, because names change, and two projects can share one. */
export interface ProjectPlace {
  /** The company or the team that the project belongs to. */
  organization: string
  project: string
}

/** A Storybook's address contains the project's ID. Hosts don't tell capital letters from small ones, and are short. */
const ID = /^[a-z\d]{1,20}$/

/**
 * Limits an object store to one project. Whoever gets the result can't reach the files of another one, so this is what keeps
 * companies apart.
 */
export function projectObjects(objects: ObjectStore, { organization, project }: ProjectPlace): ObjectStore {
  const folder = `${checkId(organization)}/${checkId(project)}/`

  return {
    name: objects.name,
    has: async (key) => objects.has(folder + checkKey(key)),
    read: async (key, length) => objects.read(folder + checkKey(key), length),
    write: async (key, bytes, options) => objects.write(folder + checkKey(key), bytes, options),
    async list(prefix, limit) {
      const found = await objects.list(folder + checkKey(prefix), limit)

      return found.map(({ key, version }) => ({ key: key.slice(folder.length), version }))
    }
  }
}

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
