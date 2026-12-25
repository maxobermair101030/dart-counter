import { describe, expect, it } from 'vitest'
import { type Dart, label, scoreAt, SECTORS } from './geometry'
import { addDart, type Config, evalVisit, next, replaceDart, replay, undo, type Visit } from './game'

const cfg: Config = { names: ['A', 'B'], start: 501, doubleOut: true, legs: 2, sets: 1 }
const d = (field: number, mult: 1 | 2 | 3 = 1): Dart => ({ field, mult })
const T20 = d(20, 3)
const play = (c: Config, darts: Dart[]) => darts.reduce<Visit[]>((v, x) => addDart(c, v, x), [])

describe('Board', () => {
  it('erkennt alle Sektoren und Ringe', () => {
    SECTORS.forEach((f, i) => {
      const a = (i * 18 * Math.PI) / 180
      const at = (r: number) => label(scoreAt(Math.sin(a) * r, -Math.cos(a) * r))
      expect([at(50), at(103), at(130), at(166), at(175)]).toEqual([`${f}`, `T${f}`, `${f}`, `D${f}`, '0'])
    })
    expect(label(scoreAt(0, 0))).toBe('Bull')
    expect(label(scoreAt(10, 0))).toBe('25')
  })
  it('trennt Sektoren bei 9 Grad', () => {
    const at = (g: number) => scoreAt(Math.sin((g * Math.PI) / 180) * 50, -Math.cos((g * Math.PI) / 180) * 50).field
    expect([at(-9.5), at(-8.5), at(8.5), at(9.5)]).toEqual([5, 20, 20, 1])
  })
})

describe('Regeln', () => {
  it('Bust: unter 0, Rest 1, 0 ohne Doppel', () => {
    for (const [b, x] of [[10, d(20)], [21, d(20)], [20, d(20)]] as [number, Dart][])
      expect(evalVisit(b, [x], true)).toMatchObject({ score: b, end: 'bust' })
  })
  it('Checkout auf Doppel und Bull, Single Out', () => {
    expect(evalVisit(40, [d(20, 2)], true).end).toBe('checkout')
    expect(evalVisit(50, [d(25, 2)], true).end).toBe('checkout')
    expect(evalVisit(20, [d(20)], false).end).toBe('checkout')
    expect(evalVisit(21, [d(20)], false)).toMatchObject({ score: 1, end: null })
  })
  it('wechselt nach 3 Darts erst mit dem nächsten Dart', () => {
    let v = play(cfg, [T20, T20, T20])
    expect(replay(cfg, v)).toMatchObject({ current: 0, end: 'three' })
    v = addDart(cfg, v, d(1))
    const s = replay(cfg, v)
    expect(s.current).toBe(1)
    expect(s.players.map(p => p.score)).toEqual([321, 500])
  })
  it('Weiter füllt mit Fehlwürfen auf', () => {
    const v = next(cfg, play(cfg, [T20]))
    expect(replay(cfg, v)).toMatchObject({ end: 'three', current: 0 })
    expect(replay(cfg, next(cfg, v)).current).toBe(1)
    expect(replay(cfg, next(cfg, [])).end).toBe('three')
  })
  it('Leg, wechselnder Anwurf und Matchgewinn', () => {
    const c = { ...cfg, start: 40 }
    let v = play(c, [d(20, 2)])
    expect(replay(c, v)).toMatchObject({ end: 'checkout', winner: null })
    v = next(c, v)
    expect(replay(c, v).current).toBe(1)
    expect(replay(c, v).players.map(p => p.score)).toEqual([40, 40])
    v = next(c, next(c, v))
    v = addDart(c, v, d(20, 2))
    expect(replay(c, v).winner).toBe(0)
    expect(addDart(c, v, T20)).toBe(v)
  })
  it('Sets setzen Legs zurück', () => {
    const c = { ...cfg, start: 40, legs: 1, sets: 2 }
    const v = next(c, play(c, [d(20, 2)]))
    expect(replay(c, v).players[0]).toMatchObject({ sets: 1, legs: 0, legsTotal: 1 })
    expect(replay(c, v).current).toBe(1)
  })
})

describe('Korrektur', () => {
  it('Undo geht über Spielerwechsel zurück bis zum Start', () => {
    let v = play(cfg, [T20, T20, T20, d(1)])
    v = undo(v)
    expect(replay(cfg, v)).toMatchObject({ current: 1, visit: [] })
    v = undo(v)
    expect(replay(cfg, v)).toMatchObject({ current: 0 })
    expect(replay(cfg, v).players[0].score).toBe(381)
    expect(undo(undo(undo(v)))).toEqual([])
  })
  it('Undo eines Checkouts beendet den Matchgewinn', () => {
    const c = { ...cfg, start: 40, legs: 1 }
    expect(replay(c, undo(play(c, [d(20, 2)])))).toMatchObject({ winner: null, current: 0 })
  })
  it('Ersetzen verwirft Darts nach einem Bust', () => {
    const c = { ...cfg, start: 60 }
    const v = play(c, [d(1), d(2), d(3)])
    expect(replaceDart(c, v, 0, d(20))).toEqual([[d(20), d(2), d(3)]])
    expect(replaceDart(c, v, 0, T20)).toEqual([[T20]])
  })
})
