/*
 * The sounds of the table (SPEC TRV-11), synthesised: no audio file to load,
 * so they work offline and cost nothing. Each recipe schedules a few short
 * voices from `at` (seconds, on the AudioContext clock) into `out`.
 *
 * The register is a card room, heard from a chair: wood on felt, paper, clay
 * chips. Everything is short, soft and decays fast; nothing rings.
 */

export type SoundCue = "throw" | "land" | "draw" | "win" | "miss" | "monkey" | "escape" | "click" | "victory"

interface Env {
  readonly at: number
  /** Total length in seconds, attack included. */
  readonly dur: number
  readonly gain: number
  /** Seconds to reach full level; a few milliseconds avoids a click. */
  readonly attack?: number
}

/** Fast attack, exponential decay: the envelope of something struck. */
const envelope = (ctx: AudioContext, out: AudioNode, { at, dur, gain, attack = 0.004 }: Env): GainNode => {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.linearRampToValueAtTime(gain, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  g.connect(out)
  return g
}

/** A pitched voice; `to` bends the pitch over its length. */
const tone = (ctx: AudioContext, out: AudioNode, o: Env & { readonly type: OscillatorType; readonly freq: number; readonly to?: number }): void => {
  const osc = ctx.createOscillator()
  osc.type = o.type
  osc.frequency.setValueAtTime(o.freq, o.at)
  if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur)
  osc.connect(envelope(ctx, out, o))
  osc.start(o.at)
  osc.stop(o.at + o.dur + 0.02)
}

/** One second of white noise, made once per context: the raw material of every knock, rustle and whoosh. */
const buffers = new WeakMap<AudioContext, AudioBuffer>()
const noiseBuffer = (ctx: AudioContext): AudioBuffer => {
  const cached = buffers.get(ctx)
  if (cached) return cached
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  buffers.set(ctx, buffer)
  return buffer
}

/** Filtered noise; `to` sweeps the filter over its length. */
const noise = (ctx: AudioContext, out: AudioNode, o: Env & { readonly filter: BiquadFilterType; readonly freq: number; readonly to?: number; readonly q?: number }): void => {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = o.filter
  filter.frequency.setValueAtTime(o.freq, o.at)
  if (o.to !== undefined) filter.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur)
  filter.Q.value = o.q ?? 1
  src.connect(filter)
  filter.connect(envelope(ctx, out, o))
  // Start anywhere in the buffer, so two knocks in a row are not the same sample.
  src.start(o.at, Math.random() * 0.5)
  src.stop(o.at + o.dur + 0.02)
}

/** A clay chip touching another: three high partials that are not in tune, gone in a fifth of a second. */
const clink = (ctx: AudioContext, out: AudioNode, at: number, pitch = 1, gain = 0.1): void => {
  for (const [ratio, level] of [[1, 1], [1.52, 0.6], [2.13, 0.35]] as const) {
    tone(ctx, out, { type: "sine", freq: 2050 * pitch * ratio, at, dur: 0.18, gain: gain * level, attack: 0.002 })
  }
  noise(ctx, out, { filter: "highpass", freq: 5000, at, dur: 0.02, gain: gain * 0.5, attack: 0.001 })
}

/** A wooden die meeting felt: a low knock and its muffled body. */
const knock = (ctx: AudioContext, out: AudioNode, at: number, gain: number): void => {
  tone(ctx, out, { type: "sine", freq: 210, to: 110, at, dur: 0.09, gain })
  noise(ctx, out, { filter: "lowpass", freq: 900, at, dur: 0.05, gain: gain * 0.7, attack: 0.002 })
}

