import { type Directory, type Identity } from "../domain/identity.ts"
import { postLabels } from "../domain/labels.ts"
import { sites, type Post, type Organization } from "../domain/model.ts"
import { canOpen } from "../organization/access.ts"
import { readDirectory } from "../settings/demoMembers.ts"
import { editorFor } from "./postNavigation.ts"

type SearchDestination =
  | { type: "post"; post: Post; labels: string[] }
  | { type: "label"; label: string }
  | { type: "media" | "conversation"; workspaceId: string; record: string }
  | { type: "account"; page: string; workspaceId: string; record: string }
  | { type: "person"; page: string; record: string }
  | { type: "workspace"; workspaceId: string }

export type SearchEntry = SearchDestination & {
  id: string
  title: string
  subtitle: string
  keywords?: string[]
  at?: string
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
}

export function matchesWords(text: string, term: string) {
  const content = normalize(text)

  return normalize(term)
    .split(/\s+/)
    .every((word) => content.includes(word))
}

function searchPeople(data: Organization, active: string, directory?: Directory) {
  const people: SearchEntry[] = []

  if (directory) {
    for (const member of directory.members) {
      if (active && member.role === "Member" && !member.grants[active]) {
        continue
      }

      people.push({
        id: "member " + member.id,
        type: "person",
        title: member.name || member.email,
        page: "13.07",
        subtitle: (member.grants[active] ?? member.role) + " / " + member.email,
        record: member.email,
        keywords: Object.values(member.grants)
      })
    }

    for (const invite of directory.invitations) {
      if (
        (active && invite.role === "Member" && !invite.grants[active]) ||
        !["Pending", "Expired"].includes(invite.status)
      ) {
        continue
      }

      people.push({
        id: "invite " + invite.id,
        type: "person",
        title: invite.email,
        page: "13.08",
        subtitle: invite.status + " invitation / " + (invite.grants[active] ?? invite.role),
        record: invite.id
      })
    }
  } else {
    const { sampleDirectory, sampleProfileEmail } = data.preferences

    if (sampleProfileEmail) {
      people.push({
        id: "profile",
        type: "person",
        title: data.displayName,
        subtitle: "Owner / " + sampleProfileEmail,
        page: "13.07",
        record: sampleProfileEmail
      })
    }

    for (const member of readDirectory(sampleDirectory)) {
      if (member.workspaceId && active && active !== member.workspaceId) {
        continue
      }

      people.push({
        id: (member.status ? "invite " : "member ") + member.email,
        type: "person",
        title: member.name,
        subtitle: (member.status ? member.status + " invitation / " : "") + member.role + " / " + member.email,
        page: member.status ? "13.08" : "13.07",
        record: member.email
      })
    }
  }

  return people
}

