import type { Organization, Post } from "./model"

type Version = Post["history"][number]

function media(version: Version) {
  return [version.asset, ...(version.gallery ?? [])].filter(Boolean)
}

export function changedFields(previous: Version, current: Post, data: Organization) {
  const photo = (id: string) => data.media.find((item) => item.id === id)?.name ?? "Unavailable image"
  const account = (id: string) => data.accounts.find((item) => item.id === id)?.name ?? "Unavailable account"
  const changes: string[][] = []

  function compare(label: string, from?: string, to?: string) {
    if ((from ?? "") !== (to ?? "")) {
      changes.push([label, from || "None", to || "None"])
    }
  }

  compare("Title", previous.title, current.title)
  compare("Format", previous.format, current.format)
  compare("Channels", previous.channels.join(", "), current.channels.join(", "))
  compare("Labels", previous.labels?.join(", "), current.labels?.join(", "))
  compare(
    "Selected accounts",
    previous.accountIds?.map(account).join(", "),
    current.accountIds?.map(account).join(", ")
  )
  compare("Media", media(previous).map(photo).join(", "), media(current).map(photo).join(", "))
  compare("Image description", previous.alt, current.alt)

  for (const channel of new Set([...previous.channels, ...current.channels])) {
    const photos = (version: Version) =>
      version.channelMedia?.[channel]?.map((image) => image.alt || photo(image.asset)).join(", ")

    const before = previous.channelMedia?.[channel]
    const after = current.channelMedia?.[channel]

    if (JSON.stringify(before) !== JSON.stringify(after)) {
      changes.push([channel + " media", photos(previous) ?? "Shared media", photos(current) ?? "Shared media"])
    }
  }

  if (JSON.stringify(previous.instagramCrops) !== JSON.stringify(current.instagramCrops)) {
    changes.push(["Instagram crop", "Original framing", "Updated framing"])
  }

  for (const key of new Set([...Object.keys(previous.variants), ...Object.keys(current.variants)])) {
    if (key === "accountId") {
      compare(
        "Publishing account",
        previous.variants[key] && account(previous.variants[key]),
        current.variants[key] && account(current.variants[key])
      )
      continue
    }

    const label = key.replaceAll(/([a-z])([A-Z])/g, "$1 $2").replaceAll("-", " ")
    compare(label.charAt(0).toUpperCase() + label.slice(1), previous.variants[key], current.variants[key])
  }

  return changes
}
