import type { Organization } from "../../domain/model"

// The delivered report keeps its own measurement window. Current planner posts and
// analytics are independent of the monthly totals captured when the report went out.
export function addSampleReport(organization: Organization) {
  const workspaceId = organization.workspaces[0].id
  const posts = organization.posts.filter((p) => p.workspaceId === workspaceId)
  const asset = (title: string) => posts.find((p) => p.title === title)?.asset ?? ""

  const dailyReach = [
    8000, 12300, 10300, 14400, 17400, 13300, 11300, 14400, 23600, 21500, 12300, 14400, 16400, 20500, 18500, 13300,
    13300, 29700, 25600, 21500, 26700, 27700, 20500, 22600, 16400, 19500, 29700, 33800, 26700, 25600, 30800
  ]

  const previousReach = [
    7200, 11900, 4500, 10400, 16300, 13400, 14800, 11900, 22300, 20800, 11900, 10400, 10400, 17800, 17800, 10400, 7400,
    29700, 23700, 22300, 23700, 23700, 20800, 25200, 14800, 17800, 32600, 31200, 28200, 23700
  ]

  const id = crypto.randomUUID()
  organization.preferences["nextSteps-" + id] =
    "Approve “A slower way to brew” by June 12 so we can publish it on June 14."
  organization.preferences["target-" + id] = "4500"
  organization.reports.push({
    id,
    workspaceId,
    title: "The summer hours text post ranked second by reach.",
    body: "The cold brew launch had the highest reach in May at 86,000 across two channels. The summer hours update came second with text alone.",
    period: "May 2026",
    sentAt: "2026-06-01",
    recipient: "team@northwindcoffee.example",
    sections: ["Reach", "Engagements", "Clicks", "Followers", "Top posts"],
    snapshot: {
      capturedAt: "2026-06-01T00:00:00.000Z",
      delivery: {
        planned: 18,
        published: 18,
        formats: { Social: 12, Text: 5, Article: 1 },
        videos: 4,
        rows: [
          { name: "Instagram posts", goal: 12, published: 12, pending: 0 },
          { name: "LinkedIn posts", goal: 8, published: 9, pending: 0 },
          { name: "Reels", goal: 4, published: 4, pending: 0 },
          { name: "Blog articles", goal: 2, published: 1, pending: 1 }
        ]
      },
      boost: { title: "cold brew launch", spendUsd: 120, reach: 20000 },
      reach: dailyReach.reduce((a, b) => a + b, 0),
      dailyReach,
      engagements: 34600,
      clicks: 4820,
      followers: 24318,
      previous: {
        reach: previousReach.reduce((a, b) => a + b, 0),
        dailyReach: previousReach,
        engagements: 31743,
        clicks: 3983,
        followers: 23706
      },
      topPosts: [
        { title: "Cold brew season", format: "Carousel", asset: asset("Cold brew season"), reach: 86000 },
        { title: "New summer hours", format: "Text", asset: "", reach: 64000 },
        { title: "Oat latte hour", format: "Photo", asset: asset("Oat latte hour"), reach: 49000 },
        { title: "The perfect pour", format: "Video", asset: asset("The perfect pour"), reach: 38000 }
      ]
    }
  })
}
