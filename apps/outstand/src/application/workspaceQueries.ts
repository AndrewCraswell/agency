import type { Organization } from "../domain/model"
import { measurementPeriod } from "../domain/reportSnapshot.ts"

export function workspaceQueries(
  data: Organization,
  selected = data.selected,
  reportView?: "delivery",
  reportId?: string
) {
  const includes = (id: string) => !selected || selected === id
  const visible = ({ workspaceId }: { workspaceId: string }) => includes(workspaceId)
  const workspaces = selected ? data.workspaces.filter((c) => includes(c.id)) : data.workspaces
  const posts = selected ? data.posts.filter(visible) : data.posts
  const conversations = selected ? data.conversations.filter(visible) : data.conversations
  const reports = selected ? data.reports.filter(visible) : data.reports
  const alerts = selected ? data.alerts.filter(visible) : data.alerts
  const all = data.paidMetrics?.length ? data.metrics.concat(data.paidMetrics) : data.metrics
  const metrics = selected ? all.filter(visible) : all
  const inbox = (state: string) => conversations.filter((c) => c.state === state)
  const approvals = (status: string) => posts.filter((p) => p.status === status)

  const results = (workspaceId?: string, channel?: string) =>
    metrics.filter((m) => (!workspaceId || m.workspaceId === workspaceId) && (!channel || m.channel === channel))

  const selectedReport = reports.find((r) => r.id === (reportId ?? data.preferences.selectedReport))
  const defaultReport = reportView === "delivery" ? reports.find((r) => r.sentAt) : undefined
  const report = reportId ? selectedReport : (selectedReport ?? defaultReport ?? reports[0])

  const channels = [...new Set(metrics.map((m) => m.channel))]
  const channel = channels.find((c) => c === data.preferences.analyticsChannel)
  const analytics = channel ? results(undefined, channel) : metrics

  return {
    workspaces,
    posts,
    conversations,
    alerts,
    reports,
    report,
    metrics,
    inbox,
    approvals,
    results,
    channels,
    channel,
    analytics,
    get reportMetrics() {
      if (!report) {
        return []
      }

      return measurementPeriod(
        posts,
        metrics.filter((m) => m.workspaceId === report.workspaceId),
        report.period
      ).metrics
    }
  }
}
