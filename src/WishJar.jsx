import { useEffect, useRef } from 'react'

const W = 320
const H = 336
const CX = W / 2
const CY = 176
const FOV = 680
const PITCH = 0.27 // Gently tilted so you look into the open flared mouth

// Smooth profile matching the original jar proportions: [y, radius, dr/dy slope]
const WALL_NODES = [
  [-74, 94,  1.09],  // lower curve meeting the rounded base seamlessly
  [-38, 116, 0.0],   // widest belly
  [6,   112, -0.24], // upper belly
  [48,  94,  -0.51], // tapered shoulder
  [78,  76,  0.0],   // smooth pinched neck
  [104, 86,  0.42],  // flared open rim
]

// Smooth rounded bottom curve from center (0, -95) to lower belly (94, -74)
// P2 matches WALL_NODES[0]'s exact slope (dr/dy = 1.09) for a kink-free join
const BASE_BEZIER = [
  { r: 0,     y: -95 },
  { r: 54,    y: -95 },
  { r: 78.74, y: -88 },
  { r: 94,    y: -74 },
]

const RIM_Y = WALL_NODES[WALL_NODES.length - 1][0]
const RIM_R = WALL_NODES[WALL_NODES.length - 1][1]
const CAM_Y = FOV * Math.sin(PITCH)
const CAM_Z = FOV * Math.cos(PITCH)

// Build dense smooth samples from bottom center (y=-95) up to flared rim (y=104)
function buildProfileSamples() {
  const pts = []
  const baseSteps = 56
  const [p0, p1, p2, p3] = BASE_BEZIER

  for (let i = 0; i < baseSteps; i++) {
    const u = i / baseSteps
    const v = 1 - u
    const r =
      v * v * v * p0.r +
      3 * v * v * u * p1.r +
      3 * v * u * u * p2.r +
      u * u * u * p3.r
    const y =
      v * v * v * p0.y +
      3 * v * v * u * p1.y +
      3 * v * u * u * p2.y +
      u * u * u * p3.y
    const dr =
      3 * v * v * (p1.r - p0.r) +
      6 * v * u * (p2.r - p1.r) +
      3 * u * u * (p3.r - p2.r)
    const dy =
      3 * v * v * (p1.y - p0.y) +
      6 * v * u * (p2.y - p1.y) +
      3 * u * u * (p3.y - p2.y)
    // Outward normal components in (r, y) plane
    pts.push({ r, y, nr: dy, ny: -dr })
  }

  // Smooth monotone cubic Hermite wall segments up to the flared rim
  const segSteps = 26
  for (let s = 0; s < WALL_NODES.length - 1; s++) {
    const [y0, r0, m0] = WALL_NODES[s]
    const [y1, r1, m1] = WALL_NODES[s + 1]
    const h = y1 - y0
    const count = s === WALL_NODES.length - 2 ? segSteps + 1 : segSteps
    for (let i = 0; i < count; i++) {
      const u = i / segSteps
      const u2 = u * u
      const u3 = u2 * u
      const h00 = 2 * u3 - 3 * u2 + 1
      const h10 = u3 - 2 * u2 + u
      const h01 = -2 * u3 + 3 * u2
      const h11 = u3 - u2
      const r = h00 * r0 + h10 * h * m0 + h01 * r1 + h11 * h * m1
      const y = y0 + h * u
      const drdy =
        ((6 * u2 - 6 * u) * r0) / h +
        (3 * u2 - 4 * u + 1) * m0 +
        ((-6 * u2 + 6 * u) * r1) / h +
        (3 * u2 - 2 * u) * m1
      pts.push({ r, y, nr: 1, ny: -drdy })
    }
  }

  return pts
}

const PROFILE_SAMPLES = buildProfileSamples()

function sampleRadiusAtY(yTarget) {
  for (let i = 0; i < PROFILE_SAMPLES.length - 1; i++) {
    const a = PROFILE_SAMPLES[i]
    const b = PROFILE_SAMPLES[i + 1]
    if (yTarget >= a.y && yTarget <= b.y) {
      const u = b.y > a.y ? (yTarget - a.y) / (b.y - a.y) : 0
      return a.r + (b.r - a.r) * u
    }
  }
  return yTarget < PROFILE_SAMPLES[0].y
    ? PROFILE_SAMPLES[0].r
    : PROFILE_SAMPLES[PROFILE_SAMPLES.length - 1].r
}

