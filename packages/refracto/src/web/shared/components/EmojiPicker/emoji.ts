export interface Emoji {
  character: string
  name: string
  /** What people may type to find it, besides its name. */
  words: string
}

export interface EmojiGroup {
  name: string
  emoji: readonly Emoji[]
}

/** What people answer with in a review. The first group is one press away. */
export const emojiGroups: readonly EmojiGroup[] = [
  {
    name: "Often used",
    emoji: [
      { character: "👍", name: "Thumbs up", words: "yes ok good like agree" },
      { character: "❤️", name: "Heart", words: "love like" },
      { character: "🎉", name: "Party", words: "celebrate done hooray ship" },
      { character: "👀", name: "Eyes", words: "look looking see" },
      { character: "😄", name: "Smile", words: "happy laugh" },
      { character: "✅", name: "Check mark", words: "done yes ok" }
    ]
  },
  {
    name: "Faces",
    emoji: [
      { character: "😀", name: "Grin", words: "happy smile" },
      { character: "😂", name: "Tears of joy", words: "laugh funny lol" },
      { character: "🙂", name: "Slight smile", words: "ok fine" },
      { character: "😊", name: "Blush", words: "happy thanks" },
      { character: "😍", name: "Heart eyes", words: "love beautiful" },
      { character: "🤩", name: "Star eyes", words: "wow great" },
      { character: "😎", name: "Sunglasses", words: "cool" },
      { character: "🤔", name: "Thinking", words: "hmm unsure question" },
      { character: "😮", name: "Surprised", words: "wow oh" },
      { character: "😅", name: "Nervous laugh", words: "phew sorry" },
      { character: "😬", name: "Grimace", words: "awkward oops" },
      { character: "🙃", name: "Upside down", words: "irony silly" },
      { character: "😕", name: "Confused", words: "unsure" },
      { character: "😢", name: "Crying", words: "sad" },
      { character: "😱", name: "Scream", words: "shock" },
      { character: "🤯", name: "Mind blown", words: "wow" }
    ]
  },
  {
    name: "Hands",
    emoji: [
      { character: "👎", name: "Thumbs down", words: "no bad disagree" },
      { character: "👏", name: "Clap", words: "bravo well done" },
      { character: "🙌", name: "Raised hands", words: "hooray great" },
      { character: "🙏", name: "Thank you", words: "thanks please" },
      { character: "👌", name: "OK hand", words: "ok perfect" },
      { character: "💪", name: "Strong", words: "power" },
      { character: "🤝", name: "Handshake", words: "deal agree" },
      { character: "👋", name: "Wave", words: "hi hello bye" },
      { character: "✋", name: "Stop", words: "wait hand" },
      { character: "☝️", name: "Pointing up", words: "this one" }
    ]
  },
  {
    name: "Things",
    emoji: [
      { character: "🔥", name: "Fire", words: "hot great" },
      { character: "🚀", name: "Rocket", words: "ship launch" },
      { character: "🎯", name: "Target", words: "exactly spot on" },
      { character: "💡", name: "Idea", words: "light bulb" },
      { character: "🐛", name: "Bug", words: "issue broken" },
      { character: "🎨", name: "Palette", words: "design color" },
      { character: "📌", name: "Pin", words: "important keep" },
      { character: "📱", name: "Phone", words: "mobile" },
      { character: "☕", name: "Coffee", words: "break" },
      { character: "🏆", name: "Trophy", words: "win best" },
      { character: "⭐", name: "Star", words: "favorite" },
      { character: "💯", name: "Hundred", words: "perfect all" }
    ]
  },
  {
    name: "Signs",
    emoji: [
      { character: "❌", name: "Cross", words: "no wrong fail" },
      { character: "❓", name: "Question", words: "why what" },
      { character: "❗", name: "Exclamation", words: "important" },
      { character: "⚠️", name: "Warning", words: "careful risk" },
      { character: "➕", name: "Plus", words: "one more agree" },
      { character: "⏳", name: "Hourglass", words: "wait later" },
      { character: "🔁", name: "Repeat", words: "again" },
      { character: "🆗", name: "OK button", words: "ok fine" }
    ]
  }
]

const allEmoji = emojiGroups.flatMap(({ emoji }) => emoji)

/** Finds emoji by the start of any of their words. */
export function findEmoji(text: string): Emoji[] {
  const wanted = text.trim().toLowerCase()

  return allEmoji.filter(({ name, words }) =>
    `${name} ${words}`
      .toLowerCase()
      .split(" ")
      .some((word) => word.startsWith(wanted))
  )
}

export function nameEmoji(character: string): string {
  return allEmoji.find((emoji) => emoji.character === character)?.name ?? character
}
