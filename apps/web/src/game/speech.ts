import type { Locale } from "@vet-rounds/domain"
import { useEffect, useRef, useState } from "react"

/*
 * The browser's speech recognition, for the "say it out loud" rule (SPEC
 * REP-20..31). Nothing heard is kept beyond the question: the transcript lives
 * in this hook only, and in the attempt once it is scored.
 */

/** Recognition languages (SPEC REP-29). */
export const SPEECH_LANG: Readonly<Record<Locale, string>> = { en: "en-GB", fr: "fr-FR", es: "es-ES" }

/** A pause this long after the last word ends the listening (SPEC REP-21). */
const SILENCE_MS = 3500

/** The microphone never stays open longer than this, words or not: a forgotten recognition must not keep listening. */
const MAX_LISTEN_MS = 20_000

/**
 * Where the microphone stands. Every state other than idle and listening is a
 * cause shown to the table, with typing and the table's verdict still open
 * (SPEC REP-28): a silence alone is never an error.
 */
export type MicState = "idle" | "listening" | "unsupported" | "denied" | "noDevice" | "network" | "failed"

/* The few parts of the Web Speech API used here; TypeScript's DOM library has no types for it. */
interface Alternative {
  readonly transcript: string
}
interface RecognitionResult {
  readonly length: number
  readonly [index: number]: Alternative
}
interface RecognitionEvent {
  readonly results: { readonly length: number; readonly [index: number]: RecognitionResult }
}
interface RecognitionError {
  readonly error: string
}
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: RecognitionError) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type RecognitionConstructor = new () => Recognition

const recognitionClass = (): RecognitionConstructor | null => {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const CAUSE: Readonly<Record<string, MicState>> = {
  "not-allowed": "denied",
  "service-not-allowed": "denied",
  "audio-capture": "noDevice",
  network: "network",
}

/**
 * Listen in one language. `onDone` receives the transcript when the listening
 * ends with words in it, by "done" or by a silence.
 */
export function useSpeech(locale: Locale, onDone: (heard: string) => void) {
  const [state, setState] = useState<MicState>(() => (recognitionClass() ? "idle" : "unsupported"))
  const [heard, setHeard] = useState("")
  const recognition = useRef<Recognition | null>(null)
  const silence = useRef<ReturnType<typeof setTimeout> | null>(null)
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null)
  const transcript = useRef("")

  // The latest scorer, read when the listening ends (a recognition event, not a render).
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  const finish = () => {
    const words = transcript.current.trim()
    if (words) done.current(words)
  }

  const clearSilence = () => {
    if (silence.current) clearTimeout(silence.current)
    silence.current = null
  }
  const clearTimers = () => {
    clearSilence()
    if (limit.current) clearTimeout(limit.current)
    limit.current = null
  }

  /** Abort the current recognition without letting its late events touch the next one. */
  const drop = () => {
    const r = recognition.current
    recognition.current = null
    clearTimers()
    if (!r) return
    r.onresult = null
    r.onerror = null
    r.onend = null
    r.abort()
  }

  const stop = () => {
    clearTimers()
    recognition.current?.stop()
  }

  const start = () => {
    const Class = recognitionClass()
    if (!Class) return setState("unsupported")
    drop()
    const r = new Class()
    r.lang = SPEECH_LANG[locale]
    r.continuous = true
    r.interimResults = true
    transcript.current = ""
    setHeard("")
    r.onresult = (e) => {
      if (recognition.current !== r) return
      let text = ""
      for (let i = 0; i < e.results.length; i++) text += e.results[i]?.[0]?.transcript ?? ""
      transcript.current = text
      setHeard(text)
      clearSilence()
      silence.current = setTimeout(() => r.stop(), SILENCE_MS)
    }
    r.onerror = (e) => {
      if (recognition.current !== r) return
      // "no-speech" and "aborted" are a silence or our own stop, not a fault.
      if (e.error === "no-speech" || e.error === "aborted") return
      setState(CAUSE[e.error] ?? "failed")
    }
    r.onend = () => {
      // A recognition aborted for a newer one ends later: it must not clear the newer one.
      if (recognition.current !== r) return
      clearTimers()
      recognition.current = null
      setState((s) => (s === "listening" ? "idle" : s))
      finish()
    }
    recognition.current = r
    try {
      r.start()
      setState("listening")
      limit.current = setTimeout(() => r.stop(), MAX_LISTEN_MS)
    } catch {
      setState("failed")
    }
  }

  // Leaving the card stops the microphone and forgets what it heard (SPEC REP-30).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `drop` only reads refs
  useEffect(() => () => drop(), [])

  return { state, heard, start, stop }
}