// 13 deterministic resting slots tucked comfortably inside the smooth jar belly
const SLIP_SLOTS = [
  { y: -74, r: 12, theta: 0.3, tiltX: 0.44,  tiltZ: 0.18,  yaw: 0.4, shade: 0 },
  { y: -70, r: 42, theta: 2.5, tiltX: -0.35, tiltZ: 0.26,  yaw: 1.7, shade: 1 },
  { y: -66, r: 48, theta: 4.8, tiltX: 0.28,  tiltZ: -0.32, yaw: 2.9, shade: 2 },
  { y: -58, r: 58, theta: 1.2, tiltX: -0.42, tiltZ: -0.18, yaw: 0.9, shade: 0 },
  { y: -52, r: 30, theta: 3.7, tiltX: 0.52,  tiltZ: 0.22,  yaw: 2.2, shade: 1 },
  { y: -44, r: 64, theta: 5.9, tiltX: -0.25, tiltZ: 0.38,  yaw: 3.4, shade: 2 },
  { y: -36, r: 50, theta: 2.0, tiltX: 0.36,  tiltZ: -0.28, yaw: 1.1, shade: 0 },
  { y: -28, r: 66, theta: 4.3, tiltX: -0.38, tiltZ: 0.16,  yaw: 2.6, shade: 1 },
  { y: -20, r: 34, theta: 0.6, tiltX: 0.44,  tiltZ: 0.34,  yaw: 0.2, shade: 2 },
  { y: -12, r: 62, theta: 3.1, tiltX: -0.30, tiltZ: -0.34, yaw: 1.9, shade: 0 },
  { y: -2,  r: 50, theta: 5.4, tiltX: 0.32,  tiltZ: 0.20,  yaw: 3.1, shade: 1 },
  { y: 8,   r: 28, theta: 1.5, tiltX: -0.48, tiltZ: 0.24,  yaw: 0.7, shade: 2 },
  { y: 18,  r: 52, theta: 3.9, tiltX: 0.26,  tiltZ: -0.22, yaw: 2.4, shade: 0 },
]

// 3D origami folded paper slip geometry
const SLIP_W = 21
const SLIP_H = 11.5
const FOLD_Z = 5.4

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

const LIGHT_MAIN = norm3(-0.46, 0.58, 0.67)

function worldToCam(x, y, z) {
  const cosP = Math.cos(PITCH)
  const sinP = Math.sin(PITCH)
  const cy = y * cosP - z * sinP
  const cz = y * sinP + z * cosP
  const scale = FOV / (FOV - cz)
  return {
    x,
    y: cy,
    z: cz,
    sx: CX + x * scale,
    sy: CY - cy * scale,
    scale,
  }
}

function rotateLocal3D(vx, vy, vz, ax, ay, az) {
  let y1 = vy * Math.cos(ax) - vz * Math.sin(ax)
  let z1 = vy * Math.sin(ax) + vz * Math.cos(ax)
  let x1 = vx
  let x2 = x1 * Math.cos(az) - y1 * Math.sin(az)
  let y2 = x1 * Math.sin(az) + y1 * Math.cos(az)
  let z2 = z1
  let x3 = x2 * Math.cos(ay) + z2 * Math.sin(ay)
  let z3 = -x2 * Math.sin(ay) + z2 * Math.cos(ay)
  return [x3, y2, z3]
}

