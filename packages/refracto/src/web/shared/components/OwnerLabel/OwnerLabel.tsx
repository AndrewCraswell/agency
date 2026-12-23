import type { Person } from "../../../../review/model.ts"
import { PersonLabel } from "../PersonLabel/PersonLabel.tsx"
import { Quiet } from "../Quiet/Quiet.tsx"

export interface OwnerLabelProps {
  owner: Person | null
}

export function OwnerLabel({ owner }: OwnerLabelProps) {
  return owner ? <PersonLabel person={owner} /> : <Quiet>No owner</Quiet>
}