export function searchEntries(data: Organization, session?: Identity, directory?: Directory) {
  const active = session?.role === "Member" ? session.workspaceId : data.selected
  const visible = (workspaceId: string) => !active || active === workspaceId
  const workspaces = new Map(data.workspaces.map((c) => [c.id, c.name]))
  const titles = new Map<string, string>()
  const counts = new Map<string, { label: string; count: number }>()
  const records: SearchEntry[] = []
  const scheduledDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })

  for (const post of data.posts) {
    if (!visible(post.workspaceId) || !canOpen(editorFor(post), session)) {
      continue
    }

    titles.set(post.id, post.title)
    const name = workspaces.get(post.workspaceId) ?? ""
    const date = new Date(post.date)

    const detail =
      post.status === "Scheduled" && Number.isFinite(date.valueOf())
        ? "Scheduled for " + scheduledDate.format(date)
        : post.status

    const labels = new Map(postLabels(post).map((label) => [normalize(label), label]))

    for (const [key, label] of labels) {
      counts.set(key, { label, count: (counts.get(key)?.count ?? 0) + 1 })
    }

    records.push({
      id: "post " + post.id,
      type: "post",
      post,
      title: post.title,
      subtitle: [active ? "" : name, post.channels.length === 1 ? post.channels[0] : "", detail]
        .filter(Boolean)
        .join(" / "),
      keywords: [
        post.body,
        name,
        ...post.channels,
        ...labels.values(),
        ...post.channels.map((c) => post.variants[c] ?? "")
      ],
      labels: [...labels.keys()],
      at: post.status === "Published" ? post.date : undefined
    })
  }

  for (const [key, { label, count }] of counts) {
    records.push({
      id: "label " + key,
      type: "label",
      label,
      title: label + " label",
      subtitle: count + (count === 1 ? " post" : " posts")
    })
  }

  if (canOpen("10.04", session)) {
    for (const file of data.media.filter((file) => visible(file.workspaceId))) {
      const name = workspaces.get(file.workspaceId) ?? ""
      records.push({
        id: "media " + file.id,
        type: "media",
        workspaceId: file.workspaceId,
        record: file.id,
        title: file.name,
        subtitle: active ? file.folder || name : [name, file.folder].filter(Boolean).join(" / "),
        keywords: [file.alt, name, ...(file.tags ?? [])]
      })
    }
  }

  if (canOpen("08.01", session)) {
    for (const chat of data.conversations.filter((chat) => visible(chat.workspaceId))) {
      const source = chat.post && titles.get(chat.post)
      const name = workspaces.get(chat.workspaceId) ?? ""
      const subject = source ? chat.kind + " on " + source : chat.channel + " / " + chat.kind

      records.push({
        id: "conversation " + chat.id,
        type: "conversation",
        workspaceId: chat.workspaceId,
        record: chat.id,
        title: chat.name,
        subtitle: active ? subject : name + " / " + subject,
        keywords: [
          name,
          chat.body,
          chat.channel,
          chat.profile?.handle ?? "",
          chat.subject ?? "",
          ...(chat.followUps?.map((m) => m.body) ?? [])
        ],
        at: chat.followUps?.at(-1)?.receivedAt ?? chat.receivedAt
      })
    }
  }

  for (const account of data.accounts) {
    const page = sites.includes(account.platform) ? "05.01" : "11.01"

    if (!visible(account.workspaceId) || !canOpen(page, session)) {
      continue
    }

    const name = workspaces.get(account.workspaceId) ?? ""

    records.push({
      id: "account " + account.workspaceId + "/" + account.id,
      type: "account",
      workspaceId: account.workspaceId,
      record: account.id,
      page,
      title: account.platform + " / " + account.name,
      subtitle: [account.name === name ? "" : name, account.state].filter(Boolean).join(" / "),
      keywords: ["accounts", page === "05.01" ? "blog sites" : "social"]
    })
  }

  if (canOpen("13.07", session) && (directory || !session)) {
    records.push(...searchPeople(data, active, directory))
  }

  if (canOpen("01.03", session)) {
    for (const [workspaceId, name] of workspaces) {
      if (session?.role !== "Member" || session.workspaceId === workspaceId) {
        records.push({
          id: "workspace " + workspaceId,
          type: "workspace",
          workspaceId,
          title: name,
          subtitle: "Open workspace"
        })
      }
    }
  }

  return records.map((entry) => ({
    ...entry,
    searchTitle: normalize(entry.title),
    searchText: normalize([entry.title, entry.subtitle, ...(entry.keywords ?? [])].join(" "))
  }))
}

export function matchingEntries(records: ReturnType<typeof searchEntries>, term: string) {
  const query = normalize(term)

  if (query.startsWith("label:")) {
    return records.filter((item) => item.type === "post" && item.labels.includes(query.slice(6).trim()))
  }

  const words = query.split(/\s+/)
  const containsAll = (text: string) => words.every((word) => text.includes(word))
  const matches = records.filter((item) => containsAll(item.searchText))
  const best = new Map<SearchEntry["type"], { item: SearchEntry; score: number }>()

  for (const item of matches) {
    const previous = best.get(item.type)

    if (previous?.score === 2) {
      continue
    }

    const score = item.searchTitle.startsWith(query) ? 2 : Number(containsAll(item.searchTitle))

    if (!previous || score > previous.score) {
      best.set(item.type, { item, score })
    }
  }

  const suggested = [...best.values()].sort((a, b) => b.score - a.score).map(({ item }) => item)

  return [...suggested, ...matches.filter((item) => item !== best.get(item.type)?.item)]
}

export function recentEntries(records: SearchEntry[], ids: string[], data: Organization, now: Date) {
  const byId = new Map(records.map((item) => [item.id, item]))
  const audit = data.audit?.filter((e) => e.post).map((e) => "post " + e.post) ?? []

  const dated = records
    .filter((item) => item.at && Date.parse(item.at) <= now.getTime())
    .sort((a, b) => Date.parse(b.at ?? "") - Date.parse(a.at ?? ""))
    .map((item) => item.id)

  return [...new Set([...ids, ...audit, ...dated])].flatMap((id) => byId.get(id) ?? []).slice(0, 4)
}
