import { useSyncExternalStore } from "react"
import { RECIPES, type SoundCue } from "./sound-recipes"

/*
 * Plays the table's sounds (SPEC TRV-11) and remembers whether the table wants
 * them. The sounds themselves are in sound-recipes.ts.
 *
 * The AudioContext is created on the first sound, which always follows a tap
 * or a key press: browsers refuse audio before a gesture. Where Web Audio is
 * missing or refuses (old browsers, the test environment), every call is a
 * silent no-op: sound is never worth an error. After a few quiet seconds the
 * context is suspended, so the audio device sleeps between sounds; the next
 * sound wakes it.
 */

const KEY = "vet-rounds.sound"
/** Modest on purpose: this plays in a meeting room, over people talking. */
const LEVEL = 0.5
const listeners = new Set<() => void>()

const read = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== "off"
  } catch {
    return true
  }
}

let on = read()
let audio: { readonly ctx: AudioContext; readonly master: GainNode } | null = null

/** Quiet time after the last scheduled sound before the context is suspended. Every sound is far shorter. */
const IDLE_MS = 5000
let idle: ReturnType<typeof setTimeout> | undefined
let quietAt = 0
const sleepLater = (delayMs: number) => {
  quietAt = Math.max(quietAt, Date.now() + delayMs + IDLE_MS)
  clearTimeout(idle)
  idle = setTimeout(() => {
    idle = undefined
    try {
      if (audio && audio.ctx.state === "running") void audio.ctx.suspend().catch(() => undefined)
    } catch {
      // nothing to put to sleep
    }
  }, quietAt - Date.now())
}

const context = () => {
  if (audio) return audio
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  const ctx = new Ctor()
  const master = ctx.createGain()
  master.gain.value = LEVEL
  master.connect(ctx.destination)
  audio = { ctx, master }
  return audio
}

/** Play a sound now, or `delayMs` from now (the dice land after their roll). */
export const playSound = (cue: SoundCue, delayMs = 0): void => {
  if (!on) return
  try {
    const a = context()
    if (!a) return
    if (a.ctx.state === "suspended") void a.ctx.resume().catch(() => undefined)
    RECIPES[cue](a.ctx, a.master, a.ctx.currentTime + delayMs / 1000)
    sleepLater(delayMs)
  } catch {
    // no sound this time
  }
}

export const soundSettings = {
  isOn: (): boolean => on,
  /** Sound on or off, remembered on this device. Turning it off also silences what is still ringing or scheduled. */
  set: (next: boolean) => {
    on = next
    try {
      if (audio) audio.master.gain.value = next ? LEVEL : 0
    } catch {
      // nothing was playing
    }
    try {
      if (next) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, "off")
    } catch {
      // not remembered, still applied
    }
    for (const l of listeners) l()
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export const useSoundOn = (): boolean => useSyncExternalStore(soundSettings.subscribe, soundSettings.isOn, () => true)
