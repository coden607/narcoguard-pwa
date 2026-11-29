// Studio 3D showcase of the NarcoGuard NG concept watch, styled after the public concept renders:
// brushed titanium and rose-gold cases side by side, a three-piece link bracelet with solar-cell
// inlays on the centre links, a domed glass crystal over a dark face with a heartbeat-style trace.
// Visual approximation only, built from simplified primitives at an arbitrary scene scale. It is
// deliberately NOT the engineering model and uses no real dimensions, components or part data.
// Loaded with a dynamic import so three.js never touches the first paint or any emergency screen.
import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { framesTooSlow } from "@/lib/showcase-mode"

export interface HoloWatchScene {
  setTilt: (rx: number, ry: number) => void
  setTheme: (theme: "dark" | "light") => void
  setActive: (active: boolean) => void
  resize: () => void
  dispose: () => void
}

const DEG = Math.PI / 180

/** The two concept finishes shown in the renders. Colours are artistic, not material specs. */
const FINISHES = {
  titanium: { color: 0x7c7871, polished: 0xa6a199 },
  rose: { color: 0xc07a5c, polished: 0xdc9a7a },
} as const
type Finish = keyof typeof FINISHES

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext("2d")!)
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Deterministic pseudo-random so the brushed grain looks the same on every load. */
function rand(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

/** Fine directional grain for the brushed-metal roughness map. */
function brushedRoughness(): THREE.CanvasTexture {
  const r = rand(7)
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "rgb(120,120,120)"
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 900; i++) {
      const v = 90 + Math.floor(r() * 80)
      ctx.strokeStyle = `rgba(${v},${v},${v},0.55)`
      ctx.lineWidth = 0.5 + r()
      const y = r() * 256
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(256, y + (r() - 0.5) * 2)
      ctx.stroke()
    }
  }, false)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** Monocrystalline-style solar inlay: deep blue cells with thin silver grid lines. */
function solarTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 160, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 160)
    g.addColorStop(0, "#0b1a3d")
    g.addColorStop(0.5, "#13295c")
    g.addColorStop(1, "#091532")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 160)
    ctx.strokeStyle = "rgba(170,190,220,0.55)"
    ctx.lineWidth = 2
    for (let x = 0; x <= 256; x += 256 / 4) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 160); ctx.stroke() }
    for (let y = 0; y <= 160; y += 160 / 2) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke() }
    ctx.strokeStyle = "rgba(150,170,210,0.18)"
    ctx.lineWidth = 1
    for (let x = 8; x < 256; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 160); ctx.stroke() }
  })
}

/**
 * Dark dial with a decorative heartbeat-style trace and a red ring arc, matching the concept renders.
 * Purely illustrative artwork: it is drawn once and never shows or implies live readings.
 */
function faceTexture(): THREE.CanvasTexture {
  const size = 1024
  return canvasTexture(size, size, (ctx) => {
    const c = size / 2
    const bg = ctx.createRadialGradient(c * 0.8, c * 0.7, 20, c, c, c)
    bg.addColorStop(0, "#1d1f24")
    bg.addColorStop(0.7, "#0b0c0f")
    bg.addColorStop(1, "#050506")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, size, size)

    // Thin full ring plus the bright arc sweeping from about 8 o'clock round to 4 o'clock.
    ctx.lineCap = "round"
    ctx.strokeStyle = "rgba(220,70,50,0.28)"
    ctx.lineWidth = 6
    ctx.beginPath(); ctx.arc(c, c, c * 0.78, 0, Math.PI * 2); ctx.stroke()
    ctx.shadowColor = "rgba(255,70,40,0.9)"
    ctx.shadowBlur = 28
    const arc = ctx.createLinearGradient(0, c, size, c)
    arc.addColorStop(0, "#c2301f")
    arc.addColorStop(0.5, "#ff5a3c")
    arc.addColorStop(1, "#e2412b")
    ctx.strokeStyle = arc
    ctx.lineWidth = 16
    ctx.beginPath(); ctx.arc(c, c, c * 0.78, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke()
    ctx.lineWidth = 10
    ctx.beginPath(); ctx.arc(c, c, c * 0.78, Math.PI * 1.02, Math.PI * 1.12); ctx.stroke()

    // Heartbeat-style waveform across the middle (decorative curve, not a recording).
    ctx.strokeStyle = "#ff6a48"
    ctx.lineWidth = 7
    ctx.shadowBlur = 24
    ctx.beginPath()
    const x0 = c - c * 0.82
    const x1 = c + c * 0.82
    for (let i = 0; i <= 400; i++) {
      const x = x0 + ((x1 - x0) * i) / 400
      const u = (x - c) / (c * 0.82)
      const env = Math.exp(-Math.pow(u * 1.6, 2))
      const y = c - Math.sin(u * Math.PI * 4.2 + 0.4) * c * 0.2 * env
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.shadowBlur = 0

    // Two small page dots.
    ctx.fillStyle = "#f2f2f2"
    ctx.beginPath(); ctx.arc(c - 22, c + c * 0.52, 11, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = "#9a9a9a"
    ctx.beginPath(); ctx.arc(c + 18, c + c * 0.52, 8, 0, Math.PI * 2); ctx.fill()

    // Small, honest label: this is a concept, not a live display.
    ctx.fillStyle = "rgba(230,230,230,0.55)"
    ctx.font = "600 30px system-ui, sans-serif"
    ctx.textAlign = "center"
    ctx.fillText("CONCEPT", c, c - c * 0.5)
  })
}

/** Soft contact shadow under each watch. */
function shadowTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128)
    g.addColorStop(0, "rgba(0,0,0,0.75)")
    g.addColorStop(0.5, "rgba(0,0,0,0.35)")
    g.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  })
}

