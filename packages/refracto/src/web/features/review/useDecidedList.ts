import { parseAsStringLiteral, useQueryState } from "nuqs"

/** Which decision the drawer lists every story of. The address keeps it, and null closes the drawer. */
export function useDecidedList() {
  return useQueryState("list", parseAsStringLiteral(["approved", "rejected"]))
}
