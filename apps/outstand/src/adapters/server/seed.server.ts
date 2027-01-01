import { record } from "../../application/recordActivity.ts"
import { cloudProvider } from "../../domain/cloudMedia.ts"
import { postContent, emptyOrganization, type Post, type Organization } from "../../domain/model.ts"
import { createPost, localDate, monday, newWorkspace, plusDays } from "../../domain/posts.ts"
import { monthLabel } from "../../domain/reports.ts"
import { reportSetting } from "../../domain/reportSettings.ts"
import { captureResults } from "../../domain/reportSnapshot.ts"
import { billingExample } from "../../settings/billingPreview.ts"
import { sampleDirectory } from "../../settings/demoMembers.ts"
import { addAgencyHistory, addAgencyReports } from "./agencyHistory.server.ts"
import { seedAnalytics, type Highlight } from "./sampleAnalytics.server.ts"
import { addSampleReport } from "./sampleReport.server.ts"

const catalog = new Map(
  Object.entries({
    "0": "/art/HRNI6.jpg",
    "1": "/art/q9NmF.jpg",
    "2": "/art/M6MdPQ.jpg",
    "3": "/art/BExTu.png",
    "4": "/art/PWuyH.jpg",
    "5": "/art/SMwdX.jpg",
    "6": "/art/faOj9.jpg",
    "7": "/art/T9V1b.jpg",
    "8": "/art/KBxKe.jpg",
    "11": "/art/Ipxza.jpg",
    "12": "/art/ljpu5.jpg",
    "13": "/art/K7GS1n.jpg",
    "15": "/art/SBS0d.jpg",
    "16": "/art/hYOuU.jpg",
    "19": "/art/cmI0E.jpg",
    "20": "/art/oZbqt.jpg",
    "21": "/art/UIjSl.jpg",
    "23": "/art/yyHUh.jpg",
    "24": "/art/BmQtU.jpg",
    "26": "/art/r08ob.jpg",
    "28": "/art/s7NGB.jpg",
    "30": "/art/PT50Y.jpg",
    "32": "/art/g6AtA.jpg",
    "33": "/art/tkGNv.jpg",
    "38": "/art/OJD9u.jpg",
    "39": "/art/Vy94k.jpg"
  })
)

