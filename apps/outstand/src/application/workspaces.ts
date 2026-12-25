import type { Workspace, Organization } from "../domain/model"
import type { SiteBrand } from "../domain/siteBrand"

type BrandDetails = { site: string; voice: string; review?: SiteBrand; logo?: Organization["media"][number] }

export function configureOrganization(w: Organization, organizationName: string, workspace: Workspace, site: string) {
  const index = w.workspaces.findIndex((c) => c.id === workspace.id)
  const item = { ...workspace, site }
  w.name = organizationName.trim()
  w.selected = workspace.id

  if (index < 0) {
    w.workspaces.push(item)
  } else {
    w.workspaces[index] = item
  }
}

export function saveBrand(w: Organization, id: string, { site, voice, review, logo }: BrandDetails) {
  const workspace = w.workspaces.find((c) => c.id === id)

  if (!workspace || (logo && logo.workspaceId !== id)) {
    return false
  }

  const key = "source-" + id

  if (review?.text) {
    w.preferences[key] = review.text
  } else if (workspace.site !== site) {
    delete w.preferences[key]
  }

  workspace.site = site
  workspace.voice = voice

  if (review?.colors.length) {
    workspace.colors = review.colors
  }

  if (review?.tones.length) {
    workspace.tones = review.tones
  }

  if (logo) {
    if (!w.media.some((m) => m.id === logo.id)) {
      w.media.unshift(logo)
    }

    workspace.logo = logo.id
  }

  return true
}

export function setPostingGoals(w: Organization, rows: Pick<Workspace, "id" | "goal" | "monthlyGoal">[]) {
  for (const row of rows) {
    const workspace = w.workspaces.find((c) => c.id === row.id)

    if (workspace) {
      workspace.goal = row.goal

      if ("monthlyGoal" in row) {
        workspace.monthlyGoal = row.monthlyGoal
      }
    }
  }
}

export function saveConnectionDraft(
  w: Organization,
  workspaceId: string,
  platforms: string[],
  email: string,
  message: string
) {
  w.preferences["request-" + workspaceId] = platforms.join(",")
  w.preferences["connectEmail-" + workspaceId] = email.trim()
  w.preferences["message-" + workspaceId] = message.trim()
}

export function addWorkspace(w: Organization, c: Workspace, contact: string) {
  w.workspaces.push(c)

  if (contact.trim()) {
    w.preferences["contact-" + c.id] = contact.trim()
  }

  w.selected = c.id
}

export function updateBrand(w: Organization, id: string, brand: Workspace) {
  const c = w.workspaces.find((x) => x.id === id)

  if (c && brand.id === id && brand.name.trim()) {
    Object.assign(c, brand, { name: brand.name.trim() })
  }
}
