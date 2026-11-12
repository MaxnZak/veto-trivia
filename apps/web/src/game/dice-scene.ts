import { CanvasTexture, DirectionalLight, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, WebGLRenderer } from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { DIFFICULTIES, DISCIPLINES } from "@vet-rounds/domain"
import type { DieSide } from "@/components/game/die"
import { FRAME_MS } from "./dice-physics"
import { paintSide } from "./die-paint"
import type { Flight } from "./throw"

/*
 * The thrown dice, drawn by three.js (SPEC TRV-12). This file is the only one
 * that needs three.js and is loaded on its own (dice-loader.ts), so only the
 * game pays for it.
 *
 * It draws what the physics recorded (throw.ts), over the table, on a canvas
 * with nothing behind the dice: the felt is the page's. The whole throw is
 * seen from straight above, as the table is, and the eye never moves: there
 * is nothing to undo when the dice stop. It is a near eye, though (EYE), so
 * the throw still has its depth: a die that rises comes towards the eye and
 * grows, leaving its shadow behind on the felt, a die away from under the eye
 * shows its sides, and one that tumbles shows them turning.
 * Each die is looked at from straight above the place where it comes to rest:
 * lying there it hides its own sides, and is the flat die of the tray (same
 * place, size, angle, face and shadow, the light a little to the top left as
 * in styles.css), put down under it there and then; the canvas melts into it.
 * Rounded ivory cubes, matt, each with the flat die's own soft shadow on the
 * felt (nearer and darker as it comes down), nothing that glows or shines.
 *
 * It must run on whatever the practice owns, so it is kept light: the canvas
 * is no bigger than the throw (its path is known beforehand), a shadow is one
 * blurred picture, and nothing is drawn outside a throw. One renderer serves
 * every throw of a game: making one, compiling its shaders and painting the
 * faces take long enough to be seen, so all of it is done before the first
 * throw. Between throws it draws nothing; `release` gives everything back
 * when the table is left.
 */

/** The die seen from above has corners of 22 % (styles.css). */
const RADIUS = 0.22
/** The side of a face's picture, and the width of the die in it: RoundedBoxGeometry spreads a picture over the flat of a face and half of each rounded edge. */
const PICTURE = 320
/**
 * How far above a die at rest the eye is, in dice. Near, so that height shows
 * as size (a die thrown three dice high is half as big again) and a die on
 * its way in shows its sides; any nearer and the sides of a die would bulge.
 */
const EYE = 9
/**
 * The height at which things are drawn at their true size: where a die at
 * rest is widest, just under its rounded top edges. Its outline is then the
 * flat die's. Its top face is nearer the eye by the radius of those edges,
 * and so drawn a little bigger: its picture is painted that much smaller.
 */
const TRUE_Z = 1 - RADIUS
const DIE_IN_PICTURE = (PICTURE / ((Math.PI * RADIUS) / 2 + 1 - 2 * RADIUS)) * ((EYE - RADIUS) / EYE)
/** The felt is further from the eye than that, and drawn smaller: a shadow on it is made that much bigger, to be the flat die's. */
const FELT_Z = 0.01
const ON_FELT = (EYE + TRUE_Z - FELT_Z) / EYE
/** How flat the faces read: 1 is the true rounded shape, more is flatter faces and a narrower bevel. */
const BEVEL = 2.5
/**
 * The shadow of a die, as the flat die has it (`.die-shadow` in styles.css):
 * the die's own shape in black, blurred by 7 % of its width, set 3.5 % to the
 * right and 6 % down, at 43 %. Up in the air it is further off, wider and
 * fainter, by these much per die of height.
 */
const SHADOW = { blur: 0.07, x: 0.035, y: 0.06, opacity: 0.43, drift: 0.2, grow: 0.1, fade: 0.55 }
/** The side of the shadow's picture, in dice and in pixels: room for the blur around the die. */
const SHADOW_SPAN = 1.6
const SHADOW_PICTURE = 128
/** Room kept around the dice on the canvas, in dice: half a die seen cornerwise, and its shadow. */
const MARGIN = 1.1
/** No more pixels than this on the canvas, however sharp the screen. */
const MOST_PIXELS = 2e6

export interface FlyingDie {
  readonly flight: Flight
  /** Its six faces; the first is the one it lands on. */
  readonly sides: ReadonlyArray<DieSide>
  /** Where it comes to rest: its centre, in pixels from the top left of the window. */
  readonly x: number
  readonly y: number
}

