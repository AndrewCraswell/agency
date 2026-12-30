import type { Post } from "../domain/model"

export function weekWindow(weekOffset: number, today: number) {
  // Leave as many upcoming days visible as possible in the current week.
  return weekOffset === 0 ? Math.min(2, ((today + 6) % 7) + 1) : 0
}

export const hourHeight = 66

export function hourPosition(hour: number, first: number, minutes: number) {
  return (hour - first + minutes / 60) * hourHeight
}

// One group per clock hour. A stack represents the hour, individual cards
// follow their actual minutes. Reserve space backwards, never pushing the
// following hour down. Use wall time even across a clock change.
export function hourlyPlacement(groups: Post[][], first: number) {
  let next = Infinity

  return groups
    .toReversed()
    .map(([post, ...others]) => {
      const hour = Number(post.date.slice(11, 13))
      const minutes = others.length ? 0 : Number(post.date.slice(14, 16))
      const desired = hourPosition(hour, first, minutes)
      const start = Math.min(desired, next - 32)
      const room = next - start
      const tall = !!post.asset && !others.length && room >= 113
      const height = tall ? 111 : Math.min(64, room - 2)
      next = start

      return { start, height, tall, tight: height < 53 }
    })
    .toReversed()
}
