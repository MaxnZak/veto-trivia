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
 * with nothing behind the dice: the felt is the page's. While they fly the
 * eye is that of a player at the table: near, and leaning well back from the
 * vertical, so it looks across the felt and sees the sides of the dice, their
 * height above their shadows, every bounce and every edge they roll over. A
 * die seen from straight above is a square that turns, whatever it does. Only
 * when the dice are down does the eye rise to straight above them, far up,
 * with the light a little to the top left as for the flat die (styles.css): so
 * the die that comes to rest is the one left lying there.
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
const DIE_IN_PICTURE = PICTURE / ((Math.PI * RADIUS) / 2 + 1 - 2 * RADIUS)
/** How far the eye is from the dice, in dice: near while they fly (height shows as size), then far, where a die at rest hides its sides. */
const EYE_NEAR = 9
const EYE_FAR = 400
/** How far it leans back from the vertical while they fly, towards the bottom of the screen (where the players sit), in radians. */
const EYE_LEAN = (42 * Math.PI) / 180
/** How long it takes to rise to straight above the dice. It gets there when the stage says (`aboveMs`), not before the last die is down. */
const EYE_RISE_MS = 460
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
  /** When the eye is straight above the dice (the last die lies still a little before), and when the canvas has handed over to the flat dice. */
  readonly aboveMs: number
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
  renderer.setClearColor(0x000000, 0)
  Object.assign(renderer.domElement.style, { width: "100%", height: "100%", display: "block" })

  const scene = new Scene()
  // Soft light from above (the sides of a die get the duller light of the table) and one key light from the top
  // left, a touch warm. Their strengths were measured, not guessed: together they show a face lying flat at its
  // own colours, those of the flat die.
  const sky = new HemisphereLight(0xffffff, 0xc4b99a, 1.15)
  sky.position.set(0, 0, 1)
  const light = new DirectionalLight(0xfffdf8, 2.08)
  light.position.set(-3.4, 3.4, 24)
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

  // The eye looks at the middle of the resting dice, at the height of their faces (z = 1): that point never moves on
  // the screen, and a face lying there is seen at its true size once the eye is straight above.
  const midX = stage.dice.reduce((sum, d) => sum + d.x, 0) / Math.max(1, stage.dice.length)
  const midY = stage.dice.reduce((sum, d) => sum + d.y, 0) / Math.max(1, stage.dice.length)
  /** Where the eye is at a time of the throw: how far from that point, and how far it leans back. */
  const eyeAt = (ms: number) => {
    const rise = Math.min(1, Math.max(0, (ms - (stage.aboveMs - EYE_RISE_MS)) / EYE_RISE_MS))
    const eased = rise * rise * (3 - 2 * rise)
    return { far: 1 / (1 / EYE_NEAR + eased * (1 / EYE_FAR - 1 / EYE_NEAR)), lean: EYE_LEAN * (1 - eased) }
  }
  // The canvas: around everywhere the dice will be seen, by that moving eye, within the window.
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (const { flight, x, y } of stage.dice) {
    for (let i = 0; i * FRAME_MS <= stage.aboveMs; i++) {
      const at = Math.min(i, flight.count - 1) * 7
      const { far, lean } = eyeAt(i * FRAME_MS)
      // From the point looked at, in dice: across the screen, up it, and up from the table.
      const dx = (x - midX) / size + (flight.frames[at] as number)
      const dy = (midY - y) / size + (flight.frames[at + 1] as number)
      const dz = (flight.frames[at + 2] as number) - 1
      const seen = far / (far + dy * Math.sin(lean) - dz * Math.cos(lean))
      const px = midX + dx * seen * size
      const py = midY - (dy * Math.cos(lean) + dz * Math.sin(lean)) * seen * size
      box.left = Math.min(box.left, px - MARGIN * size * seen)
      box.right = Math.max(box.right, px + MARGIN * size * seen)
      box.top = Math.min(box.top, py - MARGIN * size * seen)
      box.bottom = Math.max(box.bottom, py + MARGIN * size * seen)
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
  const eyeX = (midX - left) / size
  const eyeY = -(midY - top) / size
  const rests = stage.dice.map((d) => ({ x: (d.x - left) / size, y: -(d.y - top) / size }))
  dice.forEach((die, i) => {
    const flying = stage.dice[i]
    die.visible = !!flying
    ;(shadows[i] as Mesh).visible = !!flying
    // The pictures are swapped, never the materials: nothing to compile when a throw starts.
    die.material.forEach((material, face) => (material.map = faces.get(flying?.sides[FACE_ORDER[face] as number] ?? "choose") ?? null))
  })
  const turned = new Matrix4()

  const pose = (ms: number) => {
    // The eye turns about the point it looks at, which stays put on the canvas. The canvas is a window in the plane
    // through that point, square to the eye: once the eye is straight above, that plane is the faces of the dice at
    // rest (z = 1), drawn pixel for pixel where the flat dice lie.
    const { far, lean } = eyeAt(ms)
    const near = Math.max(0.5, far - 8)
    const k = near / far
    camera.position.set(eyeX, eyeY - far * Math.sin(lean), 1 + far * Math.cos(lean))
    camera.rotation.set(lean, 0, 0)
    camera.projectionMatrix.makePerspective((0 - eyeX) * k, (width - eyeX) * k, (0 - eyeY) * k, (-height - eyeY) * k, near, far + 8)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()

    stage.dice.forEach((flying, i) => {
      const die = dice[i]
      if (!die) return
      const { frames, count } = flying.flight
      const at = Math.min(count - 1, Math.max(0, ms / FRAME_MS))
      const a = Math.floor(at) * 7
      const b = Math.min(count - 1, Math.floor(at) + 1) * 7
      const mix = at - Math.floor(at)
      const v = (j: number) => (frames[a + j] as number) + mix * ((frames[b + j] as number) - (frames[a + j] as number))
      die.position.set((rests[i]?.x ?? 0) + v(0), (rests[i]?.y ?? 0) + v(1), v(2))
      // Two frames are a few degrees apart at most and on the same side of the quaternion sphere: a straight mix does.
      die.quaternion.set(v(3), v(4), v(5), v(6)).normalize()

      // Its shadow on the felt: under it, turned as the die is, bigger when the die shows more than one face to the table.
      const shadow = shadows[i]
      if (!shadow) return
      const m = turned.makeRotationFromQuaternion(die.quaternion).elements
      const up = [Math.abs(m[2] as number), Math.abs(m[6] as number), Math.abs(m[10] as number)]
      const top = up.indexOf(Math.max(...up))
      // The way one of the faces not on top points, on the table. A quarter turn more or less is the same square.
      const side = ((top + 1) % 3) * 4
      const high = Math.max(0, v(2) - 0.5)
      const spread = Math.sqrt((up[0] as number) + (up[1] as number) + (up[2] as number)) * (1 + SHADOW.grow * high)
      shadow.position.set(die.position.x + SHADOW.x + SHADOW.drift * high, die.position.y - SHADOW.y - SHADOW.drift * high, 0.01)
      shadow.rotation.z = Math.atan2(m[side + 1] as number, m[side] as number)
      shadow.scale.set(spread, spread, 1)
      shadow.material.opacity = SHADOW.opacity / (1 + SHADOW.fade * high)
    })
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
      renderer.render(scene, camera)
      shown = ms
    }
    frame = requestAnimationFrame(tick)
  }
  stop = clear
  tick()
  return clear
}