// Compute exact smooth horizon silhouette curve + back/front open rim arcs
function buildSmoothJarGeometry() {
  const rightPts = []
  const leftPts = []
  let bottomPt = null
  let prev = null

  for (let i = PROFILE_SAMPLES.length - 1; i >= 0; i--) {
    const p = PROFILE_SAMPLES[i]
    const cosT = p.nr > 1e-4 ? (p.r - (p.ny / p.nr) * (CAM_Y - p.y)) / CAM_Z : 99

    if (cosT > 1) {
      if (prev && prev.cosT <= 1) {
        const u = (1 - prev.cosT) / (cosT - prev.cosT)
        const rm = prev.p.r + u * (p.r - prev.p.r)
        const ym = prev.p.y + u * (p.y - prev.p.y)
        bottomPt = worldToCam(0, ym, rm)
      }
      break
    }

    if (cosT >= -1) {
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT))
      rightPts.push(worldToCam(p.r * sinT, p.y, p.r * cosT))
      leftPts.push(worldToCam(-p.r * sinT, p.y, p.r * cosT))
    }
    prev = { p, cosT }
  }

  const rim = PROFILE_SAMPLES[PROFILE_SAMPLES.length - 1]
  const rimCos = (rim.r - (rim.ny / rim.nr) * (CAM_Y - rim.y)) / CAM_Z
  const rimTheta = Math.acos(Math.max(-1, Math.min(1, rimCos)))

  const rimSegs = 68
  const backRimPts = []
  for (let i = 0; i <= rimSegs; i++) {
    const theta = (Math.PI * 2 - rimTheta) - (i / rimSegs) * (Math.PI * 2 - 2 * rimTheta)
    backRimPts.push(worldToCam(rim.r * Math.sin(theta), rim.y, rim.r * Math.cos(theta)))
  }

  const frontRimPts = []
  for (let i = 0; i <= rimSegs; i++) {
    const theta = -rimTheta + (i / rimSegs) * (2 * rimTheta)
    frontRimPts.push(worldToCam(rim.r * Math.sin(theta), rim.y, rim.r * Math.cos(theta)))
  }

  // Soft concave neck reflection arc at y = 78
  const neckY = 78
  const neckR = sampleRadiusAtY(neckY)
  const neckArcPts = []
  for (let i = 0; i <= 36; i++) {
    const theta = -1.1 + (i / 36) * 2.2
    neckArcPts.push(worldToCam(neckR * Math.sin(theta), neckY, neckR * Math.cos(theta)))
  }

  // Heavy rounded glass floor disc visible inside the base
  const floorY = -88
  const floorR = sampleRadiusAtY(floorY)
  const floorPts = []
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * Math.PI * 2
    floorPts.push(worldToCam(floorR * Math.sin(a), floorY, floorR * Math.cos(a)))
  }

  // Contour-hugging left & right curved window highlight shapes
  const buildHighlightBand = (tOuter, tInner, yStart, yEnd) => {
    const outer = []
    const inner = []
    const steps = 28
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const y = yStart + u * (yEnd - yStart)
      const r = sampleRadiusAtY(y)
      // Taper band width smoothly at top and bottom tips
      const taper = Math.sin(u * Math.PI)
      const mid = (tOuter + tInner) * 0.5
      const half = (tInner - tOuter) * 0.5 * (0.28 + 0.72 * taper)
      const a0 = mid - half
      const a1 = mid + half
      outer.push(worldToCam(r * Math.sin(a0), y, r * Math.cos(a0)))
      inner.push(worldToCam(r * Math.sin(a1), y, r * Math.cos(a1)))
    }
    return [...outer, ...inner.reverse()]
  }

  const leftHighlight = buildHighlightBand(-1.08, -0.78, -68, 72)
  const rightHighlight = buildHighlightBand(0.84, 1.04, -64, 58)

  return {
    rightPts,
    leftPts,
    bottomPt,
    backRimPts,
    frontRimPts,
    neckArcPts,
    floorPts,
    floorCenter: worldToCam(0, floorY, 0),
    leftHighlight,
    rightHighlight,
    bellyCenter: worldToCam(0, -18, 0),
    bottomEdge: bottomPt || worldToCam(0, -84, 78),
  }
}

const SMOOTH_JAR = buildSmoothJarGeometry()

function traceJarOutline(ctx) {
  const { rightPts, leftPts, bottomPt, backRimPts } = SMOOTH_JAR
  ctx.beginPath()
  ctx.moveTo(rightPts[0].sx, rightPts[0].sy)
  for (let i = 1; i < rightPts.length; i++) {
    ctx.lineTo(rightPts[i].sx, rightPts[i].sy)
  }
  if (bottomPt) {
    ctx.lineTo(bottomPt.sx, bottomPt.sy)
  }
  for (let i = leftPts.length - 1; i >= 0; i--) {
    ctx.lineTo(leftPts[i].sx, leftPts[i].sy)
  }
  for (let i = 1; i < backRimPts.length; i++) {
    ctx.lineTo(backRimPts[i].sx, backRimPts[i].sy)
  }
  ctx.closePath()
}

