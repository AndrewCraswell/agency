import {
  Plug,
  CalendarDays,
  Sun,
  CircleCheck,
  Inbox,
  ChartNoAxesCombined,
  Files,
  Images,
  Palette,
  Bell,
  Settings,
  LifeBuoy
} from "lucide-react"

export const sidebarSize: React.CSSProperties & Record<"--sidebar-width" | "--sidebar-width-icon", string> = {
  "--sidebar-width": "14rem",
  "--sidebar-width-icon": "4.25rem"
}

export const nav = [
  { label: "Today", icon: Sun, to: "01.01" },
  { label: "Planner", icon: CalendarDays, to: "02.01" },
  { label: "Approvals", icon: CircleCheck, to: "07.01" },
  { label: "Inbox", icon: Inbox, to: "08.01" },
  { label: "Analytics", icon: ChartNoAxesCombined, to: "09.01" },
  { label: "Reports", icon: Files, to: "09.07" },
  { label: "Media", icon: Images, to: "10.04" },
  { label: "Brand kit", icon: Palette, to: "10.01" },
  { label: "Accounts", icon: Plug, to: "11.01" },
  { label: "Notifications", icon: Bell, to: "08.06" },
  { label: "Settings", icon: Settings, to: "13.01" },
  { label: "Help & feedback", icon: LifeBuoy, to: "13.03" }
]

const parentSection = new Map([
  ["04", "02.01"],
  ["05", "11.01"],
  ["06", "02.01"],
  ["12", "01.01"],
  ["14", "13.01"]
])

const breadcrumbs = new Map([
  ["08.05", "Today"],
  ["01.08", "Posting targets"],
  ["01.10", "Needs attention"],
  ["01.11", "Needs attention"],
  ["04.01", "Planner"],
  ["04.06", "Article"],
  ["04.07", "Article"],
  ["12.07", "First week"],
  ["06.04", "Publishing results"],
  ["06.05", "Publishing results"],
  ["06.10", "Post details"],
  ["06.11", "Paused posts"],
  ["07.15", "Post details"]
])

function destination(id: string) {
  if (id === "08.05") {
    return "01.01"
  }

  if (["10.02", "10.03", "10.06"].includes(id)) {
    return "10.01"
  }

  if ((id >= "09.07" && id <= "09.15") || id === "09.18") {
    return "09.07"
  }

  return parentSection.get(id.slice(0, 2)) ?? id
}

export function navigationFor(id: string, title: string, period?: string) {
  const target = destination(id)
  const active = nav.find((item) => item.to === target) ?? nav.find((item) => item.to.startsWith(id.slice(0, 2)))
  const label = id === "09.09" ? (period?.split(" ")[0] || "Workspace") + " report" : breadcrumbs.get(id)

  return { active, breadcrumb: label ?? active?.label ?? title }
}
