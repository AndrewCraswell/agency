import { SkeletonItem, type SkeletonItemProps } from "@fluentui/react-components"

export interface SkeletonLineProps {
  width: string
  height?: NonNullable<SkeletonItemProps["size"]>
}

/** Stands in for one line of text. */
export function SkeletonLine({ width, height = 12 }: SkeletonLineProps) {
  return <SkeletonItem size={height} style={{ width }} />
}
