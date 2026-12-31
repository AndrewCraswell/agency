import { monthDay } from "./dates.ts"
import type { Workspace, Post } from "./model"
import { groupPosts, localDate, plusDays } from "./posts.ts"

export function countsTowardGoal(post: Post) {
  return !!post.date && !["Draft", "Changes requested", "On hold"].includes(post.status)
}

export function postingGoals(c: Workspace, posts: Post[], start: Date) {
  const planned = posts.filter((p) => p.workspaceId === c.id && countsTowardGoal(p))

  return [
    { name: "All posts", period: "Week", count: c.goal },
    ...(c.monthlyGoal ? [{ name: "All posts", period: "Month", count: c.monthlyGoal }] : []),
    ...(c.commitments ?? [])
  ].map((g) => {
    const monthly = g.period === "Month"
    const from = monthly ? new Date(start.getFullYear(), start.getMonth(), 1) : start
    const to = monthly ? new Date(start.getFullYear(), start.getMonth() + 1, 0) : plusDays(start, 6)
    const first = localDate(from)
    const until = localDate(plusDays(to, 1))

    const actual = planned.filter(
      (p) =>
        p.date >= first &&
        p.date < until &&
        (g.name === "All posts" ||
          p.channels.includes(g.name) ||
          (g.name === "Reel" && p.channels.includes("Instagram") && p.variants.type === "Reel") ||
          p.format === (g.name === "Blog article" ? "Article" : g.name))
    ).length

    return {
      ...g,
      actual,
      from: first,
      until,
      dates: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).formatRange(from, to),
      deadline: monthDay(to),
      remaining: Math.max(0, g.count - actual)
    }
  })
}

export function weeklyProgress(workspaces: Workspace[], posts: Post[], start: Date) {
  const byClient = groupPosts(posts, (post) => post.workspaceId)

  const goals = workspaces.map((workspace) => ({
    workspace,
    goals: postingGoals(workspace, byClient.get(workspace.id) ?? [], start)
  }))

  const total = workspaces.reduce((sum, workspace) => sum + workspace.goal, 0)
  const remaining = goals.reduce((sum, row) => sum + row.goals[0].remaining, 0)
  const planned = total - remaining

  return { goals, remaining, total, planned, percent: total ? Math.round((planned * 100) / total) : 0 }
}

export function weeklyPlan(workspaces: Workspace[], posts: Post[], start: Date, now: Date) {
  const days = Array.from({ length: 7 }, (_, index) => plusDays(start, index))
  const today = localDate(now)
  const dates = days.map(localDate)
  const week = posts.filter((post) => post.status !== "Draft" && dates.includes(post.date.slice(0, 10)))
  const progress = weeklyProgress(workspaces, posts, start)
  const statusCounts = new Map<Post["status"], number>()

  for (const post of week) {
    statusCounts.set(post.status, (statusCounts.get(post.status) ?? 0) + 1)
  }

  const byWorkspace = groupPosts(week, (post) => post.workspaceId)

  const rows = progress.goals.map(({ workspace, goals }) => {
    const workspacePosts = byWorkspace.get(workspace.id) ?? []
    let openSlots = goals[0].remaining

    const slots = days.map((day, index) => {
      const date = dates[index]
      const group = workspacePosts.filter((post) => post.date.startsWith(date))
      const suggested = date >= today && !group.length && openSlots > 0

      if (suggested) {
        openSlots--
      }

      return { day, date, group, suggested }
    })

    return { workspace, goals, slots }
  })

  return { days, week, rows, progress, statusCounts }
}

export function shortfalls(rows: ReturnType<typeof weeklyProgress>["goals"]) {
  return rows.filter((row) => row.goals[0].remaining).sort((a, b) => b.goals[0].remaining - a.goals[0].remaining)
}