export interface Stage {
  /** The element the canvas goes in. It is fixed to the window; its place and size are set here, around the throw. */
  readonly host: HTMLElement
  /** The width of a die, in pixels. */
  readonly size: number
  readonly dice: ReadonlyArray<FlyingDie>
  /** The time of the throw, in milliseconds since it left the hand. */
  readonly clock: () => number
  /** When the flat dice are put down under the dice drawn, which lie exactly there (throw.ts), and when the canvas has melted into them. */
  readonly flatMs: number
  readonly endMs: number
  readonly onEnd: () => void
}

interface Studio {
  readonly renderer: WebGLRenderer
  readonly scene: Scene
  readonly camera: PerspectiveCamera
  readonly dice: ReadonlyArray<Mesh<RoundedBoxGeometry, Array<MeshLambertMaterial>>>
  readonly shadows: ReadonlyArray<Mesh<PlaneGeometry, MeshBasicMaterial>>
  /** The picture of each face a die can show, painted once. */
  readonly faces: ReadonlyMap<DieSide, CanvasTexture>
}
let studio: Studio | null = null
let stop: (() => void) | null = null

/** The shape of a die seen from above, in black, blurred: drawn as the shadow cast by a shape kept off the picture. */
const paintShadow = (): HTMLCanvasElement => {
  const canvas = document.createElement("canvas")
  canvas.width = SHADOW_PICTURE
  canvas.height = SHADOW_PICTURE
  const c = canvas.getContext("2d")
  if (!c) return canvas
  const die = SHADOW_PICTURE / SHADOW_SPAN
  c.shadowColor = "#000"
  // A canvas blurs by twice the radius CSS means.
  c.shadowBlur = 2 * SHADOW.blur * die
  c.shadowOffsetX = SHADOW_PICTURE * 2
  c.beginPath()
  c.roundRect((SHADOW_PICTURE - die) / 2 - SHADOW_PICTURE * 2, (SHADOW_PICTURE - die) / 2, die, die, RADIUS * die)
  c.fill()
  return canvas
}

const build = (): Studio => {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  // Each die is drawn in its turn, by its own eye, on the same picture.
  renderer.autoClear = false
  renderer.setClearColor(0x000000, 0)
  Object.assign(renderer.domElement.style, { width: "100%", height: "100%", display: "block" })

  const scene = new Scene()
  // Soft light from above (the sides of a die get the duller light of the table) and one key light from the top
  // left, a touch warm. Their strengths were measured, not guessed: together they show a face lying flat at its
  // own colours, those of the flat die. The soft light is the stronger and the key light well to the side, so the
  // rounded edges of a die at rest are lit as the flat die's bevel is: light to the top left, dull (not dark) to
  // the bottom right.
  const sky = new HemisphereLight(0xffffff, 0xc4b99a, 1.9)
  sky.position.set(0, 0, 1)
  const light = new DirectionalLight(0xfffdf8, 1.45)
  light.position.set(-7.9, 7.9, 24)
  scene.add(sky, light)

  const faces = new Map<DieSide, CanvasTexture>()
  for (const side of [...DISCIPLINES, ...DIFFICULTIES, "choose"] as const) {
    const texture = new CanvasTexture(paintSide(side, PICTURE, DIE_IN_PICTURE))
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    renderer.initTexture(texture)
    faces.set(side, texture)
  }
  const cube = new RoundedBoxGeometry(1, 1, 1, 6, RADIUS)
  // The die is round at the corners but its faces read as flat, with a narrow bevel (the flat die's): the light is
  // told so by leaning each normal towards the face it is nearest to. The shape itself is untouched.
  const normal = cube.getAttribute("normal")
  for (let i = 0; i < normal.count; i++) {
    const lean = [normal.getX(i), normal.getY(i), normal.getZ(i)].map((n) => Math.sign(n) * Math.abs(n) ** BEVEL)
    const length = Math.hypot(...lean)
    normal.setXYZ(i, (lean[0] as number) / length, (lean[1] as number) / length, (lean[2] as number) / length)
  }
  const dice = [0, 1].map(() => {
    const die = new Mesh(cube, [0, 1, 2, 3, 4, 5].map(() => new MeshLambertMaterial({ map: faces.get("choose") ?? null })))
    scene.add(die)
    return die
  })
  const blur = new CanvasTexture(paintShadow())
  const square = new PlaneGeometry(SHADOW_SPAN, SHADOW_SPAN)
  const shadows = [0, 1].map(() => {
    const shadow = new Mesh(square, new MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false }))
    scene.add(shadow)
    return shadow
  })
  return { renderer, scene, camera: new PerspectiveCamera(), dice, shadows, faces }
}

