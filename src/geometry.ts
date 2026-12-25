// Board-Geometrie in Millimetern, Mittelpunkt (0,0), y zeigt nach unten.
// Die Kamera-Erkennung (Phase 3) soll dieselbe Funktion scoreAt() benutzen.
export const R = { bull: 6.35, outerBull: 15.9, tripleIn: 99, tripleOut: 107, doubleIn: 162, doubleOut: 170 }
export const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]

export type Pos = { x: number; y: number }
/** field: 1-20, 25 (Bull) oder 0 (daneben). pos fehlt bei Eingabe über Tasten. */
export type Dart = { field: number; mult: 1 | 2 | 3; pos?: Pos }

export const MISS: Dart = { field: 0, mult: 1 }
export const points = (d: Dart) => d.field * d.mult

export function label(d: Dart): string {
  if (d.field === 0) return '0'
  if (d.field === 25) return d.mult === 2 ? 'Bull' : '25'
  return ['', '', 'D', 'T'][d.mult] + d.field
}

export function scoreAt(x: number, y: number): Dart {
  const pos = { x, y }
  const r = Math.hypot(x, y)
  if (r > R.doubleOut) return { ...MISS, pos }
  if (r <= R.bull) return { field: 25, mult: 2, pos }
  if (r <= R.outerBull) return { field: 25, mult: 1, pos }
  const deg = (Math.atan2(x, -y) * 180) / Math.PI // 0 = oben, im Uhrzeigersinn
  const field = SECTORS[Math.floor(((deg + 360 + 9) % 360) / 18)]
  const mult = r >= R.doubleIn ? 2 : r >= R.tripleIn && r <= R.tripleOut ? 3 : 1
  return { field, mult, pos }
}
