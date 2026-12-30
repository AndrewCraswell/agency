import { collect } from "../collect.ts"
import type { ReviewSource } from "../review/source.ts"
import type { StreamedSource } from "../review/streamedSource.ts"
import { ListedByKey } from "../review/streamJson.ts"

/** Reads every list to its end, the way that the app gets it. */
export const wholeSource = (source: StreamedSource): ReviewSource => ({
  ...source,
  async loadRun(id) {
    const run = await source.loadRun(id)

    return run && { ...run, changes: await collect(run.changes) }
  },
  async loadSavedRun(id) {
    const saved = await source.loadSavedRun(id)

    if (!saved) {
      return null
    }

    const { mine, run } = saved
    const { missingPictures, pictureSizes } = run ?? {}

    return {
      ...saved,
      mine: await readByKey(mine),
      run: run && {
        ...run,
        results: await collect(run.results),
        missingPictures: missingPictures && (await collect(missingPictures)),
        pictureSizes: pictureSizes && (await readByKey(pictureSizes))
      }
    }
  },
  listComponents: async () => collect(await source.listComponents()),
  async loadSearchable() {
    const { components, stories, ...rest } = await source.loadSearchable()

    return { ...rest, components: await collect(components), stories: await collect(stories) }
  }
})

const readByKey = async <Value, Whole>(values: ListedByKey<Value> | Whole) =>
  values instanceof ListedByKey ? Object.fromEntries(await collect(values.entries)) : values