/** Makes the renderer, paints the faces and draws once, unseen, so the first throw starts at once. False where WebGL is not to be had. */
export const warmUp = (): boolean => {
  if (studio) return true
  try {
    studio = build()
    studio.renderer.setSize(1, 1, false)
    studio.renderer.render(studio.scene, studio.camera)
    warmUpError = null
    return true
  } catch (e) {
    studio = null
    // Kept for the lab, which says why the dice fell back to CSS.
    warmUpError = e instanceof Error ? e.message : String(e)
    console.error("three.js dice could not start", e)
    return false
  }
}

let warmUpError: string | null = null
/** Why the last warm-up failed, if it did. */
export const lastWarmUpError = (): string | null => warmUpError

/** Gives everything back: the table is left. */
export const release = (): void => {
  stop?.()
  if (!studio) return
  for (const die of studio.dice) for (const material of die.material) material.dispose()
  for (const texture of studio.faces.values()) texture.dispose()
  studio.dice[0]?.geometry.dispose()
  studio.shadows[0]?.geometry.dispose()
  studio.shadows[0]?.material.map?.dispose()
  for (const shadow of studio.shadows) shadow.material.dispose()
  studio.renderer.dispose()
  studio.renderer.forceContextLoss()
  studio = null
}

/** The die drawn has its faces in the order +x, -x, +y, -y, +z, -z; the flight ends +z up, so the landed face goes fifth. */
const FACE_ORDER = [1, 2, 3, 4, 0, 5] as const