/** Studio environment: dark room with soft boxes and strip lights for crisp metal reflections. */
function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = new THREE.Scene()
  env.background = new THREE.Color(0x323338)
  const geos: THREE.BufferGeometry[] = []
  const mats: THREE.Material[] = []
  const panel = (w: number, h: number, intensity: number, tint: number, pos: [number, number, number], look: [number, number, number] = [0, 0, 0]) => {
    const g = new THREE.PlaneGeometry(w, h)
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    m.color.set(tint).multiplyScalar(intensity)
    geos.push(g); mats.push(m)
    const mesh = new THREE.Mesh(g, m)
    mesh.position.set(...pos)
    mesh.lookAt(...look)
    env.add(mesh)
  }
  panel(10, 7, 1.8, 0xffffff, [0, 6, 2])       // overhead soft box
  panel(3, 8, 2.2, 0xffffff, [-6, 1, 2])       // left strip
  panel(3, 8, 1.6, 0xfff1e6, [6, 0.5, 1])      // right strip, slightly warm
  panel(9, 4, 1.0, 0xdde8ff, [0, 1, 7])        // front fill
  panel(6, 4, 0.6, 0xffd2b8, [0, -3, -6])      // low warm kicker
  panel(14, 14, 0.35, 0xffffff, [0, -6, 0])    // floor bounce
  const tex = pmrem.fromScene(env, 0.03).texture
  for (const g of geos) g.dispose()
  for (const m of mats) m.dispose()
  pmrem.dispose()
  return tex
}

