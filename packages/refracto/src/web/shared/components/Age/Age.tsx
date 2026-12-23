import { Body1 } from "@fluentui/react-components"
import { useAge } from "../../hooks/useAge.ts"

export interface AgeProps {
  time: string
}

export function Age({ time }: AgeProps) {
  const ageOf = useAge()

  return (
    <Body1 as="span" wrap={false}>
      <time dateTime={time}>{ageOf(time)}</time>
    </Body1>
  )
}