/** Plays a throw. Returns what stops it and clears it away (also done by itself at the end). */
export const play = (stage: Stage): (() => void) => {
  stop?.()
  if (!studio && !warmUp()) {
    stage.onEnd()
    return () => undefined
  }
  const { renderer, scene, camera, dice, shadows, faces } = studio as Studio
  const { host, size } = stage

  // Where a die is on the screen (in pixels from its resting place, with how much bigger it is drawn) for a place in
  // dice from there: the eye is straight above the resting place, EYE above the height drawn at its true size.
  const seen = (z: number) => EYE / (EYE + TRUE_Z - z)
  // The canvas: around everywhere the dice and their shadows will be seen, within the window.
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  const reach = (px: number, py: number, half: number) => {
    box.left = Math.min(box.left, px - half)
    box.right = Math.max(box.right, px + half)
    box.top = Math.min(box.top, py - half)
    box.bottom = Math.max(box.bottom, py + half)
  }
  for (const { flight, x, y } of stage.dice) {
    for (let i = 0; i < flight.count; i++) {
      const dx = flight.frames[i * 7] as number
      const dy = flight.frames[i * 7 + 1] as number
      const dz = flight.frames[i * 7 + 2] as number
      const high = Math.max(0, dz - 0.5)
      reach(x + dx * seen(dz) * size, y - dy * seen(dz) * size, MARGIN * size * seen(dz + 0.5))
      reach(x + (dx + SHADOW.drift * high) * size, y - (dy - SHADOW.drift * high) * size, MARGIN * size * (1 + SHADOW.grow * high))
    }
  }
  const left = Math.max(0, Math.floor(box.left))
  const top = Math.max(0, Math.floor(box.top))
  const pixelsWide = Math.max(1, Math.min(window.innerWidth, Math.ceil(box.right)) - left)
  const pixelsHigh = Math.max(1, Math.min(window.innerHeight, Math.ceil(box.bottom)) - top)
  Object.assign(host.style, { left: `${left}px`, top: `${top}px`, width: `${pixelsWide}px`, height: `${pixelsHigh}px` })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MOST_PIXELS / (pixelsWide * pixelsHigh))))
  renderer.setSize(pixelsWide, pixelsHigh, false)
  host.append(renderer.domElement)

  // The world: one die wide is 1, x to the right, y up the screen from the top left of the canvas, z towards the eye.
  const width = pixelsWide / size
  const height = pixelsHigh / size
  const rests = stage.dice.map((d) => ({ x: (d.x - left) / size, y: -(d.y - top) / size }))
  dice.forEach((die, i) => {
    const flying = stage.dice[i]
    // The pictures are swapped, never the materials: nothing to compile when a throw starts.
    die.material.forEach((material, face) => (material.map = faces.get(flying?.sides[FACE_ORDER[face] as number] ?? "choose") ?? null))
  })
  const turned = new Matrix4()
  camera.rotation.set(0, 0, 0)
  const NEAR = 1
  const order = stage.dice.map((_, i) => i)

  const pose = (ms: number) => {
    stage.dice.forEach((flying, i) => {
      const die = dice[i]
      const rest = rests[i]
      if (!die || !rest) return
      const { frames, count } = flying.flight
      const at = Math.min(count - 1, Math.max(0, ms / FRAME_MS))
      const a = Math.floor(at) * 7
      const b = Math.min(count - 1, Math.floor(at) + 1) * 7
      const mix = at - Math.floor(at)
      const v = (j: number) => (frames[a + j] as number) + mix * ((frames[b + j] as number) - (frames[a + j] as number))
      die.position.set(rest.x + v(0), rest.y + v(1), v(2))
      // Two frames are a few degrees apart at most and on the same side of the quaternion sphere: a straight mix does.
      die.quaternion.set(v(3), v(4), v(5), v(6)).normalize()

      // Its shadow on the felt: under it, turned as the die is, bigger when the die shows more than one face to the
      // table. The light is to the top left, so the higher the die, the further its shadow to the bottom right.
      const shadow = shadows[i]
      if (!shadow) return
      // Once the flat die is under it, its shadow is the flat die's: two would be one too dark.
      shadow.material.opacity = 0
      if (ms >= stage.flatMs) return
      const m = turned.makeRotationFromQuaternion(die.quaternion).elements
      const up = [Math.abs(m[2] as number), Math.abs(m[6] as number), Math.abs(m[10] as number)]
      const top = up.indexOf(Math.max(...up))
      // The way one of the faces not on top points, on the table. A quarter turn more or less is the same square.
      const side = ((top + 1) % 3) * 4
      const high = Math.max(0, v(2) - 0.5)
      const spread = Math.sqrt((up[0] as number) + (up[1] as number) + (up[2] as number)) * (1 + SHADOW.grow * high)
      shadow.position.set(rest.x + (v(0) + SHADOW.x + SHADOW.drift * high) * ON_FELT, rest.y + (v(1) - SHADOW.y - SHADOW.drift * high) * ON_FELT, FELT_Z)
      shadow.rotation.z = Math.atan2(m[side + 1] as number, m[side] as number)
      shadow.scale.set(spread * ON_FELT, spread * ON_FELT, 1)
      shadow.material.opacity = SHADOW.opacity / (1 + SHADOW.fade * high)
    })
  }

  /** Draws the dice, the lowest first (the one above passes over it), each from straight above its resting place. */
  const draw = () => {
    renderer.clear()
    order.sort((a, b) => (dice[a]?.position.z ?? 0) - (dice[b]?.position.z ?? 0))
    for (const i of order) {
      const rest = rests[i]
      if (!rest) continue
      dice.forEach((die, j) => {
        die.visible = j === i
        ;(shadows[j] as Mesh).visible = j === i
      })
      // The canvas is a window in the plane drawn at its true size, EYE under the eye.
      const k = NEAR / EYE
      camera.position.set(rest.x, rest.y, TRUE_Z + EYE)
      camera.projectionMatrix.makePerspective((0 - rest.x) * k, (width - rest.x) * k, (0 - rest.y) * k, (-height - rest.y) * k, NEAR, EYE + 2)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      renderer.clearDepth()
      renderer.render(scene, camera)
    }
  }

  let frame = 0
  let shown = -1
  const clear = () => {
    if (stop !== clear) return
    stop = null
    cancelAnimationFrame(frame)
    renderer.domElement.remove()
    // Nothing is drawn until the next throw: hold no canvas to speak of meanwhile.
    renderer.setSize(1, 1, false)
  }
  const tick = () => {
    const ms = stage.clock()
    if (ms >= stage.endMs) {
      clear()
      stage.onEnd()
      return
    }
    // A clock held on a frame (the lab) costs nothing.
    if (ms !== shown) {
      pose(ms)
      draw()
      shown = ms
    }
    frame = requestAnimationFrame(tick)
  }
  stop = clear
  tick()
  return clear
}