function tracePolyline(ctx, pts) {
  ctx.beginPath()
  ctx.moveTo(pts[0].sx, pts[0].sy)
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].sx, pts[i].sy)
  }
}

function traceClosedPolygon(ctx, pts) {
  ctx.beginPath()
  ctx.moveTo(pts[0].sx, pts[0].sy)
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].sx, pts[i].sy)
  }
  ctx.closePath()
}

// Soft curved reflections sweeping around the jar body as it turns on the Y-axis
function drawOrbitingSheen(ctx, spin, side) {
  const bands = [
    { offset: 0.0, width: 22, alpha: 0.21, tint: false },
    { offset: 1.8, width: 13, alpha: 0.14, tint: true },
    { offset: 3.3, width: 19, alpha: 0.17, tint: false },
    { offset: 4.9, width: 10, alpha: 0.12, tint: false },
  ]

  for (const band of bands) {
    const theta = spin + band.offset
    const cosT = Math.cos(theta)
    if (side === 'front' && cosT <= 0.05) continue
    if (side === 'back' && cosT >= -0.05) continue

    const pts = []
    const segs = 26
    for (let i = 0; i <= segs; i++) {
      const y = -74 + (i / segs) * 168
      const r = sampleRadiusAtY(y)
      pts.push(worldToCam(r * Math.sin(theta), y, r * Math.cos(theta)))
    }

    const vis = Math.pow(Math.abs(cosT), 0.9)
    const fade = side === 'front' ? vis * band.alpha : vis * band.alpha * 0.42

    ctx.save()
    tracePolyline(ctx, pts)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = band.width * (0.45 + 0.55 * vis)
    ctx.strokeStyle = band.tint
      ? `rgba(218, 240, 255, ${fade.toFixed(3)})`
      : `rgba(255, 255, 255, ${fade.toFixed(3)})`
    ctx.stroke()
    ctx.restore()
  }
}

// Smooth frosted-etched "13" oval crest & opposite 4-point star wrapping around the belly
function drawEtchedCrest(ctx, angle, side, type) {
  const cosA = Math.cos(angle)
  const sinA = Math.sin(angle)
  if (side === 'front' && cosA <= 0.14) return
  if (side === 'back' && cosA >= -0.14) return

  const y = -18
  const r = sampleRadiusAtY(y)
  const pt = worldToCam(r * sinA, y, r * cosA)
  const edgeFade = Math.min(1, (Math.abs(cosA) - 0.14) / 0.62)

  ctx.save()
  ctx.translate(pt.sx, pt.sy)
  ctx.rotate(-sinA * 0.05)
  ctx.scale(cosA * pt.scale * 0.96, pt.scale * 0.96)
  ctx.globalAlpha = side === 'front' ? 0.22 + edgeFade * 0.48 : 0.06 + edgeFade * 0.14

  if (type === 'seal') {
    ctx.beginPath()
    ctx.ellipse(0, 0, 24, 28, 0, 0, Math.PI * 2)
    ctx.lineWidth = 1.4
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.stroke()

    ctx.beginPath()
    ctx.ellipse(0, 0, 20.5, 24.5, 0, 0, Math.PI * 2)
    ctx.lineWidth = 0.75
    ctx.strokeStyle = 'rgba(42, 82, 124, 0.36)'
    ctx.stroke()

    ctx.font = 'italic 900 19px Verdana, Tahoma, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(24, 58, 98, 0.28)'
    ctx.fillText('13', 0.9, 1.6)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
    ctx.fillText('13', 0, 0.5)
  } else {
    ctx.beginPath()
    ctx.moveTo(0, -16)
    ctx.quadraticCurveTo(3, -3, 15, 0)
    ctx.quadraticCurveTo(3, 3, 0, 16)
    ctx.quadraticCurveTo(-3, 3, -15, 0)
    ctx.quadraticCurveTo(-3, -3, 0, -16)
    ctx.closePath()
    ctx.fillStyle = 'rgba(255, 255, 255, 0.74)'
    ctx.fill()
    ctx.lineWidth = 0.85
    ctx.strokeStyle = 'rgba(42, 82, 124, 0.34)'
    ctx.stroke()
  }

  ctx.restore()
}

