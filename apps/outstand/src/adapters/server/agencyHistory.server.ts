import { postContent, type Organization, type Post } from "../../domain/model.ts"
import { createPost, localDate, plusDays } from "../../domain/posts.ts"
import { monthLabel } from "../../domain/reports.ts"
import { captureResults } from "../../domain/reportSnapshot.ts"
import { getBillingExample, monthlyPrice } from "../../settings/billingPreview.ts"
import type { Highlight } from "./sampleAnalytics.server.ts"

const campaigns = [
  ["Single origins", "Pour-over mornings", "Espresso basics", "Cold brew", "Coffee flights", "Latte art"],
  ["Sourdough starters", "Weekend brunch", "Pastry boxes", "The bread oven", "Morning buns", "Rye loaves"],
  ["New paperbacks", "Local authors", "Book club", "Poetry readings", "The staff shelf", "Story hour"],
  ["Stone-ground matcha", "Tea flights", "Whisking basics", "Spring harvests", "Tea bowls", "Iced matcha"],
  ["Vineyard notes", "Terrace dinners", "The cellar", "Tasting flights", "Cheese pairings", "Harvest stories"],
  ["Market maps", "Grower profiles", "Flower stalls", "Picnic baskets", "Weekend music", "The produce aisle"]
]

const contacts = ["Avery Chen", "Lena Ortiz", "Sam Lee", "Jordan Park", "Lex Rivera", "Noah Patel"]

const details = [
  "We’ll brew the same beans three ways and taste them side by side.",
  "The bakers will show how the dough changes between folds.",
  "Bring a favorite book and tell us about a page you love.",
  "Try two harvests and practice making a smooth bowl of tea.",
  "Meet our growers and try the kitchen’s latest pairings.",
  "Pick up a map at the entrance and meet the people behind the stalls."
]

export function addAgencyHistory(w: Organization, now: Date, highlights: Map<Post, Highlight[]>) {
  w.name = "Bloom Agency Demo"
  const billing = getBillingExample(w.preferences.billingExample)
  const month = (offset: number, day = 1) => new Date(now.getFullYear(), now.getMonth() + offset, day, 10)

  if (billing) {
    billing.renewal = localDate(month(1))
    billing.invoices = Array.from({ length: 6 }, (_, i) => ({
      date: localDate(month(-i)),
      cents: w.workspaces.length * monthlyPrice.Pro * 100
    }))
    w.preferences.billingExample = JSON.stringify(billing)
  }

  for (const [index, client] of w.workspaces.entries()) {
    const assets = w.media.filter((item) => item.workspaceId === client.id && !item.src.endsWith(".webm"))
    const contact = contacts[index]

    for (const [i, topic] of campaigns[index].entries()) {
      const offset = i - 6
      const theme = topic.toLowerCase()

      const copy = [
        ["Behind the scenes", "We’re spending this month exploring " + theme + ". " + details[index]],
        [
          "Open house",
          "Join us on the 17th at 10 am for a closer look at " + theme + ". Drop in any time before noon."
        ],
        [
          "Field notes",
          details[index] +
            "\n\nThe session starts at 10 am on the 17th. Bring your questions. Admission is free, and you can bring a friend."
        ],
        ["A look back", "Thanks to everyone who joined us for " + theme + ". What would you like us to cover next?"]
      ]

      for (const [week, [title, body]] of copy.entries()) {
        const date = month(offset, [3, 9, 13, 22][week])
        const asset = assets[(i * 2 + (week === 3 ? 1 : 0)) % assets.length]
        const social = week === 1 || !asset ? "Text" : "Social"
        const format = week === 2 ? "Article" : social
        const channel = { Article: "WordPress", Text: "LinkedIn", Social: "Instagram" }[format]
        const p = createPost(format, client.id, topic + " / " + title, body)
        p.date = localDate(date) + "T10:00"
        p.status = "Published"
        p.channels = [channel]
        p.labels = [topic]
        p.revision = 2

        if (format === "Social") {
          p.asset = asset.id
          p.alt = asset.alt
          p.variants["firstComment-Instagram"] = "More from " + client.name + " " + client.hashtags
        }

        if (format === "Article") {
          p.variants.slug = theme.replaceAll(" ", "-") + "-field-notes"
          p.variants.excerpt = details[index]
        }

        const before = plusDays(date, -2).toISOString()
        const approved = plusDays(date, -1).toISOString()
        p.history = [
          {
            ...postContent.parse(p),
            revision: 1,
            body: week === 1 ? "Join us for " + theme + " on the 17th." : body.split(".")[0] + "."
          }
        ]
        p.approvals = [
          { name: "Maya Reyes", role: "Editor", revision: 2, at: before },
          { name: contact, role: "Reviewer", revision: 2, at: approved }
        ]
        p.delivery = { [channel]: { status: "Published", detail: "Published in the agency demo", revision: 2 } }

        if (week === 1) {
          p.comments = [
            {
              author: contact,
              at: before,
              text: "Please include the start and finish times.",
              private: false,
              replies: [{ author: "Maya Reyes", text: "Added both times.", at: approved }],
              resolved: { by: contact, at: approved }
            }
          ]
          const account = w.accounts.find((a) => a.workspaceId === client.id && a.platform === channel)
          w.conversations.push({
            id: crypto.randomUUID(),
            workspaceId: client.id,
            post: p.id,
            channel,
            kind: "Comment",
            accountId: account?.id,
            name: contacts[(index + i + 1) % contacts.length],
            body: "Can I bring a friend to the open house?",
            reply: "",
            followUps: [
              {
                body: "Of course! Entry is free for both of you.",
                direction: "outbound",
                receivedAt: plusDays(date, 1).toISOString()
              }
            ],
            receivedAt: date.toISOString(),
            sentiment: "Question",
            state: "Done",
            notes: []
          })
        }

        const base = 310 + (index + 1) * 47 + i * 53 + week * 33
        const paid = week === 0 && i % 2 === 0
        highlights.set(p, [
          {
            channel,
            reach: [base, Math.round(base * 0.6), Math.round(base * 0.3), Math.round(base * 0.1)],
            engagements: Math.round(base * 0.12),
            clicks: Math.round(base * 0.05),
            boost: paid ? { reach: [150, 80, 45, 25], spendUsd: 25 } : undefined
          }
        ])
        w.posts.push(p)
      }
    }
  }
}

export function addAgencyReports(w: Organization, now: Date) {
  for (const [i, client] of w.workspaces.entries()) {
    for (let offset = -2; offset >= -6; offset--) {
      const period = monthLabel(new Date(now.getFullYear(), now.getMonth() + offset, 1))
      const sent = new Date(now.getFullYear(), now.getMonth() + offset + 1, 2, 9)
      const topic = campaigns[i][6 + offset]
      w.reports.push({
        id: crypto.randomUUID(),
        workspaceId: client.id,
        period,
        title: topic + " / Monthly report",
        body: "The open house prompted questions about bringing guests. Include admission details in next month’s invitation.",
        recipient: "team@" + client.site + ".example",
        sentAt: localDate(sent),
        sections: ["Reach", "Engagements", "Clicks"],
        snapshot: captureResults(w, client.id, period, sent.toISOString())
      })
    }
  }
}
