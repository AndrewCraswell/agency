import { canSchedule, type Identity } from "../domain/identity.ts"

export function canOpen(id: string, session?: Identity) {
  if (!session || session.access === "Owner") {
    return true
  }

  if (id.startsWith("14.")) {
    return false
  }

  if (session.role === "Admin") {
    return true
  }

  if (id === "01.05" || id.startsWith("12.") || id === "13.12") {
    return false
  }

  if (session.access === "Admin") {
    return true
  }

  if (session.access === "Reviewer") {
    return false
  }

  if (["11.", "05.", "13."].includes(id.slice(0, 3))) {
    return false
  }

  if (!canSchedule(session)) {
    return (
      ["01", "02", "03", "04", "10"].includes(id.slice(0, 2)) &&
      !["01.02", "01.07", "02.11", "02.12", "04.05", "04.06", "04.07", "10.01", "10.02", "10.03"].includes(id)
    )
  }

  return true
}