function drawFoldedSlip(ctx, slip, spinAngle, glowLast) {
  const worldAngle = slip.theta + spinAngle
  const cx = slip.r * Math.sin(worldAngle)
  const cz = slip.r * Math.cos(worldAngle)
  const cy = slip.y

  const leftLocal = [
    [-SLIP_W, SLIP_H, FOLD_Z],
    [0, SLIP_H, 0],
    [0, -SLIP_H, 0],
    [-SLIP_W, -SLIP_H, FOLD_Z],
  ]
  const rightLocal = [
    [0, SLIP_H, 0],
    [SLIP_W, SLIP_H, FOLD_Z],
    [SLIP_W, -SLIP_H, FOLD_Z],
    [0, -SLIP_H, 0],
  ]

  const totalYaw = slip.yaw + spinAngle + slip.extraSpin
  const transformVerts = (verts) =>
    verts.map(([vx, vy, vz]) => {
      const [rx, ry, rz] = rotateLocal3D(vx, vy, vz, slip.tiltX + slip.extraTilt, totalYaw, slip.tiltZ)
      return worldToCam(cx + rx, cy + ry, cz + rz)
    })

  const halfA = transformVerts(leftLocal)
  const halfB = transformVerts(rightLocal)

  const avgZ = (pts) => (pts[0].z + pts[1].z + pts[2].z + pts[3].z) * 0.25
  const halves = [
    { pts: halfA, z: avgZ(halfA) },
    { pts: halfB, z: avgZ(halfB) },
  ].sort((a, b) => a.z - b.z)

  const depthFactor = 0.84 + 0.16 * ((cz + 116) / 232)
  const baseTones = [
    [250, 247, 238],
    [241, 245, 250],
    [252, 244, 230],
  ]
  const tone = glowLast ? [255, 250, 222] : baseTones[slip.shade % baseTones.length]

  ctx.save()
  ctx.globalAlpha = slip.alpha

  if (glowLast) {
    ctx.shadowColor = 'rgba(255, 226, 148, 0.85)'
    ctx.shadowBlur = 18
  }

  for (const half of halves) {
    const [p0, p1, p2, p3] = half.pts
    const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z
    const vx = p3.x - p0.x, vy = p3.y - p0.y, vz = p3.z - p0.z
    const [nx, ny, nz] = norm3(
      uy * vz - uz * vy,
      uz * vx - ux * vz,
      ux * vy - uy * vx
    )
    const dot = Math.abs(nx * LIGHT_MAIN[0] + ny * LIGHT_MAIN[1] + nz * LIGHT_MAIN[2])
    const shade = (0.74 + 0.26 * dot) * depthFactor

    const r = Math.min(255, Math.round(tone[0] * shade))
    const g = Math.min(255, Math.round(tone[1] * shade))
    const b = Math.min(255, Math.round(tone[2] * shade))

    ctx.beginPath()
    ctx.moveTo(p0.sx, p0.sy)
    ctx.lineTo(p1.sx, p1.sy)
    ctx.lineTo(p2.sx, p2.sy)
    ctx.lineTo(p3.sx, p3.sy)
    ctx.closePath()
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
    ctx.fill()

    ctx.lineWidth = 0.9
    ctx.strokeStyle = glowLast
      ? 'rgba(176, 138, 64, 0.78)'
      : 'rgba(84, 108, 138, 0.54)'
    ctx.stroke()
  }

  const creaseTop = halfA[1]
  const creaseBot = halfA[2]
  ctx.beginPath()
  ctx.moveTo(creaseTop.sx, creaseTop.sy)
  ctx.lineTo(creaseBot.sx, creaseBot.sy)
  ctx.lineWidth = 1.15
  ctx.strokeStyle = 'rgba(46, 70, 100, 0.44)'
  ctx.stroke()

  ctx.restore()
}

