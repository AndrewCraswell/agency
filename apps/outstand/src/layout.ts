import screens from "./catalog.json"

export const catalog = Object.entries(screens).map(([id, s]) => ({ id, ...s }))
const byId = new Map(catalog.map((view) => [view.id, view]))
const byPath = new Map(catalog.map((view) => [view.path, view]))

export function routeFor(id: string) {
  const view = byId.get(id)

  if (!view) {
    throw new Error("Unknown screen " + id)
  }

  return "/" + view.path
}

export function screenFor(path: string) {
  return path ? byPath.get(path)?.id : "01.01"
}

export function canonical(id: string) {
  if (!id.startsWith("16.")) {
    return id
  }

  return ["07.02", "08.01", "02.13", "03.03", "01.01", "02.01"][Math.floor((Number(id.slice(3)) - 1) / 2)] ?? id
}
