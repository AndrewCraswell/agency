export function isGuest() {
  return typeof location !== "undefined" && location.pathname === "/guest"
}

export async function exitGuest() {
  try {
    await fetch("/api/guest/exit", { method: "POST" })
  } finally {
    location.replace("/guest")
  }
}
