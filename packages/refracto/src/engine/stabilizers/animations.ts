import type { BuiltInStabilizer } from "./builtIn.ts"

/** Shows every animation at its end. Playwright takes off the ones that never end, right before the screenshot. */
export const animations: BuiltInStabilizer = {
  screenshot: { animations: "disabled" },
  beforePage() {
    if (window.top !== window) {
      return
    }

    // Storybook waits a fixed 100 ms for animations unless it sees the name of its own test runner. With the name, it
    // pauses them instead.
    const userAgent = `${navigator.userAgent} (StorybookTestRunner@refracto)`
    Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => userAgent })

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
    /**
     * For test runners, Storybook plays every animation backwards and pauses it, which shows its last frame. Playwright
     * finishes it right before the screenshot, and would then show its first frame instead. So this gives every animation
     * its own direction back. They stay paused, because finishing them any earlier can change a pixel.
     */
    function restoreDirections() {
      for (const { sheet } of document.head.querySelectorAll("style")) {
        const rule = sheet?.cssRules[0]

        if (
          rule instanceof CSSStyleRule &&
          rule.selectorText.startsWith("*") &&
          rule.style.animationDirection === "reverse" &&
          rule.style.animationPlayState === "paused"
        ) {
          rule.style.removeProperty("animation-direction")
        }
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
          // Playwright also finishes animations before a screenshot, even paused ones. It leaves out those at this speed.
          animation.playbackRate = 0
        } else if (
          animation.playState === "running" &&
          Number.isFinite(animation.effect?.getComputedTiming().endTime)
        ) {
          animation.finish()
        }
      }
    }

    restoreDirections()
    finishAnimations()
  }
}