export const RECIPES: Record<SoundCue, (ctx: AudioContext, out: AudioNode, at: number) => void> = {
  /* Dice shaken out of a hand: six dry wooden ticks, unevenly spaced, getting quieter. */
  throw: (ctx, out, at) => {
    ;[0, 0.045, 0.085, 0.14, 0.19, 0.255].forEach((t, i) => {
      noise(ctx, out, { filter: "bandpass", freq: 1700 + ((i * 370) % 900), q: 3, at: at + t, dur: 0.03, gain: 0.16 - i * 0.015, attack: 0.001 })
      tone(ctx, out, { type: "triangle", freq: 520 + ((i * 130) % 300), at: at + t, dur: 0.03, gain: 0.05 })
    })
  },
  /* The die lands, then settles: a knock and a softer bounce. */
  land: (ctx, out, at) => {
    knock(ctx, out, at, 0.3)
    knock(ctx, out, at + 0.085, 0.12)
  },
  /* A card slid off the pile and snapped down: paper hiss, then a small flat click. */
  draw: (ctx, out, at) => {
    noise(ctx, out, { filter: "bandpass", freq: 3600, to: 1400, q: 0.8, at, dur: 0.09, gain: 0.12, attack: 0.02 })
    noise(ctx, out, { filter: "bandpass", freq: 2400, q: 2, at: at + 0.085, dur: 0.025, gain: 0.2, attack: 0.001 })
    tone(ctx, out, { type: "sine", freq: 300, to: 180, at: at + 0.085, dur: 0.04, gain: 0.08 })
  },
  /* A card won: two chips dropped on the stack, over a quiet rising fifth. */
  win: (ctx, out, at) => {
    clink(ctx, out, at)
    clink(ctx, out, at + 0.095, 1.12, 0.085)
    tone(ctx, out, { type: "sine", freq: 659.25, at, dur: 0.22, gain: 0.07, attack: 0.01 })
    tone(ctx, out, { type: "sine", freq: 987.77, at: at + 0.1, dur: 0.3, gain: 0.07, attack: 0.01 })
  },
  /* A miss: a hand laid flat on the felt. Low, muffled, no sting. */
  miss: (ctx, out, at) => {
    tone(ctx, out, { type: "sine", freq: 130, to: 68, at, dur: 0.26, gain: 0.32, attack: 0.008 })
    noise(ctx, out, { filter: "lowpass", freq: 320, at, dur: 0.12, gain: 0.2, attack: 0.004 })
  },
  /* The Monkey: two short rising hoots. */
  monkey: (ctx, out, at) => {
    tone(ctx, out, { type: "triangle", freq: 410, to: 640, at, dur: 0.11, gain: 0.14, attack: 0.015 })
    tone(ctx, out, { type: "triangle", freq: 500, to: 800, at: at + 0.14, dur: 0.14, gain: 0.14, attack: 0.015 })
  },
  /* The Escape: the card whisked away, a breath of air that rises and fades. */
  escape: (ctx, out, at) => {
    noise(ctx, out, { filter: "bandpass", freq: 480, to: 2600, q: 1.4, at, dur: 0.36, gain: 0.16, attack: 0.14 })
  },
  /* A button on the table: barely a tick. */
  click: (ctx, out, at) => {
    noise(ctx, out, { filter: "bandpass", freq: 2800, q: 2, at, dur: 0.014, gain: 0.05, attack: 0.001 })
    tone(ctx, out, { type: "sine", freq: 900, at, dur: 0.02, gain: 0.02, attack: 0.002 })
  },
  /* Victory, about 1.2 s: a major arpeggio climbing an octave, then chips raked in. */
  victory: (ctx, out, at) => {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const last = i === 3
      tone(ctx, out, { type: "triangle", freq, at: at + i * 0.13, dur: last ? 0.7 : 0.32, gain: 0.11, attack: 0.01 })
      tone(ctx, out, { type: "sine", freq: freq * 2, at: at + i * 0.13, dur: last ? 0.5 : 0.2, gain: 0.03, attack: 0.01 })
    })
    ;[0.5, 0.6, 0.68, 0.79, 0.87, 0.98].forEach((t, i) => clink(ctx, out, at + t, 0.92 + ((i * 7) % 5) * 0.05, 0.06))
  },
}
