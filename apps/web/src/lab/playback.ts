import { useLayoutEffect, type RefObject } from "react"

/*
 * Slow motion for the animation lab (SPEC TRV-12). The game's animations are
 * plain CSS and stay untouched: the lab only changes how fast the browser
 * plays the ones under its stage, pauses them, or moves them on by one frame.
 * Where the browser cannot (the test environment), nothing happens.
 */
const animationsOf = (stage: RefObject<HTMLElement | null>): ReadonlyArray<Animation> => {
  const el = stage.current
  // Keyframe animations only: the transitions of the lab's own buttons are left alone.
  return el && typeof el.getAnimations === "function" ? el.getAnimations({ subtree: true }).filter((a) => "animationName" in a) : []
}

/** Applied after every render, so animations born of that render (a new throw, a new shuffle) are caught before they paint. */
export const usePlayback = (stage: RefObject<HTMLElement | null>, rate: number, paused: boolean) => {
  useLayoutEffect(() => {
    for (const a of animationsOf(stage)) {
      a.playbackRate = rate
      if (paused) a.pause()
      else if (a.playState === "paused") a.play()
    }
  })
}

/** One frame at 60 per second, in the animation's own time. */
export const FRAME_MS = 1000 / 60

/** Move the paused animations on (or back) by `ms`. */
export const stepBy = (stage: RefObject<HTMLElement | null>, ms: number) => {
  for (const a of animationsOf(stage)) {
    a.pause()
    a.currentTime = Math.max(0, Number(a.currentTime ?? 0) + ms)
  }
}
