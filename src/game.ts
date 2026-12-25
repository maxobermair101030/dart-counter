import { type Dart, MISS, points } from './geometry'

export type Config = { names: string[]; start: number; doubleOut: boolean; legs: number; sets: number }
/** Eine Aufnahme (bis zu 3 Darts). Ein Match ist nur die Liste aller Aufnahmen. */
export type Visit = Dart[]
export type End = 'three' | 'bust' | 'checkout' | null
export type Player = { name: string; score: number; legs: number; sets: number; legsTotal: number; darts: number; scored: number; best: number }
export type State = { players: Player[]; current: number; end: End; setWon: boolean; winner: number | null; visit: Visit }

/** Wertet eine Aufnahme aus. used = Darts, die wirklich zählen (nach Bust/Checkout ist Schluss). */
export function evalVisit(before: number, visit: Visit, doubleOut: boolean): { score: number; end: End; used: Visit } {
  let score = before
  for (let i = 0; i < visit.length && i < 3; i++) {
    const d = visit[i]
    score -= points(d)
    const used = visit.slice(0, i + 1)
    if (score === 0 && points(d) > 0 && (!doubleOut || d.mult === 2)) return { score: 0, end: 'checkout', used }
    if (score <= 0 || (doubleOut && score === 1)) return { score: before, end: 'bust', used }
  }
  return { score, end: visit.length >= 3 ? 'three' : null, used: visit.slice(0, 3) }
}

export function replay(c: Config, visits: Visit[]): State {
  const n = c.names.length
  const players: Player[] = c.names.map(name => ({ name, score: c.start, legs: 0, sets: 0, legsTotal: 0, darts: 0, scored: 0, best: 0 }))
  let current = 0, setNo = 0, legNo = 0
  let end: End = null, setWon = false, winner: number | null = null
  let visit: Visit = []

  for (const v of visits.length ? visits : [[]]) {
    // Übergang von der vorherigen Aufnahme
    if (end === 'checkout') {
      if (setWon) { setNo++; legNo = 0; players.forEach(p => (p.legs = 0)) } else legNo++
      players.forEach(p => (p.score = c.start))
      current = (setNo + legNo) % n // Anwurf wechselt pro Leg und pro Set
    } else if (end) current = (current + 1) % n

    const p = players[current]
    const r = evalVisit(p.score, v, c.doubleOut)
    const scored = p.score - r.score
    p.score = r.score
    p.darts += r.used.length
    p.scored += scored
    p.best = Math.max(p.best, scored)
    visit = r.used
    end = r.end
    setWon = false
    if (end === 'checkout') {
      p.legs++
      p.legsTotal++
      if (p.legs >= c.legs) {
        setWon = true
        p.sets++
        if (p.sets >= c.sets) { winner = current; break }
      }
    }
  }
  return { players, current, end, setWon, winner, visit }
}

export function addDart(c: Config, visits: Visit[], d: Dart): Visit[] {
  const s = replay(c, visits)
  if (s.winner !== null) return visits
  if (s.end || !visits.length) return [...visits, [d]]
  return [...visits.slice(0, -1), [...visits.at(-1)!, d]]
}

/** Aufnahme abschließen; nicht geworfene Darts zählen als daneben. */
export function next(c: Config, visits: Visit[]): Visit[] {
  const s = replay(c, visits)
  if (s.winner !== null) return visits
  if (s.end) return [...visits, []]
  return [...visits.slice(0, -1), [...s.visit, MISS, MISS, MISS].slice(0, 3)]
}

/** Dart der letzten Aufnahme ersetzen. Darts nach einem neuen Bust/Checkout entfallen. */
export function replaceDart(c: Config, visits: Visit[], i: number, d: Dart): Visit[] {
  const changed = [...visits.slice(0, -1), visits.at(-1)!.map((o, k) => (k === i ? d : o))]
  return [...visits.slice(0, -1), replay(c, changed).visit]
}

export function undo(visits: Visit[]): Visit[] {
  const last = visits.at(-1)
  if (!last) return visits
  if (!last.length) return undo(visits.slice(0, -1))
  const rest = last.slice(0, -1)
  return rest.length ? [...visits.slice(0, -1), rest] : [...visits.slice(0, -1), ...(visits.length > 1 ? [[]] : [])]
}

export const average = (p: Player) => (p.darts ? ((p.scored / p.darts) * 3).toFixed(1).replace('.', ',') : '–')
