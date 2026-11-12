import { POINTS } from "@vet-rounds/domain"
import { CHIP } from "@/components/game/chip"
import { isDifficulty, type DieSide } from "@/components/game/die"
import { DISCIPLINE_ICON } from "@/components/game/game-icon"
import { GAME_ICON_PATHS } from "@/components/game/game-icon-paths"

/*
 * The faces of a die, painted for the die drawn by three.js (SPEC TRV-12).
 * They are the faces of the flat die (components/game/die.tsx, styles.css):
 * same engravings, same chips, same proportions, so that the die that tumbles
 * is the die that is left lying. Sizes below are shares of the die's width.
 */
const ICON = 0.85 * 0.56
const CHIP_SIZE = 0.46
const WELL = CHIP_SIZE + 2 * 0.04
const QUESTION = 0.6
const IVORY = "#f9f4e7"
const DISPLAY = '"Alfa Slab One"'

/** Loads the face of the numbers before they are painted. */
export const loadDieFont = (): Promise<unknown> => (typeof document !== "undefined" && document.fonts ? document.fonts.load(`40px ${DISPLAY}`) : Promise.resolve())

/** What gives the value of a colour of the theme (`var(--name)`), or the colour itself. */
export type Colours = (value: string) => string
/**
 * The colours of the theme as they are now, each one asked of the page once:
 * for whoever paints several faces in a row (the page's styles are read once,
 * not at every colour of every face).
 */
export const themeColours = (): Colours => {
  let style: CSSStyleDeclaration | null = null
  const known = new Map<string, string>()
  return (value) => {
    if (!value.startsWith("var(")) return value
    let found = known.get(value)
    if (found === undefined) {
      style ??= getComputedStyle(document.documentElement)
      found = style.getPropertyValue(value.slice(4, -1)).trim()
      known.set(value, found)
    }
    return found
  }
}

/** `px`: the side of the picture. `die`: the width of the die in it (three.js spreads a picture a little past a face's edges). `colour`: the theme's colours, for whoever paints more than one face. */
export const paintSide = (side: DieSide, px: number, die: number, colour: Colours = themeColours()): HTMLCanvasElement => {
  const canvas = document.createElement("canvas")
  canvas.width = px
  canvas.height = px
  const c = canvas.getContext("2d")
  if (!c) return canvas
  const mid = px / 2
  // One pixel of the flat die (112 wide): the depth of an engraving.
  const cut = die / 112
  c.fillStyle = IVORY
  c.fillRect(0, 0, px, px)
  c.textAlign = "center"

  /** Engraved: a light lower edge and a dark upper edge, then the thing itself. */
  const engraved = (ink: string, draw: () => void) => {
    for (const [dy, fill] of [[cut, "rgb(255 255 255 / 0.95)"], [-cut, "rgb(26 23 18 / 0.38)"], [0, ink]] as const) {
      c.save()
      c.translate(0, dy)
      c.fillStyle = fill
      draw()
      c.restore()
    }
  }
  /** Text centred on the middle of the face by its ink, not by its line. */
  const centred = (text: string, size: number) => {
    c.font = `${size}px ${DISPLAY}`
    const m = c.measureText(text)
    c.fillText(text, mid, mid + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
  }

  if (side === "choose") {
    engraved(colour("var(--card-red)"), () => centred("?", QUESTION * die))
  } else if (isDifficulty(side)) {
    const chip = CHIP[side]
    const disc = (radius: number, fill: string) => {
      c.beginPath()
      c.arc(mid, mid, radius, 0, 2 * Math.PI)
      c.fillStyle = fill
      c.fill()
    }
    // The well the chip sits in: shaded at the top, lit at the bottom.
    disc((WELL * die) / 2 + cut, "rgb(26 23 18 / 0.3)")
    c.save()
    c.translate(0, cut)
    disc((WELL * die) / 2, "#ffffff")
    c.restore()
    disc((WELL * die) / 2 - cut * 0.5, "#e4dcc4")
    // The chip: its colour, a dashed white ring just inside its edge, its points.
    disc((CHIP_SIZE * die) / 2 + 2 * cut, colour(chip.c))
    c.beginPath()
    c.arc(mid, mid, (CHIP_SIZE * die) / 2 - cut, 0, 2 * Math.PI)
    c.setLineDash([5 * cut, 4 * cut])
    c.lineWidth = 2 * cut
    c.strokeStyle = "rgb(255 255 255 / 0.75)"
    c.stroke()
    c.fillStyle = colour(chip.t)
    centred(String(POINTS[side]), CHIP_SIZE * 0.44 * die)
  } else {
    const path = new Path2D(GAME_ICON_PATHS[DISCIPLINE_ICON[side]])
    const size = ICON * die
    engraved(colour(`var(--${side})`), () => {
      c.translate(mid - size / 2, mid - size / 2)
      c.scale(size / 512, size / 512)
      c.fill(path)
    })
  }
  return canvas
}