export default function WishJar({
  count = 0,
  maxCount = 13,
  caption = '',
  glowLast = false,
  children,
}) {
  const canvasRef = useRef(null)
  const slipsRef = useRef([])
  const exitingRef = useRef([])
  const initializedRef = useRef(false)
  const spinRef = useRef(0.25)
  const spinVelRef = useRef(0)
  const dragRef = useRef({ active: false, lastX: 0 })
  const glowLastRef = useRef(glowLast)

  useEffect(() => {
    glowLastRef.current = glowLast
  }, [glowLast])

  useEffect(() => {
    const target = Math.max(0, Math.min(maxCount, count))
    const current = slipsRef.current

    if (!initializedRef.current) {
      initializedRef.current = true
      slipsRef.current = Array.from({ length: target }, (_, idx) => {
        const slot = SLIP_SLOTS[idx % SLIP_SLOTS.length]
        return {
          id: idx,
          ...slot,
          restY: slot.y,
          alpha: 1,
          dropProgress: 1,
          extraSpin: 0,
          extraTilt: 0,
        }
      })
      return
    }

    if (target > current.length) {
      for (let idx = current.length; idx < target; idx++) {
        const slot = SLIP_SLOTS[idx % SLIP_SLOTS.length]
        current.push({
          id: idx,
          ...slot,
          restY: slot.y,
          y: RIM_Y + 58,
          alpha: 0,
          dropProgress: 0,
          extraSpin: 2.6,
          extraTilt: 0.9,
        })
      }
      spinVelRef.current = Math.min(2.4, spinVelRef.current + 1.35)
    } else if (target < current.length) {
      while (current.length > target) {
        const removed = current.pop()
        if (removed) {
          exitingRef.current.push({
            ...removed,
            startY: removed.y,
            exitProgress: 0,
          })
        }
      }
      spinVelRef.current = Math.min(2.6, spinVelRef.current + 1.55)
    }
  }, [count, maxCount])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let rafId = 0
    let lastTime = performance.now()

    const render = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr
        canvas.height = H * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)

      if (!reducedMotion && !dragRef.current.active) {
        spinRef.current += (0.76 + spinVelRef.current) * dt
        spinVelRef.current *= Math.pow(0.14, dt)
      }
      const spin = spinRef.current
      const floatY = reducedMotion ? 0 : Math.sin(now * 0.002) * 5

      // Dropping-in animation
      for (const s of slipsRef.current) {
        if (s.dropProgress < 1) {
          s.dropProgress = Math.min(1, s.dropProgress + dt * 1.85)
          const p = s.dropProgress
          let ease
          if (p < 0.82) {
            const u = p / 0.82
            ease = u * u * (2.2 - 1.2 * u)
          } else {
            const u = (p - 0.82) / 0.18
            ease = 1 - Math.sin(u * Math.PI) * 0.045
          }
          s.y = RIM_Y + 58 + (s.restY - (RIM_Y + 58)) * ease
          s.alpha = Math.min(1, p * 4.5)
          s.extraSpin = (1 - p) * 2.6
          s.extraTilt = (1 - p) * 0.9
        }
      }

      // Lifting-out / eliminated animation
      exitingRef.current = exitingRef.current.filter((s) => {
        s.exitProgress += dt * 1.45
        const p = Math.min(1, s.exitProgress)
        const ease = 1 - Math.pow(1 - p, 2.2)
        s.y = s.startY + (RIM_Y + 62 - s.startY) * ease
        s.r = s.r * (1 - p * 0.45)
        s.extraSpin = p * 3.6
        s.extraTilt = p * 0.7
        s.alpha = p < 0.55 ? 1 : Math.max(0, 1 - (p - 0.55) / 0.45)
        return p < 1
      })

      // 1. Floating shadow + bright glass caustic beneath the hovering jar
      const shadowScale = 1 - floatY * 0.018
      const shadowY = 304
      const shadowGrad = ctx.createRadialGradient(CX, shadowY, 10, CX, shadowY, 108 * shadowScale)
      shadowGrad.addColorStop(0, 'rgba(10, 26, 48, 0.46)')
      shadowGrad.addColorStop(0.55, 'rgba(18, 44, 76, 0.21)')
      shadowGrad.addColorStop(1, 'rgba(18, 44, 76, 0)')
      ctx.fillStyle = shadowGrad
      ctx.beginPath()
      ctx.ellipse(CX, shadowY, 108 * shadowScale, 19 * shadowScale, 0, 0, Math.PI * 2)
      ctx.fill()

      const causticGrad = ctx.createRadialGradient(CX - 14, shadowY - 2, 4, CX - 14, shadowY - 2, 52)
      causticGrad.addColorStop(0, 'rgba(244, 251, 255, 0.64)')
      causticGrad.addColorStop(1, 'rgba(244, 251, 255, 0)')
      ctx.fillStyle = causticGrad
      ctx.beginPath()
      ctx.ellipse(CX - 14, shadowY - 2, 52, 10, 0, 0, Math.PI * 2)
      ctx.fill()

      ctx.save()
      ctx.translate(0, floatY)

      // 2. Smooth translucent back glass wall
      ctx.save()
      traceJarOutline(ctx)
      const backGrad = ctx.createRadialGradient(CX - 30, 148, 22, CX, 192, 152)
      backGrad.addColorStop(0, 'rgba(242, 249, 255, 0.26)')
      backGrad.addColorStop(0.54, 'rgba(184, 214, 240, 0.20)')
      backGrad.addColorStop(0.86, 'rgba(116, 158, 198, 0.26)')
      backGrad.addColorStop(1, 'rgba(54, 92, 136, 0.34)')
      ctx.fillStyle = backGrad
      ctx.fill()

      ctx.clip()

      // Soft orbiting sheen inside the back wall
      drawOrbitingSheen(ctx, spin, 'back')

      // Rounded thick glass floor disc inside the bottom
      traceClosedPolygon(ctx, SMOOTH_JAR.floorPts)
      const fc = SMOOTH_JAR.floorCenter
      const floorGrad = ctx.createRadialGradient(fc.sx, fc.sy, 6, fc.sx, fc.sy, 72)
      floorGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)')
      floorGrad.addColorStop(0.65, 'rgba(148, 186, 222, 0.25)')
      floorGrad.addColorStop(1, 'rgba(38, 76, 120, 0.32)')
      ctx.fillStyle = floorGrad
      ctx.fill()

      ctx.restore()

      
      // Smooth rounded back lip of the open flared rim
      ctx.save()
      tracePolyline(ctx, SMOOTH_JAR.backRimPts)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.lineWidth = 4.6
      ctx.strokeStyle = 'rgba(232, 245, 255, 0.72)'
      ctx.stroke()
      ctx.lineWidth = 1.4
      ctx.strokeStyle = 'rgba(54, 94, 138, 0.34)'
      ctx.stroke()
      ctx.restore()

      // 3. Z-sorted 3D folded paper slips inside the smooth jar
      const allSlips = [...slipsRef.current, ...exitingRef.current]
      const insideSlips = []
      const aboveRimSlips = []

      for (const s of allSlips) {
        if (s.y > RIM_Y - 4) aboveRimSlips.push(s)
        else insideSlips.push(s)
      }

      insideSlips.sort((a, b) => {
        const za = a.r * Math.cos(a.theta + spin)
        const zb = b.r * Math.cos(b.theta + spin)
        return za - zb
      })

      const isSingleGlow = glowLastRef.current && slipsRef.current.length === 1
      for (const s of insideSlips) {
        drawFoldedSlip(ctx, s, spin, isSingleGlow)
      }

      // 4. Smooth front glass Fresnel sheen, contour-hugging window reflections & base meniscus
      ctx.save()
      traceJarOutline(ctx)
      ctx.clip()

      // Fresnel side transparency: crystal-clear middle fading to glossy cool glass edges
      const fresnel = ctx.createLinearGradient(CX - 118, 0, CX + 118, 0)
      fresnel.addColorStop(0.0, 'rgba(32, 66, 108, 0.44)')
      fresnel.addColorStop(0.10, 'rgba(240, 249, 255, 0.42)')
      fresnel.addColorStop(0.24, 'rgba(255, 255, 255, 0.12)')
      fresnel.addColorStop(0.50, 'rgba(220, 238, 255, 0.02)')
      fresnel.addColorStop(0.77, 'rgba(214, 234, 252, 0.12)')
      fresnel.addColorStop(0.90, 'rgba(244, 251, 255, 0.40)')
      fresnel.addColorStop(1.0, 'rgba(30, 64, 106, 0.42)')
      ctx.fillStyle = fresnel
      ctx.fillRect(0, 0, W, H)

      // Smooth orbiting light bands wrapping across the neck and belly
      drawOrbitingSheen(ctx, spin, 'front')

      // Primary contour-hugging curved left window highlight
      traceClosedPolygon(ctx, SMOOTH_JAR.leftHighlight)
      const specLeft = ctx.createLinearGradient(CX - 110, 100, CX - 60, 260)
      specLeft.addColorStop(0, 'rgba(255, 255, 255, 0.62)')
      specLeft.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)')
      specLeft.addColorStop(1, 'rgba(255, 255, 255, 0.46)')
      ctx.fillStyle = specLeft
      ctx.fill()

      // Soft contour-hugging right counter reflection
      traceClosedPolygon(ctx, SMOOTH_JAR.rightHighlight)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.27)'
      ctx.fill()

      // Thick glossy bottom glass meniscus curve
      const botY = SMOOTH_JAR.bottomEdge.sy
      const botGrad = ctx.createLinearGradient(0, botY - 46, 0, botY + 8)
      botGrad.addColorStop(0, 'rgba(255, 255, 255, 0)')
      botGrad.addColorStop(0.52, 'rgba(220, 238, 252, 0.26)')
      botGrad.addColorStop(0.84, 'rgba(246, 252, 255, 0.36)')
      botGrad.addColorStop(1, 'rgba(38, 74, 118, 0.42)')
      ctx.fillStyle = botGrad
      ctx.fillRect(0, botY - 48, W, 60)

      ctx.restore()

      

      // Soft curved light pool along the smooth concave neck (no hard line)
      ctx.save()
      tracePolyline(ctx, SMOOTH_JAR.neckArcPts)
      ctx.lineCap = 'round'
      ctx.lineWidth = 3.2
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)'
      ctx.stroke()
      ctx.restore()

      // Delicate continuous outer glass contour stroke
      traceJarOutline(ctx)
      ctx.lineJoin = 'round'
      ctx.lineWidth = 1.25
      ctx.strokeStyle = 'rgba(54, 92, 134, 0.42)'
      ctx.stroke()

      // Thick smooth rounded front lip of the flared open mouth
      ctx.save()
      tracePolyline(ctx, SMOOTH_JAR.frontRimPts)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.lineWidth = 6.2
      ctx.strokeStyle = 'rgba(66, 108, 152, 0.24)'
      ctx.stroke()
      ctx.lineWidth = 4.2
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)'
      ctx.stroke()
      ctx.translate(0, 1.8)
      ctx.lineWidth = 1.2
      ctx.strokeStyle = 'rgba(46, 86, 130, 0.42)'
      ctx.stroke()
      ctx.restore()

      // 5. Slips dropping in above the rim or lifting out
      for (const s of aboveRimSlips) {
        drawFoldedSlip(ctx, s, spin, isSingleGlow)
      }

      ctx.restore()

      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)
    return () => cancelAnimationFrame(rafId)
  }, [])

  const onPointerDown = (e) => {
    dragRef.current = { active: true, lastX: e.clientX }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e) => {
    if (!dragRef.current.active) return
    const dx = e.clientX - dragRef.current.lastX
    dragRef.current.lastX = e.clientX
    spinRef.current += dx * 0.014
    spinVelRef.current = Math.max(-3.5, Math.min(3.5, dx * 0.14))
  }

  const onPointerUp = () => {
    if (dragRef.current.active && Math.abs(spinVelRef.current) < 0.25) {
      spinVelRef.current = 1.4
    }
    dragRef.current.active = false
  }

  return (
    <div className="jar-column">
      <div
        className="jar-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        title="Click or drag to spin the glass jar"
        aria-label={`Spinning smooth 3D glass wishing jar holding ${count} of ${maxCount} folded wishes`}
      >
        <canvas ref={canvasRef} className="jar-canvas" width={W} height={H} />
      </div>
      {caption && <div className="jar-meta">{caption}</div>}
      {children}
    </div>
  )
}