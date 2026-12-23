/** Reads a line out loud, the way a screen reader would. */
export function readAloud(text: string) {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text))
  }
}
