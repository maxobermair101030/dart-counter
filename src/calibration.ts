import { type Pos, R } from './geometry'

/** 3x3-Matrix zeilenweise, letzte Zahl ist 1. */
export type Homography = number[]
export type Calibration = { points: Pos[]; w: number; h: number; ref: string; refW: number }

/** Ankerpunkte: äußerer Draht des Double-Rings an vier Sektorgrenzen. */
export const ANCHORS = [
  { deg: 9, name: '20 | 1' }, { deg: 99, name: '6 | 10' }, { deg: 189, name: '3 | 19' }, { deg: 279, name: '11 | 14' },
].map(a => ({ ...a, x: Math.sin((a.deg * Math.PI) / 180) * R.doubleOut, y: -Math.cos((a.deg * Math.PI) / 180) * R.doubleOut }))

/** Projektive Abbildung, die from[i] auf to[i] legt (4 Punktpaare). null = nicht lösbar. */
export function homography(from: Pos[], to: Pos[]): Homography | null {
  const m: number[][] = []
  from.forEach(({ x, y }, i) => {
    const { x: u, y: v } = to[i]
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v])
  })
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    if (Math.abs(m[p][c]) < 1e-12) return null
    ;[m[c], m[p]] = [m[p], m[c]]
    for (let r = 0; r < 8; r++) {
      if (r === c) continue
      const f = m[r][c] / m[c][c]
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k]
    }
  }
  return [...m.map((row, i) => row[8] / row[i]), 1]
}

export function project(h: Homography, { x, y }: Pos): Pos {
  const w = h[6] * x + h[7] * y + h[8]
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w }
}

/** Die vier Punkte müssen im Uhrzeigersinn ein konvexes Viereck bilden. */
export const isValid = (p: Pos[]) => p.every((a, i) => {
  const b = p[(i + 1) % 4], c = p[(i + 2) % 4]
  return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 100
})

/** Ähnlichkeit (-1..1) zweier Graubilder, b um (dx,dy) verschoben. Unabhängig von Helligkeit und Kontrast. */
function similarity(a: Uint8Array, b: Uint8Array, w: number, h: number, dx: number, dy: number, margin: number) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0
  for (let y = margin; y < h - margin; y += 2)
    for (let x = margin; x < w - margin; x += 2) {
      const p = a[y * w + x], q = b[(y + dy) * w + x + dx]
      n++; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q
    }
  const v = (saa - (sa * sa) / n) * (sbb - (sb * sb) / n)
  return v > 0 ? (sab - (sa * sb) / n) / Math.sqrt(v) : 0
}

/** Hat sich die Kamera gegenüber dem Referenzbild bewegt? */
export function hasMoved(ref: Uint8Array, now: Uint8Array, w: number, max = 8): boolean {
  const h = ref.length / w
  if (now.length !== ref.length) return true
  const still = similarity(ref, now, w, h, 0, 0, max)
  let best = still
  for (let dy = -max; dy <= max; dy++)
    for (let dx = -max; dx <= max; dx++) best = Math.max(best, similarity(ref, now, w, h, dx, dy, max))
  return best < 0.5 || best > still + 0.015
}

export const encode = (g: Uint8Array) => btoa(Array.from(g, v => String.fromCharCode(v)).join(''))
export const decode = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
