import { Card, Table, TableBody, TableHeader, TableHeaderCell, TableRow } from "@fluentui/react-components"
import { useState } from "react"
import type { OrganizationPerson } from "../../../../../review/model.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { usePeopleTableStyles } from "./PeopleTable.styles.ts"
import { PersonRow } from "./PersonRow.tsx"

export interface PeopleTableProps {
  organization: string
  people: readonly OrganizationPerson[]
  adminCount: number
  canChange: boolean
}

export function PeopleTable({ organization, people, adminCount, canChange }: PeopleTableProps) {
  const classes = usePeopleTableStyles()
  const { me } = useMe()
  const [wantsAnotherAdmin, setWantsAnotherAdmin] = useState(false)
  const hasOneAdmin = adminCount === 1

  return (
    <div className={classes.table}>
      {wantsAnotherAdmin && hasOneAdmin && (
        <InlineMessage intent="warning">Make someone else an admin first.</InlineMessage>
      )}
      <Card className={classes.card}>
        <Table noNativeElements aria-label="People">
          <TableHeader className={classes.header}>
            <TableRow className={classes.headerRow}>
              <TableHeaderCell className={classes.headerCell}>Person</TableHeaderCell>
              <TableHeaderCell className={classes.headerCell}>Teams</TableHeaderCell>
              <TableHeaderCell className={classes.headerCell}>Role</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {people.map((person) => (
              <PersonRow
                key={person.id}
                organization={organization}
                person={person}
                isMe={person.email !== null && person.email === me?.email}
                canChange={canChange}
                isLastAdmin={hasOneAdmin && person.role === "admin" && person.expiresAt === null}
                onLastAdmin={() => setWantsAnotherAdmin(true)}
              />
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}