export function createHoloWatchScene(canvas: HTMLCanvasElement, initialTheme: "dark" | "light", onTooSlow?: () => void): HoloWatchScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(x: T) => { disposables.push(x); return x }

  const scene = new THREE.Scene()
  scene.environment = track(studioEnvironment(renderer))

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)

  scene.add(new THREE.AmbientLight(0xffffff, 0.15))
  const key = new THREE.DirectionalLight(0xffffff, 1.1)
  key.position.set(-3, 5, 6)
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xffe6d6, 0.8)
  rim.position.set(5, 2, -4)
  scene.add(rim)

  // Shared textures and geometry.
  const grain = track(brushedRoughness())
  const solarTex = track(solarTexture())
  const faceTex = track(faceTexture())
  const shadowTex = track(shadowTexture())

  const glass = track(new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.03, transmission: 1, thickness: 0.12, ior: 1.5,
    clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 0.6, envMapIntensity: 0.55,
  }))
  const faceMat = track(new THREE.MeshBasicMaterial({ map: faceTex, toneMapped: false }))
  const solarMat = track(new THREE.MeshPhysicalMaterial({ map: solarTex, metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.9 }))
  const rimGlow = track(new THREE.MeshStandardMaterial({ color: 0x8a2a18, emissive: 0xff4a2a, emissiveIntensity: 0.55, metalness: 0.6, roughness: 0.3 }))
  const darkGap = track(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6, metalness: 0.4 }))
  const shadowMat = track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }))

  // Case: a lathe profile (back, flank, stepped bezel) turned to face +z. Arbitrary scene units.
  const caseProfile = [
    [0.0, -0.3], [0.78, -0.3], [0.9, -0.26], [0.98, -0.16], [1.01, -0.04], [1.0, 0.08], [0.98, 0.16],
    [0.95, 0.21], [0.9, 0.235], [0.82, 0.235], [0.8, 0.2],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const caseGeo = track(new THREE.LatheGeometry(caseProfile, 128))
  caseGeo.rotateX(Math.PI / 2)
  const rimGeo = track(new THREE.TorusGeometry(0.805, 0.012, 12, 128))
  const faceGeo = track(new THREE.CircleGeometry(0.8, 128))
  // Domed crystal: a shallow spherical cap.
  const domeR = 2.4
  const domeTheta = Math.asin(0.82 / domeR)
  const domeGeo = track(new THREE.SphereGeometry(domeR, 96, 16, 0, Math.PI * 2, 0, domeTheta))
  domeGeo.rotateX(Math.PI / 2)
  domeGeo.translate(0, 0, 0.215 - domeR * Math.cos(domeTheta))

  // Chamfered lugs (profile in the y/z plane, extruded across the band).
  const lugShape = (sign: 1 | -1) => {
    const pts: [number, number][] = [[0.76, -0.26], [1.18, -0.16], [1.26, -0.04], [1.2, 0.1], [0.86, 0.2]]
    const s = new THREE.Shape()
    const ordered = sign === 1 ? pts : pts.slice().reverse()
    ordered.forEach(([y, z], i) => (i === 0 ? s.moveTo(sign * y, z) : s.lineTo(sign * y, z)))
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 4 })
    // Shape lies in x/y: map shape x -> world y, shape y -> world z, extrusion -> world x.
    g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, -0.1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1))
    return track(g)
  }
  const lugTop = lugShape(1)
  const lugBottom = lugShape(-1)
  const endLinkGeo = track(new RoundedBoxGeometry(0.72, 0.16, 0.15, 3, 0.035))

  const crownGeo = track(new THREE.CylinderGeometry(0.115, 0.115, 0.16, 36))
  const crownCapGeo = track(new THREE.CylinderGeometry(0.095, 0.115, 0.03, 36))
  const ridgeGeo = track(new THREE.BoxGeometry(0.012, 0.15, 0.02))
  const pusherGeo = track(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 24))

  // Bracelet path: from the top lug, up and round behind the wrist, back to the bottom lug.
  const pathPts = [
    [1.24, -0.03], [1.56, -0.1], [1.82, -0.36], [1.94, -0.8], [1.82, -1.32], [1.42, -1.82], [0.76, -2.12], [0, -2.22],
    [-0.76, -2.12], [-1.42, -1.82], [-1.82, -1.32], [-1.94, -0.8], [-1.82, -0.36], [-1.56, -0.1], [-1.24, -0.03],
  ].map(([y, z]) => new THREE.Vector3(0, y, z))
  const path = new THREE.CatmullRomCurve3(pathPts, false, "centripetal")
  const loopCentre = new THREE.Vector3(0, 0, -1.0)
  const PITCH = 0.3
  const links = Math.floor(path.getLength() / PITCH)
  const centreLinkGeo = track(new RoundedBoxGeometry(0.42, PITCH * 0.94, 0.15, 3, 0.035))
  const outerLinkGeo = track(new RoundedBoxGeometry(0.24, PITCH * 0.94, 0.13, 3, 0.035))
  const solarGeo = track(new THREE.PlaneGeometry(0.34, PITCH * 0.74))
  const claspGeo = track(new RoundedBoxGeometry(0.86, 0.95, 0.05, 3, 0.02))
  const claspBtnGeo = track(new THREE.TorusGeometry(0.055, 0.012, 10, 32))
  // Solar inlays on the centre links nearest the case, like the renders (two above, three below).
  const solarIdx = new Set([0, 1, links - 1, links - 2, links - 3])

  const linkFrames = Array.from({ length: links }, (_, i) => {
    const u = (i + 0.5) / links
    const p = path.getPointAt(u)
    const t = path.getTangentAt(u)
    const x = new THREE.Vector3(1, 0, 0)
    const out = p.clone().sub(loopCentre)
    const n = new THREE.Vector3().crossVectors(x, t).normalize()
    if (n.dot(out) < 0) n.negate()
    const y = new THREE.Vector3().crossVectors(n, x).normalize()
    return { p, basis: new THREE.Matrix4().makeBasis(x, y, n) }
  })

  const shadowGeo = track(new THREE.PlaneGeometry(3.6, 2.6))

  function buildWatch(finish: Finish): THREE.Group {
    const tone = FINISHES[finish]
    const brushed = track(new THREE.MeshPhysicalMaterial({
      color: tone.color, metalness: 1, roughness: 0.55, roughnessMap: grain, anisotropy: 0.6, envMapIntensity: 1.1,
    }))
    const polished = track(new THREE.MeshPhysicalMaterial({ color: tone.polished, metalness: 1, roughness: 0.22, clearcoat: 0.4, envMapIntensity: 1.2 }))
    const g = new THREE.Group()

    g.add(new THREE.Mesh(caseGeo, brushed))
    const rimMesh = new THREE.Mesh(rimGeo, rimGlow)
    rimMesh.position.z = 0.205
    g.add(rimMesh)
    const face = new THREE.Mesh(faceGeo, faceMat)
    face.position.z = 0.19
    g.add(face)
    g.add(new THREE.Mesh(domeGeo, glass))

    for (const [geo, side] of [[lugTop, 1], [lugBottom, -1]] as const) {
      for (const x of [-0.36, 0.36]) {
        const lug = new THREE.Mesh(geo, brushed)
        lug.position.x = x
        g.add(lug)
      }
      const endLink = new THREE.Mesh(endLinkGeo, brushed)
      endLink.position.set(0, side * 1.12, -0.03)
      g.add(endLink)
    }

    // Crown at about 2 o'clock with ridges, plus a pusher at about 4 o'clock.
    const crown = new THREE.Group()
    crown.add(new THREE.Mesh(crownGeo, polished))
    const cap = new THREE.Mesh(crownCapGeo, polished)
    cap.position.y = 0.095
    crown.add(cap)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const r = new THREE.Mesh(ridgeGeo, brushed)
      r.position.set(Math.cos(a) * 0.118, 0, Math.sin(a) * 0.118)
      r.rotation.y = -a
      crown.add(r)
    }
    const crownA = 18 * DEG
    crown.rotation.z = crownA - Math.PI / 2
    crown.position.set(Math.cos(crownA) * 1.06, Math.sin(crownA) * 1.06, 0)
    g.add(crown)
    const pusherA = -38 * DEG
    const pusher = new THREE.Mesh(pusherGeo, polished)
    pusher.rotation.z = pusherA - Math.PI / 2
    pusher.position.set(Math.cos(pusherA) * 1.02, Math.sin(pusherA) * 1.02, -0.02)
    g.add(pusher)

    // Bracelet as instanced links: one centre link and two outer links per row.
    const centre = new THREE.InstancedMesh(centreLinkGeo, brushed, links)
    const outer = new THREE.InstancedMesh(outerLinkGeo, brushed, links * 2)
    const solar = new THREE.InstancedMesh(solarGeo, solarMat, solarIdx.size)
    const m = new THREE.Matrix4()
    const off = new THREE.Matrix4()
    let s = 0
    linkFrames.forEach(({ p, basis }, i) => {
      m.copy(basis).setPosition(p)
      centre.setMatrixAt(i, m)
      for (const [k, side] of [[0, -1], [1, 1]] as const) {
        off.makeTranslation(side * 0.345, 0, -0.01)
        outer.setMatrixAt(i * 2 + k, m.clone().multiply(off))
      }
      if (solarIdx.has(i)) {
        off.makeTranslation(0, 0, 0.0765)
        solar.setMatrixAt(s++, m.clone().multiply(off))
      }
    })
    g.add(centre, outer, solar)

    // Fold-over clasp plate at the back of the loop, with a small release button.
    const back = linkFrames[Math.floor(links / 2)]
    const onBack = (dz: number) => new THREE.Matrix4().makeTranslation(back.p).multiply(back.basis).multiply(new THREE.Matrix4().makeTranslation(0, 0, dz))
    const clasp = new THREE.Mesh(claspGeo, brushed)
    clasp.applyMatrix4(onBack(0.09))
    const btn = new THREE.Mesh(claspBtnGeo, darkGap)
    btn.applyMatrix4(onBack(0.118))
    g.add(clasp, btn)

    const shadow = new THREE.Mesh(shadowGeo, shadowMat)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(0, -2.05, -1.1)
    g.add(shadow)
    return g
  }

  const pair = new THREE.Group()
  scene.add(pair)
  const watches = (["titanium", "rose"] as const).map((finish, i) => {
    const holder = new THREE.Group()
    const w = buildWatch(finish)
    // Three-quarter view like the renders: dial turned to the viewer's left, crown side forward.
    w.rotation.set(0, -30 * DEG, 0)
    holder.add(w)
    holder.position.x = i === 0 ? -1.3 : 1.3
    pair.add(holder)
    return holder
  })

  // Subtle holographic accents, kept behind the hardware.
  const ringMat = track(new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }))
  const ringMat2 = track(new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }))
  const ringA = new THREE.Mesh(track(new THREE.TorusGeometry(3.6, 0.008, 8, 220)), ringMat)
  const ringB = new THREE.Mesh(track(new THREE.TorusGeometry(4.0, 0.006, 8, 220)), ringMat2)
  ringA.rotation.x = 80 * DEG
  ringA.position.set(0, -2.05, -1.1)
  ringB.rotation.x = 84 * DEG
  ringB.position.set(0, -2.1, -1.1)
  scene.add(ringA, ringB)

  const count = 360
  const pos = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    // Deterministic golden-angle shell: decorative only.
    const t = (i + 0.5) / count
    const inc = Math.acos(1 - 2 * t)
    const az = Math.PI * (1 + Math.sqrt(5)) * i
    const r = 4.6 + ((i * 37) % 11) / 20
    pos[i * 3] = r * Math.sin(inc) * Math.cos(az) * 1.3
    pos[i * 3 + 1] = r * Math.cos(inc) * 0.7
    pos[i * 3 + 2] = r * Math.sin(inc) * Math.sin(az) - 2
  }
  const ptsGeo = track(new THREE.BufferGeometry())
  ptsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3))
  const ptsMat = track(new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.02, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }))
  const points = new THREE.Points(ptsGeo, ptsMat)
  scene.add(points)

  function setTheme(theme: "dark" | "light") {
    const dark = theme === "dark"
    ringMat.color.set(dark ? 0x22d3ee : 0x0891b2)
    ringMat2.color.set(dark ? 0xc084fc : 0x7c3aed)
    ptsMat.color.set(dark ? 0x67e8f9 : 0x0e7490)
    shadowMat.opacity = dark ? 0.85 : 0.4
    // Additive glow vanishes on white; light theme uses normal blending instead.
    for (const m of [ringMat, ringMat2, ptsMat]) { m.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending; m.needsUpdate = true }
    renderer.toneMappingExposure = dark ? 1.05 : 0.95
  }
  setTheme(initialTheme)

  const target = { rx: 0, ry: 0 }
  let active = true
  let raf = 0
  let last = performance.now()
  let sway = 0

  function resize() {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Fit the pair (about 7.4 x 4.4 scene units) in either orientation.
    const fitH = 4.7 / 2 / Math.tan((camera.fov / 2) * DEG)
    const fitW = 6.1 / 2 / Math.tan((camera.fov / 2) * DEG) / camera.aspect
    const dist = Math.max(fitH, fitW) + 0.4
    camera.position.set(0, dist * 0.22, dist)
    camera.lookAt(0, 0, -0.6)
    camera.updateProjectionMatrix()
  }
  resize()

  const frameMs: number[] = []
  let watchdog = Boolean(onTooSlow)
  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (watchdog) {
      frameMs.push(now - last)
      if (framesTooSlow(frameMs)) { watchdog = false; cancelAnimationFrame(raf); onTooSlow?.(); return }
      if (frameMs.length >= 90) watchdog = false
    }
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const t = now / 1000
    sway += dt * 0.3
    const k = Math.min(1, dt * 4)
    for (const [i, w] of watches.entries()) {
      w.rotation.y += (Math.sin(sway + i * 0.6) * 0.12 + target.ry * DEG - w.rotation.y) * k
      w.rotation.x += (target.rx * DEG * 0.6 - w.rotation.x) * k
      w.position.y = Math.sin(t * 0.9 + i * 1.3) * 0.035
    }
    ringA.rotation.z = t * 0.12
    ringB.rotation.z = -t * 0.09
    points.rotation.y = t * 0.03
    renderer.render(scene, camera)
  }

  function setActive(on: boolean) {
    if (on === active) return
    active = on
    if (on) { last = performance.now(); raf = requestAnimationFrame(frame) }
    else cancelAnimationFrame(raf)
  }

  raf = requestAnimationFrame(frame)

  return {
    setTilt: (rx, ry) => { target.rx = rx; target.ry = ry },
    setTheme,
    setActive,
    resize,
    dispose: () => {
      cancelAnimationFrame(raf)
      for (const d of disposables) d.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
