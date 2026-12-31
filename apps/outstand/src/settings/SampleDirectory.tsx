import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Info, Plus, Search } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { localDate, plusDays } from "../domain/posts"
import { searchMatch } from "../shell/searchMatch"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { readDirectory } from "./demoMembers"

function lastSeen(when: string | undefined, now: Date) {
  if (!when) {
    return "Unknown"
  }

  const date = new Date(when)

  if (localDate(date) === localDate(now)) {
    const hours = Math.floor((now.getTime() - date.getTime()) / 3600000)

    if (hours < 1) {
      return "Recently"
    }

    return hours === 1 ? "1 hour ago" : hours + " hours ago"
  }

  return localDate(date) === localDate(plusDays(now, -1))
    ? "Yesterday"
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

export function SampleDirectory() {
  const { highlighted } = useOrganization()

  return <DirectoryTable key={highlighted} query={highlighted} />
}

type DirectoryTableProps = { query: string }

function DirectoryTable({ query }: DirectoryTableProps) {
  const { id, go, data, now, nameOf } = useOrganization()
  const [q, search] = useState(query)
  const [filter, filterBy] = useState("All workspaces")
  const [role, pickRole] = useState("All roles")
  const member = id === "13.07"
  const { preferences } = data

  const rows = readDirectory(preferences.sampleDirectory)
    .filter((r) => Boolean(r.status) !== member)
    .map((r) => ({
      name: r.name,
      email: r.email,
      access: r.workspaceId ? nameOf(r.workspaceId) : "All workspaces",
      role: r.role,
      status: r.status ?? lastSeen(r.lastSeen, now),
      edit: ""
    }))

  if (member) {
    rows.unshift({
      name: data.displayName,
      email: preferences.sampleProfileEmail ?? "",
      access: "All workspaces",
      role: "Owner",
      status: "Now",
      edit: "13.01"
    })
  } else if (preferences.invite) {
    rows.unshift({
      name: preferences.invite,
      email: preferences.invite,
      access: preferences.inviteAccess,
      role: preferences.inviteRole,
      status: "Draft",
      edit: "13.09"
    })
  }

  const matches = rows.filter(
    (r) =>
      (role === "All roles" || role === r.role) &&
      (filter === "All workspaces" ||
        r.access === "All workspaces" ||
        r.access === filter ||
        r.access.includes(filter + " (")) &&
      (r.name + " " + r.email).toLowerCase().includes(q.trim().toLowerCase())
  )

  const columns = member
    ? ["Member", "Organization role", "Access", "Last seen", "Action"]
    : ["Invitation", "Role", "Workspace", "Status", "Action"]

  return (
    <>
      <header className="flex flex-wrap gap-3 justify-between">
        <Tabs value={id} onValueChange={(page) => go(page)}>
          <TabsList aria-label="Organization directory" className="w-68 max-w-full">
            <TabsTrigger value="13.07">Members</TabsTrigger>
            <TabsTrigger value="13.08">Invitations</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button className="relative w-44 text-[13px]" onClick={() => go("13.09")}>
          <Plus className="absolute left-3" />
          Invite people
        </Button>
      </header>
      <div className="grid sm:grid-cols-[1.2fr_0.83fr_1fr] gap-[22px] mb-5 xl:mb-[60px] [&_select]:text-[13px] [&_select]:shadow-none">
        <div className="relative">
          <Input
            type="search"
            className="h-10 pr-10 shadow-none text-[13px]"
            aria-label="Search by name or email"
            placeholder="Search by name or email"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <Search size={16} className="absolute top-3 right-3 text-muted-foreground pointer-events-none" />
        </div>
        <Choice
          label="Workspace"
          options={["All workspaces", ...data.workspaces.map((c) => c.name)]}
          value={filter}
          onChange={filterBy}
        />
        <Choice
          label="Role"
          options={["All roles", ...new Set(rows.map((r) => r.role))]}
          value={role}
          onChange={pickRole}
        />
      </div>
      <Table className="min-w-[690px] table-fixed [&_td]:text-[13px] [&_td]:px-3 [&_th]:px-3 [&_th]:text-[13px] [&_th]:font-normal [&_th]:text-muted-foreground">
        <TableHeader className="bg-muted/80 h-11">
          <TableRow>
            {columns.map((col, index) => (
              <TableHead key={col} style={{ width: ["25%", "19%", "21%", "19%", "16%"][index] }}>
                {col}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {matches.map((r) => (
            <TableRow
              key={r.name + r.email + r.edit}
              {...searchMatch(!!query && query === q && r.email === query)}
              className="h-[76px]"
            >
              <TableCell className="font-medium">
                <div className="flex items-center gap-3 [&_[data-slot=avatar-fallback]]:bg-secondary [&_[data-slot=avatar-fallback]]:text-primary">
                  <Face name={r.name} />
                  <span className="whitespace-normal wrap-anywhere">{r.name}</span>
                </div>
              </TableCell>
              <TableCell>{r.role}</TableCell>
              <TableCell className="whitespace-normal wrap-anywhere">{r.access}</TableCell>
              <TableCell>
                {member ? (
                  r.status
                ) : (
                  <Badge variant="secondary" className="rounded-md h-[24px] bg-amber-100 text-amber-900">
                    {r.status}
                  </Badge>
                )}
              </TableCell>
              <TableCell>
                {r.edit ? (
                  <Button
                    className="w-[110px] max-w-full shadow-none text-[13px]"
                    variant="outline"
                    onClick={() => go(r.edit)}
                  >
                    {member ? "Manage" : "Edit draft"}
                  </Button>
                ) : (
                  <Popover>
                    <PopoverTrigger
                      render={
                        <Button
                          aria-label={"Details for " + r.email}
                          className="w-[110px] max-w-full shadow-none text-[13px]"
                          variant="outline"
                        >
                          Details
                        </Button>
                      }
                    />
                    <PopoverContent align="end" className="p-5 gap-3">
                      <PopoverTitle>{r.name}</PopoverTitle>
                      <p className="wrap-anywhere">{r.email}</p>
                      <p>
                        {r.role} / {r.access}
                      </p>
                      <small>Sample record. No access has been granted.</small>
                    </PopoverContent>
                  </Popover>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!matches.length && <output className="text-sm text-muted-foreground">No matching entries.</output>}
      <p
        className={
          "flex gap-2 bg-secondary text-secondary-foreground items-center p-4 rounded-lg text-[13px] " +
          (member ? "" : "mt-20")
        }
      >
        <Info size={16} />
        {member
          ? "Clients can only see shared workspaces. Reviewers can comment on posts and approve them."
          : "Sample invitations stay private. Saving a draft does not send email or grant access."}
      </p>
    </>
  )
}