export function demoSeed(agency = false, now = new Date()) {
  const w = emptyOrganization("Maya Reyes")
  w.name = "Bloom Agency"
  w.preferences.plan = "Pro"
  w.preferences.billingExample = JSON.stringify(
    billingExample.parse({
      card: "Visa",
      lastFour: "4242",
      email: "billing@bloomagency.co",
      renewal: "2026-07-01",
      invoices: [
        { date: "2026-06-01", cents: 23400 },
        { date: "2026-05-01", cents: 23400 },
        { date: "2026-04-01", cents: 19500 }
      ],
      upgrade: { workspaces: 2, cost: 5720, credit: 1393 }
    })
  )
  w.preferences.savedSearch = "Cold brew"
  const names = ["Northwind Coffee", "Daybreak Bakery", "Harbor Books", "Mori Matcha", "Vine & Glass", "Sunday Market"]
  const goals = [4, 4, 3, 3, 2, 3]
  const marks = ["coffee", "bakery", "books", "tea", "wine", "market"] as const
  w.workspaces = names.map((name, i) => ({
    ...newWorkspace(name),
    goal: goals[i],
    colors: [["#653e30", "#c05628", "#245a8d", "#537547", "#793b58", "#e4ad35"][i], "#f5efe7", "#182522"],
    writingRules: ["Start with a detail.", "Keep the invitation specific."],
    mark: marks[i],
    commitments: [
      { name: "Instagram", period: "Week" as const, count: Math.max(1, goals[i] - 1) },
      { name: "LinkedIn", period: "Week" as const, count: 2 },
      { name: "Blog article", period: "Month" as const, count: 2 },
      ...(i === 0 ? [{ name: "Reel", period: "Week" as const, count: 1 }] : [])
    ],
    site: name.toLowerCase().replace(/[^a-z]+/g, "") + ".com",
    voice: "Warm, specific and conversational. Write as the people behind the counter.",
    hashtags: "#ShopLocal #BehindTheScenes",
    location: "Portland, Oregon"
  }))
  const northwind = w.workspaces[0]
  w.preferences["request-" + northwind.id] = "Facebook,TikTok,LinkedIn"
  w.preferences["message-" + northwind.id] = "Hi Sam, please connect Northwind’s accounts so we can start scheduling."
  w.preferences["requestName-" + northwind.id] = "Sam Patel"
  w.preferences["requestPreview-" + northwind.id] = "Facebook"
  w.preferences["connectEmail-" + northwind.id] = "sam@northwindcoffee.example"
  w.preferences.sampleProfileEmail = "maya@bloomagency.co"
  w.preferences[northwind.id + "Show results to reviewers"] = "yes"
  w.preferences[northwind.id + "Require approval for boosts"] = "yes"
  w.preferences[northwind.id + "Review suggested auto-replies"] = "yes"
  w.preferences[northwind.id + "Approval workflow"] = "In order"
  w.preferences[northwind.id + "Applies to"] = "Instagram and Facebook"
  w.preferences[northwind.id + "Remind after"] = "48 hours"
  w.preferences[northwind.id + "approvers"] = "jordan@example.com, alex@example.com"
  w.preferences[northwind.id + "Who must approve?"] = "Everyone listed"

  const notifications = [
    ["Approval requests", "In app", "Email", "Slack"],
    ["Changes and approvals", "In app", "Email", "Slack"],
    ["Comments and mentions", "In app", "Email", "Slack"],
    ["Publishing results", "In app", "Email"],
    ["Disconnected accounts", "In app", "Email"],
    ["New messages", "In app"]
  ]

  for (const [event, ...channels] of notifications) {
    for (const channel of channels) {
      w.preferences["notify-" + northwind.id + event + channel] = "yes"
    }
  }

  northwind.voice =
    "Write like the person behind the bar on a quiet morning. Be warm and specific. Credit growers by name and describe flavor in everyday language."
  northwind.tones = ["Warm", "Unhurried", "Lightly witty"]
  northwind.hashtagSets = [
    { name: "Everyday", value: "#NorthwindCoffee   #SlowMornings   #PortlandCoffee" },
    { name: "New roasts", value: "#SingleOrigin   #Guji   #NewRoast" }
  ]
  northwind.savedLocations = [
    { name: "Division St", value: "3014 SE Division St, Portland" },
    { name: "Pike Street", value: "1501 Pike St, Seattle" },
    { name: "Pearl District", value: "16 NW 11th Ave, Portland" },
    { name: "Main Street", value: "2615 Main St, Vancouver" }
  ]
  w.preferences["sampleLocations-" + northwind.id] = northwind.savedLocations
    .filter(({ name }) => name !== "Main Street")
    .map(({ name, value }) => name + " / " + value)
    .join("\n")
  northwind.writingRules = [
    "Name the farm for every single origin.",
    "Use sentence case in headlines.",
    "Avoid more than one emoji per caption.",
    "Avoid words like “cheap” or “deal.”"
  ]
  northwind.voiceExamples = [
    "Our Guji natural just landed. Think blueberry, jasmine and the last bit of honey at the bottom of the jar. On the bar from Friday."
  ]
  northwind.colors = ["#38241a", "#b56846", "#f4dcbf", "#788664", "#faf4ec", "#272320"]
  const week = monday(now)
  const monthStart = localDate(new Date(now.getFullYear(), now.getMonth(), 1))
  const currentMinute = localDate(now) + "T" + now.toTimeString().slice(0, 5)

  function add(
    workspaceIndex: number,
    day: number,
    photo: number,
    title: string,
    status: Post["status"],
    body: string,
    format: Post["format"] = "Social",
    at?: string
  ) {
    const c = w.workspaces[workspaceIndex]
    const p = createPost(format, c.id, title, body)
    const hours = ["09:00", "07:00", "11:00", "14:00", "16:00", "08:00"]
    const preferred = workspaceIndex === 0 && day === 4 ? "15:00" : hours[workspaceIndex]
    const time = at ?? (day === 2 ? "09:00" : preferred)
    p.date = localDate(plusDays(week, day)) + "T" + time

    // Each client's published example for this week supplies the current report,
    // even when Monday fell in the previous month or its usual slot is still ahead.
    if (status === "Published" && day >= 0) {
      if (p.date < monthStart) {
        p.date = monthStart + "T" + time
      }

      if (p.date > currentMinute) {
        p.date = currentMinute
      }
    }

    p.status = status

    if (photo >= 0) {
      const src = catalog.get(String(photo))

      if (src) {
        const asset = { id: crypto.randomUUID(), name: title, workspaceId: c.id, src, alt: title, pinned: day === 0 }
        w.media.push(asset)
        p.asset = asset.id
        p.alt = title
      }
    }

    w.posts.push(p)

    return p
  }

  const brew = add(
    0,
    2,
    0,
    "Cold brew season",
    "In review",
    "The first pour of summer. Our cold brew steeps for 18 hours, then goes straight over ice. Find it at all four cafés from Wednesday.\n\n#NorthwindCoffee #ColdBrew"
  )

  brew.variants.Instagram =
    "Cold brew is back on Wednesday. Steeped for 18 hours and poured over ice at all four Northwind cafés.\n\n#NorthwindCoffee #ColdBrew"
  brew.variants.firstComment = "Which café will we see you at this week?"
  brew.labels = ["Summer menu"]
  brew.variants.location = "Pearl District, Portland"
  brew.variants.auto = "on"
  brew.variants.keywords = "price, cost, how much"
  brew.variants.replyType = "Suggested reply"
  brew.variants.reply = "Our 12 oz bag is $18. Which roast would you like to try?"
  brew.alt = "A glass of iced cold brew on a sunlit wooden table, with a long shadow stretching to the left."
  brew.variants.X = "Cold brew is back on Wednesday. Find it at all four cafés, poured over ice after an 18-hour steep."
  brew.history = ["Cold brew is back at two cafés.", "Our summer menu is nearly here."].map((body, i) => ({
    ...postContent.parse(brew),
    body,
    revision: 2 - i
  }))
  brew.revision = 3
  brew.notes = [
    "We’ve updated the offer to include all four cafés.",
    "Wait for Jordan to confirm the date before sharing."
  ]

  const summer = add(
    0,
    3,
    -1,
    "New summer hours",
    "In review",
    "We’re opening an hour earlier this summer.\n\nStarting June 15, all four cafés open at 6 AM on weekdays.\n\nWhat’s the first thing you’d order?",
    "Text",
    "18:00"
  )

  const baristas = add(
    0,
    0,
    7,
    "Meet our baristas",
    "Published",
    "Meet Leo, the steady hand behind your morning latte. Ask him about our new house roast.",
    "Social",
    "08:30"
  )

  baristas.labels = ["Team"]

  const latte = add(
    0,
    4,
    5,
    "Oat latte hour",
    "In review",
    "A little vanilla and a lot of ice. Join us after lunch for an oat latte."
  )

  add(
    0,
    6,
    -1,
    "A slower way to brew",
    "Draft",
    [
      "The best cold brew starts the night before. Here’s how our baristas make a smooth, sweet concentrate with a jar and a little patience.",
      "## Start with a coarse grind",
      "We use our Huila beans for their cocoa finish. Grind 100 grams a little coarser than you would for a French press. Tip the grounds into a clean jar and pour in 600 grams of cool water.",
      "## Let time do the work",
      "Stir gently until every ground is wet. Cover the jar and let it rest in the fridge for 18 hours. Strain it through a paper filter in the morning.",
      "To serve, pour equal parts concentrate and water over ice. We like it with a splash of oat milk."
    ].join("\n\n"),
    "Article",
    "08:00"
  )
  add(
    2,
    4,
    28,
    "Author Q&A",
    "In review",
    "Join us in the shop on Saturday to meet the author. Bring your questions.",
    "Article",
    "18:30"
  )

  const hours = add(
    4,
    3,
    -1,
    "Tasting notes",
    "In review",
    "Friday’s flight features three Oregon pinots. Come by at six.",
    "Text",
    "11:00"
  )

  hours.channels = ["LinkedIn", "X"]
  hours.variants.accountType = "Company page"

  const interview = add(
    2,
    5,
    -1,
    "Behind the book with Lily Chen",
    "In review",
    "Lily wrote the first draft on the bus to work. We asked her how a ten-minute commute became the setting for her new novel.",
    "Article",
    "16:00"
  )

  interview.variants.author = "Nora Mills"
  interview.variants.category = "Author interviews"

  const lineup: [number, number, number, string, Post["status"], string?][] = [
    [1, 0, 21, "Fresh croissants", "Published"],
    [1, 2, 12, "Fresh from the oven", "Scheduled"],
    [1, 4, 6, "Weekend specials", "Scheduled", "17:00"],
    [1, 6, 33, "Sunday brunch", "Approved", "10:30"],
    [2, 1, 30, "Staff picks", "Published"],
    [3, 0, 19, "Inside the tea room", "Published"],
    [3, 1, 11, "How to whisk", "On hold"],
    [3, 10, 15, "Tea guide", "On hold"],
    [4, 1, 39, "Meet the makers", "Published"],
    [4, 11, 20, "Friday tasting", "Draft"],
    [5, 0, 24, "Sunday stalls", "Published"],
    [5, 3, 38, "Meet the growers", "Scheduled", "16:00"],
    [5, 5, 13, "Market hours", "Scheduled", "09:00"]
  ]

  for (const [c, d, photo, title, status, at] of lineup) {
    add(c, d, photo, title, status, title + " at " + names[c] + ". Visit us in Portland this week.", "Social", at)
  }

  add(3, 2, -1, "Tea, two ways", "Draft", "Hot or iced? Tell us your favorite in the comments.", "Text", "14:00")
  const event = add(0, 0, 28, "Weekend pour-over", "Draft", "Bring a friend to the pour-over bar this weekend.")
  event.date = ""
  event.labels = ["Events"]

  const roast = add(
    0,
    0,
    15,
    "Huila, Colombia",
    "Draft",
    "New on the shelf this week, a coffee from the hills of Huila."
  )

  roast.date = ""
  roast.labels = ["Roasts"]

  add(
    0,
    -26,
    1,
    "Morning coffee",
    "Published",
    "Ask the team for a slower pour next time you visit.",
    "Social",
    "06:30"
  )
  add(
    0,
    -19,
    -1,
    "Saturday hours",
    "Published",
    "The doors open at 7 AM this Saturday. See you for breakfast.",
    "Text",
    "07:00"
  )
  add(
    0,
    -12,
    2,
    "A taste of Huila",
    "Published",
    "Cocoa, almonds and a touch of orange. Try our new single origin this week.",
    "Social",
    "13:30"
  )

  w.preferences.sampleDirectory = JSON.stringify(
    sampleDirectory.parse([
      {
        name: "Sam Lee",
        email: "sam@bloomagency.test",
        role: "Admin",
        lastSeen: new Date(now.getTime() - 7200000).toISOString()
      },
      {
        name: "Jordan Lee",
        email: "jordan@northwind.test",
        role: "Member",
        workspaceId: northwind.id,
        lastSeen: plusDays(now, -1).toISOString()
      },
      {
        name: "Theo Park",
        email: "theo@mori.test",
        role: "Member",
        workspaceId: w.workspaces[3].id,
        lastSeen: plusDays(now, -5).toISOString()
      },
      {
        name: "Ana Ruiz",
        email: "ana@vine.test",
        role: "Member",
        workspaceId: w.workspaces[4].id,
        lastSeen: plusDays(now, -8).toISOString()
      },
      {
        name: "Ana Ortiz",
        email: "ana@northwind.test",
        role: "Reviewer",
        workspaceId: northwind.id,
        status: "Pending"
      },
      {
        name: "Leo Park",
        email: "leo@daybreak.test",
        role: "Contributor",
        workspaceId: w.workspaces[1].id,
        status: "Pending"
      },
      { name: "Kit Chen", email: "kit@mori.test", role: "Editor", workspaceId: w.workspaces[3].id, status: "Expired" }
    ])
  )

  const topics = [
    ["Coffee at home", "Our roaster’s notebook", "Saturday cupping", "Bean subscriptions", "Decaf after dark"],
    [
      "A better sourdough starter",
      "Pastry workshop",
      "Our first rye loaf",
      "Weekend preorders",
      "Meet our pastry team"
    ],
    ["New arrivals in fiction", "Book club picks", "Local voices", "Summer reading list", "Poetry night"],
    ["Choosing a matcha bowl", "Tea farm visit", "Matcha at home", "A fresh harvest", "Whisking workshop"],
    ["Pairing guide", "Vineyard tour", "A glass of rosé", "Cellar notes", "Winemaker dinner"],
    ["Market map", "Stallholder stories", "From farm to table", "Opening weekend", "Summer night market"]
  ]

  for (const [i, titles] of topics.entries()) {
    const [guide, story, feature, update, event] = titles

    if (i !== 0) {
      add(
        i,
        -25,
        -1,
        guide,
        "Published",
        "We’ve collected the questions you ask us most often. Here are our tips for getting started.",
        "Article"
      )
      add(i, -17, -1, story, "Published", "Behind the scenes with our Portland team this week.", "Text")
    }

    const recent = add(
      i,
      -5,
      -1,
      feature,
      "Published",
      "See what’s new this week at " + names[i] + ". Stop by on Saturday to meet the team.",
      "Text",
      i === 0 ? "16:30" : undefined
    )

    recent.channels = ["LinkedIn", "Facebook"]

    if (!w.posts.some((p) => p.workspaceId === recent.workspaceId && p.status === "In review")) {
      add(
        i,
        8,
        -1,
        event,
        "In review",
        "Join us next Tuesday at 5 pm for " + event.toLowerCase() + ". Reserve a spot at the counter by Monday.",
        "Text"
      )
    }

    const revision = add(
      i,
      10,
      -1,
      update,
      "Changes requested",
      "Here’s what to expect at " + names[i] + " next week.",
      "Text"
    )

    revision.notes = ["Please include a link to the full schedule before sharing."]
    add(i, 12, -1, story + " in pictures", "Approved", "A look back at our favorite moments this month.", "Article")
    add(i, 14, -1, "Monday opening times", "Scheduled", "We’ll be open from 9 am next Monday. See you then.", "Text")
  }

  type Account = Organization["accounts"][number]

  const profiles: Omit<Account, "id" | "workspaceId">[] = [
    { platform: "Facebook", name: northwind.name, state: "Disconnected", inbox: "Replies and DMs" },
    {
      platform: "TikTok",
      name: "@northwindcoffee",
      state: "Sample",
      expiresAt: plusDays(now, 3).toISOString(),
      inbox: "Comments"
    },
    { platform: "Instagram", name: "@northwindcoffee", state: "Sample", inbox: "Replies and DMs" },
    { platform: "LinkedIn", name: "Northwind Coffee Co.", state: "Sample", inbox: "Comments" },
    { platform: "X", name: "@northwindpdx", state: "Sample", inbox: "Not available" },
    { platform: "YouTube", name: northwind.name, state: "Sample", inbox: "Comments" },
    { platform: "Pinterest", name: "Northwind Pins", state: "Pending", inbox: "Not available" },
    { platform: "WordPress", name: northwind.name, state: "Sample" }
  ]

  for (const c of w.workspaces) {
    const accounts =
      c === northwind
        ? profiles
        : ["Instagram", "Facebook", "LinkedIn", "X", "WordPress"].map((platform) => ({
            platform,
            name: c.name,
            state: "Sample"
          }))

    for (const profile of accounts) {
      w.accounts.push({ id: crypto.randomUUID(), workspaceId: c.id, ...profile })
    }
  }

  const poster = {
    id: crypto.randomUUID(),
    workspaceId: northwind.id,
    name: "Meet our team",
    src: "/art/ebjYK.png",
    alt: "A barista pouring milk into a cup of coffee",
    pinned: false
  }

  w.media.push(poster)
  const story = add(0, 2, -1, "Behind the bar", "Draft", "A morning behind the bar at Northwind Coffee.")
  story.date = ""
  story.video = true
  story.asset = poster.id
  story.alt = poster.alt
  story.channels = ["Instagram"]
  story.variants.videoSrc = "/art/behind-the-bar.webm"

  for (const [i, c] of w.workspaces.entries()) {
    const images = w.media.filter((m) => m.workspaceId === c.id && m.id !== poster.id)

    if (c.id === northwind.id) {
      images.unshift(poster)
    }

    for (const [j, m] of images.slice(0, 2).entries()) {
      const clip = add(
        i,
        -9 - j,
        -1,
        m.name + " behind the scenes",
        "Published",
        m.alt,
        "Social",
        i === 0 ? ["11:30", "14:30"][j] : undefined
      )

      clip.video = true
      clip.asset = m.id
      clip.alt = m.alt
      clip.channels = ["Instagram"]
    }
  }

  const article = w.posts.find((p) => p.format === "Article")

  if (article) {
    article.variants = {
      blog: "Northwind Journal",
      category: "Brew guides",
      author: "Leo Park",
      tags: "Cold brew, How to",
      slug: "a-slower-way-to-brew"
    }
    article.history = ["Steep the coffee overnight and serve over ice.", "Start with a coarse grind."].map(
      (body, i) => ({ ...postContent.parse(article), body, revision: 2 - i })
    )
    article.revision = article.history.length + 1
    article.comments = [
      { author: "Maya Reyes", text: "Can you check the brewing time?", at: now.toISOString(), private: false },
      {
        author: "Jordan Lee",
        text: "Confirmed with Leo. It’s 18 hours in the fridge, so this version is ready.",
        at: now.toISOString(),
        private: false
      }
    ]

    const planned = add(
      0,
      10,
      -1,
      "Notes from Huila",
      "Scheduled",
      "Our first visit to the farm behind our favorite single origin.",
      "Article"
    )

    planned.variants = { ...article.variants, slug: "notes-from-huila" }

    const webflow = add(
      0,
      9,
      -1,
      "Meet the roaster",
      "Draft",
      "Meet Ana, the person who brings out the cocoa notes in our single origin.",
      "Article"
    )

    const shopify = createPost("Article", northwind.id, article.title, article.body)
    shopify.channels = ["Shopify"]
    shopify.variants = { ...article.variants, blog: "Brew guides" }
    w.posts.push(shopify)
    webflow.channels = ["Webflow"]
    webflow.variants = { collection: "Journal posts", author: "Leo Park" }
    webflow.body +=
      "\n\nEach morning starts at the sample table. Before she switches on the roaster, Ana tastes yesterday’s batch and writes down what changed as it cooled.\n\nA little cocoa, a hint of orange and a clean finish. Those are the notes she looks for in the first beans from Huila.\n\nStop by on Friday to taste two batches side by side and ask Ana how she chooses a roast."
  }

  baristas.history = ["Meet Leo, the first one through the door.", "Meet the team at Northwind Coffee."].map(
    (body, i) => ({ ...postContent.parse(baristas), body, revision: 2 - i })
  )
  baristas.revision = baristas.history.length + 1
  const revision = baristas.revision

  baristas.approvals = [
    { name: "Jordan Lee", role: "Reviewer", revision },
    { name: "Ana Ortiz", role: "Reviewer", revision }
  ]
  baristas.delivery = {
    Instagram: { status: "Published", detail: "Published", revision },
    LinkedIn: { status: "Published", detail: "Published", revision },
    Facebook: { status: "Failed", detail: "Sign-in expired", revision },
    X: { status: "Failed", detail: "Duplicate caption", revision }
  }

  add(0, -2, 1, "Weekend pour-over", "On hold", "Enjoy a slow Sunday with a single origin pour-over.")

  for (const [i, c] of w.workspaces.entries()) {
    const source = w.media.find((m) => m.workspaceId === c.id)

    if (!source) {
      continue
    }

    const post = add(
      i,
      -11,
      -1,
      topics[i][0] + " in photos",
      "Published",
      source.alt,
      "Social",
      i === 0 ? "18:00" : undefined
    )

    post.asset = source.id
    post.alt = source.alt
    post.channels = ["Instagram", "Facebook"]
  }

  const carousel = add(0, -11, -1, "Cold brew season", "Published", brew.body)
  carousel.asset = brew.asset
  carousel.alt = brew.alt
  carousel.channels = ["Instagram", "Facebook"]

  const pour = add(
    0,
    -7,
    2,
    "The perfect pour",
    "Published",
    "A little less foam, a slower pour. Watch Jo finish a rosetta at our Pearl District café. Book a Saturday class at the link in our bio.",
    "Social",
    "15:00"
  )

  pour.video = true
  pour.channels = ["Instagram"]

  const team = add(
    0,
    -6,
    7,
    "Meet our baristas",
    "Published",
    "Meet Mina, the first one through the door every morning. Her pick is a short oat latte. Find your nearest café on our website.",
    "Social",
    "10:00"
  )

  team.video = true
  team.channels = ["Instagram", "Facebook"]

  const highlights = new Map<Post, Highlight[]>([
    [pour, [{ channel: "Instagram", reach: [14000, 9500, 6200, 3900, 2600, 1800], engagements: 1900, clicks: 503 }]],
    [
      team,
      [
        { channel: "Instagram", reach: [12700, 8500, 4700, 3100, 2000, 1000], engagements: 1600, clicks: 387 },
        { channel: "Facebook", reach: [1000, 400, 250, 180, 120, 50], engagements: 100, clicks: 23 }
      ]
    ],
    [
      carousel,
      [
        {
          channel: "Instagram",
          reach: [10000, 8000, 6000, 5000, 7000, 7000, 5000, 5000, 3000, 2000],
          impressions: 87400,
          boost: { reach: [0, 0, 0, 0, 6000, 5000, 4000, 3000, 2000, 0], spendUsd: 120 },
          engagements: 3600,
          clicks: 491
        },
        {
          channel: "Facebook",
          reach: [4000, 4000, 3000, 2000, 4000, 3000, 3000, 2000, 2000, 1000],
          impressions: 40600,
          engagements: 1560,
          clicks: 291
        }
      ]
    ]
  ])

  if (agency) {
    addAgencyHistory(w, now, highlights)
  }

  seedAnalytics(w, highlights, now)

  const notices: [number, string, string, string, string, string][] = [
    [0, "Facebook disconnected. Check the next post.", "Reconnect", "11.01", "38 min ago", "Accounts"],
    [2, "Waiting for approval on the author Q&A", "Review", "07.01", "Due tomorrow", "Approvals"],
    [3, "A client left feedback on the tea guide", "View comment", "08.01", "12 min ago", "Feedback"],
    [0, "Meet our baristas failed on Facebook", "Fix post", "06.04", "Sign-in expired", "Failed"],
    [0, "The X caption needs an edit", "Edit post", "06.05", "Duplicate copy", "Failed"],
    [0, "Weekend pour-over missed its time", "Review times", "06.11", "On hold", "Accounts"],
    [3, "How to whisk is on hold", "Check accounts", "11.01", "On hold", "Accounts"],
    [0, "Cold brew season is ready to review", "Review", "07.02", "Due tomorrow", "Approvals"],
    [0, "Check the oat latte caption", "Review", "07.01", "This week", "Approvals"],
    [1, "The client requested a change", "See changes", "07.01", "Next week", "Approvals"],
    [4, "Check the tasting notes", "Review", "07.01", "This week", "Approvals"],
    [5, "A market post needs approval", "Review", "07.01", "Next week", "Approvals"],
    [1, "Noah asked about the morning buns", "Open inbox", "08.01", "Today", "Inbox"],
    [4, "Lena asked about the tasting", "Open inbox", "08.01", "Today", "Inbox"],
    [5, "Nina asked for a market map", "Open inbox", "08.01", "Today", "Inbox"]
  ]

  w.alerts = notices.map(([i, title, action, destination, time, kind]) => ({
    id: crypto.randomUUID(),
    workspaceId: w.workspaces[i].id,
    title,
    action,
    destination,
    time,
    kind,
    read: false
  }))

  w.alerts.push({
    id: crypto.randomUUID(),
    workspaceId: northwind.id,
    title: "Maya mentioned you in Cold brew season",
    action: "View comment",
    destination: "07.02",
    time: "Yesterday",
    kind: "Mentions",
    read: true
  })

  const conversations: [number, string, string, string, string?][] = [
    [
      0,
      "Jordan Park",
      "Ordered two oat lattes this week and both were lukewarm. Is the machine okay?",
      "Hi Jordan, thanks for telling us. We’re sorry about the lukewarm lattes. We’ve tuned up the machine at Mission St and your next oat latte is on us. Just show this comment at the bar.",
      "The Mission St steam wand was recalibrated Monday. Offer a free drink."
    ],
    [3, "Sam Lee", "Are there any places left for the tea tasting?", ""],
    [
      2,
      "Lex Rivera",
      "Can I bring my own copy for the author to sign?",
      "Yes, bring it along. The signing starts at 6 pm."
    ],
    [1, "Noah Patel", "What time do the morning buns come out of the oven?", "The first batch is ready at 7 am."],
    [4, "Lena Ortiz", "Will you have alcohol-free pairings on Friday?", ""],
    [5, "Nina Holt", "Where can I find the weekend market map?", ""],
    [
      0,
      "Priya Shah",
      "Could you cater a breakfast for 40 people this Saturday morning?",
      "Hi Priya! We can cater for 40, including dairy-free options. What’s the venue address and when should we arrive?",
      "We can take one more Saturday order. Confirm the venue first."
    ],
    [1, "Ty Reed", "Can I order a dozen croissants for pickup on Saturday?", ""],
    [2, "Alex Clark", "Do you ship signed copies out of state?", ""],
    [3, "Jo Kim", "Which whisk would you recommend for a beginner?", ""],
    [4, "Oliver Moss", "Is the terrace open for tasting flights?", ""],
    [5, "Em Rivera", "Are you accepting new stall applications?", ""]
  ]

  summer.labels = ["News"]
  latte.labels = ["Summer menu", "Events"]
  brew.clientReview = ["Instagram", "Facebook"]
  summer.clientReview = ["LinkedIn", "X"]
  latte.clientReview = ["Instagram", "Facebook"]

  function deadline(day: number, hour: number) {
    const date = plusDays(now, day)
    date.setHours(hour, 0, 0, 0)

    return date.toISOString()
  }

  brew.reviewBy = deadline(0, 16)
  summer.reviewBy = deadline(1, 12)
  latte.reviewBy = deadline(2, 15)
  summer.approvals = [
    { name: "Ana Ortiz", role: "Reviewer", revision: 3 },
    { name: "Sam Lee", role: "Editor", revision: 3 }
  ]
  summer.history = [
    summer.body.replace("6 AM", "7 AM"),
    "Longer days, earlier starts. Summer hours begin June 15."
  ].map((body, i) => ({ ...postContent.parse(summer), body, revision: 2 - i }))
  summer.revision = 3
  summer.previousApproval = Object.fromEntries(
    summer.channels.map((channel) => [
      channel,
      { revision: 2, caption: summer.history[0].body, firstComment: "", mediaChanged: false }
    ])
  )
  summer.comments = [
    {
      author: "Maya Reyes",
      text: "The new hours apply to weekdays only.",
      private: false,
      at: new Date(now.getTime() - 7200000).toISOString()
    },
    {
      author: "Ana Ortiz",
      text: "Thanks for updating this. Looks good to me.",
      private: false,
      at: new Date(now.getTime() - 3600000).toISOString()
    }
  ]
  brew.comments = brew.notes.map((text, i) => ({
    author: i ? "Sam Lee" : "Maya Reyes",
    text,
    private: !!i,
    at: new Date(now.getTime() - (i + 1) * 3600000).toISOString()
  }))
  brew.notes = []
  const received = (minutes: number) => new Date(now.getTime() - minutes * 60000).toISOString()

  for (const [i, [index, name, body, reply, note]] of conversations.entries()) {
    const workspaceId = w.workspaces[index].id
    const comment = i < 6

    const post = comment
      ? w.posts.find(
          (p) => p.workspaceId === workspaceId && p.status === "Published" && p.channels.includes("Instagram")
        )
      : undefined

    w.conversations.push({
      id: crypto.randomUUID(),
      workspaceId,
      contact: String(i),
      name,
      channel: comment ? "Instagram" : "Facebook",
      kind: comment ? "Comment" : "Direct message",
      post: post?.id,
      body,
      reply,
      notes: note ? [note] : [],
      sentiment: i === 0 ? "Negative" : "Question",
      state: "Open",
      receivedAt: received(4 + i * 13)
    })
  }

  const firstChat = w.conversations[0]
  w.preferences["resolve-reply-" + firstChat.id] = "yes"
  firstChat.profile = { handle: "@jordanpdx", location: "San Francisco", followingSince: "2024-03-01" }
  firstChat.subject = "Two lukewarm lattes this week…"
  firstChat.receivedAt = received(24)
  firstChat.followUps = [{ body: "I love this place. I just wanted to let you know.", receivedAt: received(12) }]
  const catering = w.conversations[6]
  catering.profile = { handle: "Facebook Messenger", location: "Portland", followingSince: "2025-01-01" }
  catering.subject = "Could you cater for 40 people?"
  catering.receivedAt = received(36)
  catering.followUps = [
    { body: "It’ll be near the downtown library. We need a few dairy-free options too.", receivedAt: received(24) }
  ]
  const lattePost = createPost("Social", latte.workspaceId, latte.title, latte.body)
  lattePost.status = "Published"
  lattePost.asset = latte.asset
  lattePost.alt = latte.alt
  lattePost.channels = ["Instagram"]
  lattePost.date = localDate(plusDays(now, -34)) + "T10:00"
  w.posts.push(lattePost)
  firstChat.post = lattePost.id

  const contacts = [
    ["Leo Martins", "I’m still waiting for my refund.", "Negative", "Instagram", 60],
    ["Ana Ruiz", "How fine should the grind be?", "Question", "TikTok", 120],
    ["Luna Hayes", "Are you open this weekend?", "Question", "Facebook", 180],
    ["Kit Chen", "The new roast is delicious!", undefined, "Instagram", 300],
    ["Sam Okafor", "See you at the tasting.", undefined, "LinkedIn", 1440],
    ["Ken Silva", "Is the blue mug still available?", undefined, "Instagram", 1500]
  ] as const

  for (const [name, body, sentiment, channel, minutes] of contacts) {
    w.conversations.push({
      id: crypto.randomUUID(),
      workspaceId: latte.workspaceId,
      contact: crypto.randomUUID(),
      name,
      channel,
      kind: "Comment",
      body,
      reply: "",
      notes: [],
      state: "Open",
      receivedAt: received(minutes),
      sentiment
    })
  }

  for (const [contact, topics] of [
    [firstChat, ["Cold brew tasting", "Oat milk options"]],
    [catering, ["Holiday catering", "Pastry selection"]]
  ] as const) {
    for (const [index, subject] of topics.entries()) {
      w.conversations.push({
        id: crypto.randomUUID(),
        workspaceId: northwind.id,
        contact: contact.contact,
        profile: contact.profile,
        name: contact.name,
        channel: contact.channel,
        kind: "Direct message",
        subject,
        body: index ? "Thanks for checking the ingredients." : "Could you send us the schedule?",
        reply: "",
        notes: [],
        state: "Done",
        receivedAt: received((index ? 60 : 16) * 1440)
      })
    }
  }

  w.conversations.push({
    id: crypto.randomUUID(),
    workspaceId: northwind.id,
    name: "Cam Watts",
    channel: "YouTube",
    kind: "Comment",
    body: "How much is a bag of the new roast?",
    reply: "A 12 oz bag is $18. You can pick one up at any of our four cafés. Which roast would you like to try?",
    notes: [],
    state: "Later",
    receivedAt: received(170)
  })

  const insights = [
    [
      "Behind the counter",
      "The barista portraits sparked questions about the team. Follow up with a short guide to brewing at home."
    ],
    ["From oven to counter", "Customers asked about the morning bake. Put pickup times in the next pastry post."],
    [
      "Reading together",
      "The author event drew questions from readers outside Portland. Include mail order details next time."
    ],
    ["Tea room visits", "Visitors asked about upcoming tastings. Pin the class calendar to the profile."],
    [
      "A seat at the tasting table",
      "Guests asked about the Friday menu. Include the full pairing list with the next invitation."
    ],
    ["A guide to the stalls", "Shoppers are looking for the market map. Link it from the next vendor roundup."]
  ]

  for (const [i, c] of w.workspaces.entries()) {
    const workspaceId = c.id

    for (const [j, state] of (["Later", "Done"] as const).entries()) {
      if (i === 0 && state === "Done") {
        continue
      }

      const name = conversations[i][1]
      w.conversations.push({
        id: crypto.randomUUID(),
        workspaceId,
        contact: String(i),
        name,
        channel: "Instagram",
        kind: "Direct message",
        body: j ? "Thanks for the directions. We found you!" : "Will you be open on the next public holiday?",
        reply: "",
        notes: j ? [] : ["Confirm hours with the client before replying."],
        state,
        receivedAt: received(600 + i * 17 + j * 1500)
      })
    }

    const [title, body] = insights[i]
    const period = (offset: number) => monthLabel(new Date(now.getFullYear(), now.getMonth() + offset, 1))
    const sections = ["Reach", "Engagements", "Clicks"]
    const reportId = crypto.randomUUID()

    if (workspaceId === northwind.id) {
      w.preferences[reportSetting(reportId, "target")] = "4500"
      w.preferences[reportSetting(reportId, "nextSteps")] =
        "Pair the brewing guide with a short text post that links to the recipe. Compare its clicks with the barista portraits."
    }

    w.reports.push({
      id: reportId,
      workspaceId,
      title,
      body,
      period: period(0),
      recipient: i % 2 ? "team@" + c.site + ".example" : "",
      delivery: i % 2 ? localDate(new Date(now.getFullYear(), now.getMonth() + 1, 1)) : undefined,
      sections
    })
    w.reports.push({
      id: crypto.randomUUID(),
      workspaceId,
      title: "Monthly performance",
      body: "A breakdown of reach and engagement across our channels.",
      period: period(-1),
      recipient: "team@" + c.site + ".example",
      sections,
      snapshot: captureResults(
        w,
        workspaceId,
        period(-1),
        new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
      ),
      sentAt: localDate(new Date(now.getFullYear(), now.getMonth(), 1))
    })
  }

  for (const [i, c] of w.workspaces.entries()) {
    const post = createPost("Text", c.id, insights[i][0], insights[i][1])
    w.posts.push(post)
  }

  for (const [i, title] of [[3, "Cold brew over ice"]] as const) {
    const src = catalog.get(String(i))

    if (src) {
      w.media.push({
        id: crypto.randomUUID(),
        workspaceId: brew.workspaceId,
        name: title,
        alt: "Pouring cold brew over ice",
        src,
        pinned: true
      })
    }
  }

  brew.gallery = [1, 2, 3].flatMap((n) =>
    w.media
      .filter((m) => m.workspaceId === brew.workspaceId && m.src === catalog.get(String(n)))
      .slice(0, 1)
      .map((m) => m.id)
  )

  carousel.gallery = brew.gallery

  const menu = [
    [0, "Cold brew"],
    [5, "Iced latte"],
    [8, "Roast launch"],
    [19, "Matcha"],
    [11, "Cold brew bottle"],
    [21, "Pastry special"],
    [2, "Flat white"],
    ["video", "Pouring milk"],
    [16, "Rosetta"],
    [33, "Brunch"]
  ] as const

  const summerMenu = menu.flatMap(([n, name]) => {
    const src = n === "video" ? story.variants.videoSrc : catalog.get(String(n))

    if (!src) {
      return []
    }

    const item = w.media.find((m) => m.workspaceId === brew.workspaceId && m.src === src)

    return [
      {
        id: item?.id ?? crypto.randomUUID(),
        src,
        name,
        alt: n === "video" ? story.alt : item?.alt || name,
        workspaceId: brew.workspaceId,
        folder: "Summer menu",
        pinned: n === 0 || n === 19
      }
    ]
  })

  const otherMedia = w.media.filter((m) => !summerMenu.some((p) => p.id === m.id))
  northwind.cloudLibrary = {
    connected: ["Google Drive", "Google Photos"],
    files: summerMenu.flatMap(({ name, src, folder }, index) =>
      src.endsWith(".jpg")
        ? [
            {
              id: crypto.randomUUID(),
              provider: cloudProvider.options[index % 2],
              name: name + ".png",
              folder,
              version: 1,
              src: src.replace(".jpg", ".png")
            }
          ]
        : []
    )
  }

  const folders = ["Cafés", "Team", "Product shots"]
  w.media = [
    ...summerMenu,
    ...w.workspaces.flatMap((workspace) => {
      const items = otherMedia.filter((item) => item.workspaceId === workspace.id)

      return items.map((item, index) => ({ ...item, folder: folders[index % folders.length] }))
    })
  ]

  northwind.cover = crypto.randomUUID()
  w.media.push({
    id: northwind.cover,
    workspaceId: northwind.id,
    name: "Northwind storefront",
    alt: "The entrance to Northwind Coffee",
    src: "/art/otCY4.png",
    folder: "Cafés",
    pinned: false
  })

  type ScheduleEntry = [number, number, string, Post["status"], Post["format"]?, boolean?]

  const calendar: ScheduleEntry[][] = [
    [
      [1, 7, "Fresh croissants", "Approved"],
      [5, 8, "Early birds", "Approved"],
      [0, 9, "Cold brew tips", "Approved", "Article"],
      [4, 14, "The tasting list", "Approved", "Text"],
      [2, 17, "Book club", "Approved"]
    ],
    [
      [3, 8, "How to whisk", "Approved"],
      [1, 9, "Class calendar", "Approved", "Text"],
      [2, 11, "Reading tips", "Scheduled", "Text"],
      [5, 14, "Meet the farm", "In review"]
    ],
    [
      [0, 8, "New hours", "Scheduled", "Text"],
      [0, 9, "Cold brew season", "Scheduled"],
      [1, 9, "Fresh from the oven", "Scheduled"],
      [2, 9, "Books for the beach", "In review", "Text"],
      [3, 9, "Strawberry matcha", "Scheduled"],
      [4, 9, "Tasting notes", "In review", "Text"],
      [5, 9, "Meet the growers", "Scheduled"],
      [0, 10, "Our house roast", "Scheduled"],
      [0, 11, "Our baristas", "In review", "Social", true],
      [0, 13, "Espresso", "Changes requested"],
      [0, 15, "Oat latte", "Scheduled"],
      [0, 16, "A slower brew", "In review", "Article"]
    ],
    [
      [2, 7, "Summer reads", "Scheduled"],
      [1, 9, "Baking class", "Scheduled"],
      [4, 13, "Oregon pinot", "Draft", "Text"],
      [3, 18, "Evening tea", "Scheduled"]
    ],
    [
      [1, 9, "Pastry box", "Scheduled"],
      [2, 10, "Author Q&A", "In review", "Article"],
      [3, 13, "Tea, two ways", "Scheduled", "Social", true],
      [5, 16, "Market hours", "Scheduled"],
      [0, 17, "First pour", "In review"]
    ],
    [
      [3, 8, "Tea outdoors", "Scheduled"],
      [4, 11, "Weekend pours", "Scheduled"],
      [2, 14, "Kids’ stories", "Draft"]
    ],
    [
      [5, 7, "Market map", "Scheduled"],
      [1, 10, "Brunch menu", "In review"]
    ]
  ]

  const calendarSources = new Map([
    ["Our house roast", roast],
    ["Our baristas", team],
    ["Espresso", event],
    ["Oat latte", latte],
    ["First pour", pour]
  ])

  for (const [day, entries] of calendar.entries()) {
    for (const [organizationId, hour, title, status, format = "Social", video] of entries) {
      const c = w.workspaces[organizationId]

      const source =
        calendarSources.get(title) ??
        w.posts.find((p) => p.workspaceId === c.id && p.title === title && p.format === format)

      const planned = add(
        organizationId,
        21 + day,
        -1,
        title,
        status,
        source?.body ?? title + " at " + c.name + ". " + topics[organizationId][hour % 5] + ".",
        format
      )

      planned.date = planned.date.slice(0, 11) + String(hour).padStart(2, "0") + ":00"

      if (format === "Social") {
        const images = w.media.filter((m) => m.workspaceId === c.id)
        const alternate = images.length ? images[(day + hour) % images.length] : undefined
        const image = images.find((m) => m.id === source?.asset) ?? alternate

        planned.asset = image?.id ?? ""
        planned.alt = image?.alt ?? ""
        planned.video = video
        planned.channels = hour === 9 ? ["Instagram", "Facebook"] : ["Instagram"]
      }

      if (status === "Scheduled" && organizationId === 0) {
        planned.approvals = [
          { name: "Jordan Lee", role: "Reviewer", revision: planned.revision },
          { name: "Ana Ortiz", role: "Reviewer", revision: planned.revision }
        ]
      }

      if (title === "New hours") {
        planned.body =
          "Our Pearl District café is opening at 6 AM this Friday. Come in early for a pastry before the morning ride."
      }
    }
  }

  for (const c of w.conversations) {
    if (c.sentiment) {
      continue
    }

    if (c.body.includes("?")) {
      c.sentiment = "Question"
    } else if (c.body.includes("Thanks")) {
      c.sentiment = "Positive"
    }
  }

  w.events = ["Maya updated the cold brew caption", "Sam added a review note"]

  const photo = (index: number) =>
    w.media.find((m) => m.workspaceId === brew.workspaceId && m.src === catalog.get(String(index)))

  const template = (title: string, body: string, channels: string[], index?: number) => {
    const image = index === undefined ? undefined : photo(index)

    return { id: crypto.randomUUID(), title, body, channels, asset: image?.id ?? "", alt: image?.alt ?? "" }
  }

  const bag = catalog.get("15")

  if (bag && !photo(15)) {
    w.media.push({
      id: crypto.randomUUID(),
      workspaceId: brew.workspaceId,
      src: bag,
      name: "New roast",
      alt: "Coffee bag on a sunlit table",
      pinned: false
    })
  }

  northwind.templates = [
    {
      ...template(
        "Launch carousel",
        "Introduce {product} at all four cafés from {launch_date}.",
        ["Instagram", "Facebook"],
        0
      ),
      format: "Social",
      gallery: brew.gallery
    },
    {
      ...template("Weekly special", "Enjoy {drink} for {price} this {day}.", ["Instagram", "Facebook"], 5),
      format: "Social"
    },
    {
      ...template("Opening hours", "We’re opening at {time} on {date}. See you at {location}.", ["LinkedIn", "X"]),
      format: "Text",
      description: "Share a change with followers on LinkedIn and X."
    },
    {
      ...template("New roast", "A first taste of {origin}. Look for notes of {flavor}.", ["Instagram", "Facebook"], 15),
      format: "Social"
    }
  ]

  if (agency) {
    addAgencyReports(w, now)
  } else {
    addSampleReport(w)
  }

  const example = agency ? w.reports.find((r) => r.workspaceId === northwind.id && r.sentAt) : w.reports.at(-1)

  if (example) {
    w.preferences["resultsReport-" + example.workspaceId] = example.id
  }

  for (const p of w.posts) {
    if (p.status === "Published" && p.date && Date.parse(p.date) < now.getTime()) {
      record(
        w,
        "Publisher",
        {
          action: "Publishing",
          detail: "published " + p.title,
          workspaceId: p.workspaceId,
          post: p.id,
          target: "02.09"
        },
        undefined,
        new Date(p.date).toISOString()
      )
    }

    for (const c of p.comments ?? []) {
      if (c.at && Date.parse(c.at) <= now.getTime()) {
        record(
          w,
          c.author,
          {
            action: "Comments",
            detail: "commented on " + p.title,
            workspaceId: p.workspaceId,
            post: p.id,
            target: "07.02"
          },
          undefined,
          c.at
        )
      }
    }
  }

  record(
    w,
    "Maya Reyes",
    {
      action: "Organization changes",
      workspaceId: northwind.id,
      detail: "updated the review workflow",
      target: "13.05"
    },
    undefined,
    received(1440)
  )
  record(
    w,
    "Sam Lee",
    {
      action: "Approvals",
      workspaceId: northwind.id,
      post: summer.id,
      detail: "approved version 3 of " + summer.title,
      target: "07.02"
    },
    undefined,
    received(46)
  )

  for (const row of w.audit ?? []) {
    if (row.action === "Approvals") {
      row.event = "Changes and approvals"
    }

    if (row.action === "Comments") {
      row.event = "Comments and mentions"
    }

    if (row.action === "Publishing") {
      row.event = "Publishing results"
    }
  }

  w.audit?.sort((a, b) => b.at.localeCompare(a.at))

  return w
}
