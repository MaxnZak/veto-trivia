/**
 * A question cut down to its subject, for the reflection's bullets (SPEC §7.6):
 * "IRIS staging" earns its place, "a nephrology question" does not. The bank's
 * capitals are kept: lowering "ACTH" or "Addison" would turn a term into a typo.
 */
export const topicOf = (text: string): string => {
  const original = text.replace(/\s+/g, " ").trim()
  let s = original
  if (!s) return ""

  s = s.replace(/^(true or false|vrai ou faux|verdadero o falso)\s*[?:.,-]*\s*/i, "")

  // "…thrombus formation: ~5mm? ~10mm? ~15mm?" — inline options are not the topic.
  const q = s.indexOf("?")
  if (q > 0 && s.slice(q + 1).includes("?")) s = s.slice(0, q + 1)
  const colon = s.lastIndexOf(":")
  if (colon > 20 && s.length - colon < 60) s = s.slice(0, colon)
  s = s.replace(/[?.\s]+$/, "")

  // Peel off the interrogative scaffolding, longest form first.
  s = s.replace(/^(what|which)\s+(is|are|was|were)\s+(the\s+)?(name|term|word|definition)\s+(of|for|given to)\s+/i, "")
  s = s.replace(/^(what|which)\s+(is|are|was|were)\s+/i, "")
  s = s.replace(/^(what|which)\s+(does|do|did|can|could|would|should)\s+/i, "")
  s = s.replace(/^(name|list|give|cite)\s+(me\s+)?(\d+\s+(of\s+the\s+\d+\s+)?)?(the\s+)?/i, "")
  s = s.replace(/^(why|when|where|who)\s+/i, "")
  // Never leave the preposition that pointed at what was cut.
  s = s.replace(/^(of|for|to|by|with|from|about)\s+/i, "").trim()

  // Whittled down to nothing worth reading ("What is a PDA?" → "a PDA"): keep the question.
  if (s.length < 10) return original
  if (s.length > 96) {
    const cut = s.lastIndexOf(" ", 96)
    s = `${s.slice(0, cut > 40 ? cut : 96)}…`
  }
  return s
}

const LOWERABLE = /^(which|what|the|a|an|in|at|on|is|are|do|does|did|can|could|would|should|how|when|why|where|who|true|false|name|list|give)\b/i

/** A topic dropped into the middle of a sentence: only scaffolding words are lowered. */
export const inline = (topic: string): string => (LOWERABLE.test(topic) ? topic.charAt(0).toLowerCase() + topic.slice(1) : topic)
