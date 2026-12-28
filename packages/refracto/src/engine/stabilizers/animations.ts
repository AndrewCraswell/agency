import type { BuiltInStabilizer } from "./builtIn.ts"

/** Shows every animation at its end. The ones that never end are taken off right before the screenshot. */
export const animations: BuiltInStabilizer = {
  screenshot: { animations: "disabled" },
  beforePage() {
    if (window.top !== window) {
      return
    }

    // Storybook waits a fixed 100 ms for animations unless it sees the name of its own test runner. With the name, it
    // pauses them instead. A project can look for that name, too, and then shows something else than people see. So it is
    // only there while Storybook decides.
    const { userAgent } = navigator
    const testRunner = `${userAgent} (StorybookTestRunner@refracto)`

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      get: () => (globalThis.__REFRACTO__?.isCompleting ? testRunner : userAgent)
    })

    // With reduced motion, Fluent slides a panel in within 1 ms. The browser still shows how that starts for one frame, and
    // a play function can open a menu in that frame. The menu is then placed beside a panel that hasn't arrived, and stays
    // there. So an animation that is over by the next frame shows its end from the start. Its time and its events stay the
    // same, because components wait for them.
    const frameMs = 1000 / 60

    const { value: animate } = Object.getOwnPropertyDescriptor(Element.prototype, "animate") ?? {}

    if (!(animate instanceof Function)) {
      return
    }

    Element.prototype.animate = function (...args) {
      const animation: Animation = animate.apply(this, args)
      // Chromium returns no animation for an element of a frame that is gone.
      const effect = animation?.effect
      const timing = effect?.getComputedTiming()

      // One that runs backward, in part, or is cut short ends somewhere else.
      const endsAtLastKeyframe =
        timing?.direction === "normal" &&
        timing.iterationStart === 0 &&
        timing.iterations === 1 &&
        timing.endDelay === 0

      if (endsAtLastKeyframe && Number(timing.endTime) <= frameMs) {
        effect?.updateTiming({ easing: "steps(1, jump-start)" })
      }

      return animation
    }
  },
  whenFinished() {
    /** For test runners, Storybook plays every animation backwards and pauses it, which shows its last frame. */
    function findPauseRules(): CSSStyleRule[] {
      return [...document.head.querySelectorAll("style")].flatMap(({ sheet }) => {
        const rule = sheet?.cssRules[0]

        const isPauseRule =
          rule instanceof CSSStyleRule &&
          rule.selectorText.startsWith("*") &&
          rule.style.animationPlayState === "paused" &&
          rule.style.animationDelay === "0s"

        return isPauseRule ? [rule] : []
      })
    }

    /**
     * An animation gets finished right before the screenshot. One that plays backwards would then show its first frame. So
     * this gives every animation its own direction back. They stay paused, because finishing them any earlier can change a
     * pixel.
     */
    function restoreDirections(pauseRules: CSSStyleRule[]) {
      for (const { style } of pauseRules) {
        style.removeProperty("animation-direction")
      }
    }

    /**
     * Some stories hold an endless animation at a moment of their choice, such as a spinner halfway through its turn. It
     * stays there. Storybook has paused all the others, too, so this looks without its rule.
     */
    function keepHeldAnimations(pauseRules: CSSStyleRule[]) {
      const endless = document
        .getAnimations()
        .filter(({ effect, playbackRate }) => playbackRate !== 0 && effect?.getComputedTiming().endTime === Infinity)

      if (endless.length === 0) {
        return
      }

      for (const { style } of pauseRules) {
        style.removeProperty("animation-play-state")
      }

      // One that has moved before it was paused could be anywhere.
      for (const animation of endless.filter(
        ({ currentTime, playState }) => playState === "paused" && currentTime === 0
      )) {
        // Neither this nor the screenshot changes an animation at this speed.
        animation.playbackRate = 0
      }

      for (const { style } of pauseRules) {
        style.setProperty("animation-play-state", "paused", "important")
      }
    }

    /** Components also use animations as timers, for example for how long a message stays open. Those change nothing. */
    function isTimer({ effect }: Animation): boolean {
      const keyframes = effect instanceof KeyframeEffect ? effect.getKeyframes() : []

      const styles = keyframes.map(({ offset: _offset, computedOffset: _computed, easing: _easing, ...style }) =>
        JSON.stringify(style)
      )

      return new Set(styles).size === 1
    }

    /**
     * Jumps to the end of every animation that has one. What a component does afterward is then part of the picture.
     * Timers stop instead, or a message would close before its picture is taken.
     */
    function finishAnimations() {
      for (const animation of document.getAnimations()) {
        if (isTimer(animation)) {
          // A screenshot finishes animations, too, even paused ones. It leaves out those at this speed.
          animation.playbackRate = 0
        } else if (
          animation.playState === "running" &&
          Number.isFinite(animation.effect?.getComputedTiming().endTime)
        ) {
          animation.finish()
        }
      }
    }

    const pauseRules = findPauseRules()
    restoreDirections(pauseRules)
    keepHeldAnimations(pauseRules)
    finishAnimations()
  }
}
