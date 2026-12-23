import { useEffect, useRef, useState } from 'react'

const W = 200
const H = 136

export default function WishBurner({ burnTrigger = 0 }) {
  const canvasRef = useRef(null)
  const [phase, setPhase] = useState('idle') // 'idle' | 'burning' | 'done'

  useEffect(() => {
    if (!burnTrigger) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    setPhase('burning')

    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0
    const DURATION = reducedMotion ? 1.4 : 4.8

    const flames = []
    const sparks = []
    const smoke = []

    const spawnFlame = (x, y, intensity) => {
      flames.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 18,
        vy: -(38 + Math.random() * 54) * (0.65 + 0.35 * intensity),
        size: (5 + Math.random() * 10) * (0.6 + 0.4 * intensity),
        life: 0,
        maxLife: 0.32 + Math.random() * 0.38,
        wobble: Math.random() * Math.PI * 2,
      })
    }

    const spawnSpark = (x, y) => {
      sparks.push({
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: (Math.random() - 0.5) * 34,
        vy: -(32 + Math.random() * 64),
        life: 0,
        maxLife: 0.7 + Math.random() * 0.9,
        size: 1 + Math.random() * 1.8,
      })
    }

    const spawnSmoke = (x, y) => {
      smoke.push({
        x: x + (Math.random() - 0.5) * 20,
        y,
        vx: (Math.random() - 0.5) * 12,
        vy: -(16 + Math.random() * 20),
        size: 6 + Math.random() * 10,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.9,
      })
    }

    // Organic jagged burn edge along paper width
    const burnLineY = (xNorm, baseY, time) =>
      baseY +
      Math.sin(xNorm * 8.5 + time * 5.2) * 4.2 +
      Math.cos(xNorm * 17.0 - time * 3.1) * 2.1

    const render = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now
      elapsed += dt

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr
        canvas.height = H * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)

      // Paper geometry (folded slip centered in the chamber)
      const settle = Math.min(1, elapsed / 0.45)
      const settleEase = 1 - Math.pow(1 - settle, 3)
      const burnProgress = Math.max(0, Math.min(1, (elapsed - 0.42) / 3.05))
      const glowIntensity =
        burnProgress <= 0
          ? 0
          : burnProgress < 0.85
            ? Math.sin((burnProgress / 0.85) * Math.PI * 0.5)
            : Math.max(0, 1 - (burnProgress - 0.85) / 0.35)

      const paperW = 74
      const paperH = 44
      const px = W / 2
      const py = 26 + settleEase * 52 + (burnProgress > 0 ? Math.sin(elapsed * 9) * 0.9 : 0)
      const topY = py - paperH / 2
      const botY = py + paperH / 2
      const leftX = px - paperW / 2
      const rightX = px + paperW / 2
      const currentBurnY = botY + 6 - burnProgress * (paperH + 14)

      // 1. Ambient firelight inside the dark frosted chamber
      if (glowIntensity > 0.01) {
        const flicker = 0.88 + Math.sin(elapsed * 29) * 0.12
        const rad = ctx.createRadialGradient(px, Math.min(botY, currentBurnY), 4, px, py + 4, 86)
        rad.addColorStop(0, `rgba(255, 168, 52, ${(0.42 * glowIntensity * flicker).toFixed(3)})`)
        rad.addColorStop(0.5, `rgba(230, 82, 22, ${(0.22 * glowIntensity * flicker).toFixed(3)})`)
        rad.addColorStop(1, 'rgba(20, 32, 48, 0)')
        ctx.fillStyle = rad
        ctx.fillRect(0, 0, W, H)
      }

      // 2. Folded paper slip (clipped above the jagged rising burn edge)
      if (burnProgress < 0.99) {
        ctx.save()
        // Clip region keeping everything above the burn front
        ctx.beginPath()
        ctx.moveTo(leftX - 16, 0)
        ctx.lineTo(rightX + 16, 0)
        for (let i = 24; i >= 0; i--) {
          const u = i / 24
          const x = leftX - 8 + u * (paperW + 16)
          const y = burnLineY(u, currentBurnY, elapsed)
          ctx.lineTo(x, y)
        }
        ctx.closePath()
        ctx.clip()

        // Slight paper rotation
        ctx.translate(px, py)
        ctx.rotate(-0.08 + Math.sin(elapsed * 2.5) * 0.025)

        // Left folded flap
        ctx.beginPath()
        ctx.moveTo(-paperW / 2, -paperH / 2 + 3)
        ctx.lineTo(0, -paperH / 2)
        ctx.lineTo(0, paperH / 2)
        ctx.lineTo(-paperW / 2, paperH / 2 - 3)
        ctx.closePath()
        ctx.fillStyle = '#f5f0e2'
        ctx.fill()
        ctx.strokeStyle = 'rgba(122, 114, 98, 0.55)'
        ctx.lineWidth = 1
        ctx.stroke()

        // Right folded flap (slightly darker to show the 3D fold)
        ctx.beginPath()
        ctx.moveTo(0, -paperH / 2)
        ctx.lineTo(paperW / 2, -paperH / 2 + 4)
        ctx.lineTo(paperW / 2, paperH / 2 - 2)
        ctx.lineTo(0, paperH / 2)
        ctx.closePath()
        ctx.fillStyle = '#e5ddcb'
        ctx.fill()
        ctx.strokeStyle = 'rgba(110, 102, 86, 0.55)'
        ctx.stroke()

        // Center crease line + subtle folded-note lines
        ctx.beginPath()
        ctx.moveTo(0, -paperH / 2)
        ctx.lineTo(0, paperH / 2)
        ctx.strokeStyle = 'rgba(84, 76, 62, 0.45)'
        ctx.lineWidth = 1.2
        ctx.stroke()

        ctx.restore()

        // Glowing charred ember band right along the active burning front
        if (burnProgress > 0.02 && currentBurnY <= botY + 3 && currentBurnY >= topY - 4) {
          ctx.save()
          ctx.beginPath()
          for (let i = 0; i <= 24; i++) {
            const u = i / 24
            const x = leftX + u * paperW
            const y = burnLineY(u, currentBurnY, elapsed)
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          // Dark charred soot strip
          ctx.lineWidth = 5.5
          ctx.lineCap = 'round'
          ctx.strokeStyle = 'rgba(38, 20, 14, 0.88)'
          ctx.stroke()

          // Glowing orange-white ember line
          ctx.lineWidth = 2.4
          ctx.strokeStyle = '#ff9d2e'
          ctx.shadowColor = '#ff5100'
          ctx.shadowBlur = 10
          ctx.stroke()
          ctx.restore()
        }
      }

      // 3. Emit flame, spark, and smoke particles along the burn front
      if (burnProgress > 0.01 && burnProgress < 0.96) {
        const edgeY = Math.max(topY, Math.min(botY, currentBurnY))
        const count = reducedMotion ? 1 : 4
        for (let k = 0; k < count; k++) {
          const u = Math.random()
          const fx = leftX + 4 + u * (paperW - 8)
          const fy = burnLineY(u, edgeY, elapsed)
          spawnFlame(fx, fy, glowIntensity)
        }
        if (Math.random() < 0.48) {
          const u = Math.random()
          spawnSpark(leftX + u * paperW, edgeY)
        }
        if (Math.random() < 0.34) {
          spawnSmoke(px, edgeY - 6)
        }
      }

      // 4. Render rising smoke wisps
      for (let i = smoke.length - 1; i >= 0; i--) {
        const s = smoke[i]
        s.life += dt
        if (s.life >= s.maxLife) {
          smoke.splice(i, 1)
          continue
        }
        const p = s.life / s.maxLife
        s.x += (s.vx + Math.sin(elapsed * 3 + i) * 6) * dt
        s.y += s.vy * dt
        const rad = s.size * (0.7 + p * 1.4)
        const alpha = (1 - p) * 0.22
        const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, rad)
        g.addColorStop(0, `rgba(180, 192, 208, ${alpha.toFixed(3)})`)
        g.addColorStop(1, 'rgba(180, 192, 208, 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(s.x, s.y, rad, 0, Math.PI * 2)
        ctx.fill()
      }

      // 5. Render luminous flames with additive blending
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = flames.length - 1; i >= 0; i--) {
        const f = flames[i]
        f.life += dt
        if (f.life >= f.maxLife) {
          flames.splice(i, 1)
          continue
        }
        const p = f.life / f.maxLife
        f.x += (f.vx + Math.sin(elapsed * 14 + f.wobble) * 14) * dt
        f.y += f.vy * dt
        const r = Math.max(1, f.size * (1 - p * 0.72))
        const alpha = Math.pow(1 - p, 1.35) * 0.85

        const grad = ctx.createRadialGradient(f.x, f.y, 0.5, f.x, f.y, r)
        if (p < 0.28) {
          grad.addColorStop(0, `rgba(255, 252, 224, ${alpha.toFixed(3)})`)
          grad.addColorStop(0.55, `rgba(255, 186, 56, ${(alpha * 0.85).toFixed(3)})`)
          grad.addColorStop(1, 'rgba(240, 82, 18, 0)')
        } else {
          grad.addColorStop(0, `rgba(255, 148, 38, ${alpha.toFixed(3)})`)
          grad.addColorStop(0.6, `rgba(224, 62, 16, ${(alpha * 0.75).toFixed(3)})`)
          grad.addColorStop(1, 'rgba(120, 22, 10, 0)')
        }
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.ellipse(f.x, f.y, r * 0.72, r * 1.25, 0, 0, Math.PI * 2)
        ctx.fill()
      }

      // 6. Render drifting bright embers/sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i]
        sp.life += dt
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1)
          continue
        }
        const p = sp.life / sp.maxLife
        sp.x += (sp.vx + Math.sin(elapsed * 8 + i) * 18) * dt
        sp.y += sp.vy * dt
        sp.vy *= 0.985
        ctx.fillStyle = `rgba(255, ${Math.round(220 - p * 120)}, 70, ${(1 - p).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(sp.x, sp.y, sp.size * (1 - p * 0.4), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()

      if (elapsed < DURATION || flames.length > 0 || sparks.length > 0 || smoke.length > 0) {
        rafId = requestAnimationFrame(render)
      } else {
        ctx.clearRect(0, 0, W, H)
        setPhase('done')
      }
    }

    rafId = requestAnimationFrame(render)
    return () => cancelAnimationFrame(rafId)
  }, [burnTrigger])

  return (
    <div className={`panel burner-panel ${phase === 'burning' ? 'is-burning' : ''}`}>
      <div className="ph">WISH FLAME</div>
      <div className="burner-wrap">
        <canvas ref={canvasRef} className="burner-canvas" width={W} height={H} aria-hidden="true" />
        <div className="burner-status" aria-live="polite">
          {phase === 'burning'
            ? 'Releasing one folded wish...'
            : phase === 'done'
              ? 'Gone to ash. One step closer.'
              : 'A wish burns here upon release.'}
        </div>
      </div>
      <div className="panel-lip" />
    </div>
  )
}