import { useEffect, useState } from 'react'
import { Board, Keys, TestBoard } from './Board'
import { Camera } from './Camera'
import { type Dart, label, points } from './geometry'
import { addDart, average, type Config, next, replaceDart, replay, type State, undo, type Visit } from './game'

const KEY = 'dart-counter-v1'
type Saved = { config: Config; visits: Visit[]; playing: boolean; voice: boolean; keys: boolean }
const initial: Saved = {
  config: { names: ['Spieler 1', 'Spieler 2'], start: 501, doubleOut: true, legs: 3, sets: 1 },
  visits: [], playing: false, voice: true, keys: false,
}
const load = (): Saved => {
  try { return { ...initial, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return initial }
}

function say(text: string) {
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'de-DE'
    speechSynthesis.speak(u)
  } catch { /* Gerät ohne Sprachausgabe */ }
}

const total = (v: Visit) => v.reduce((s, d) => s + points(d), 0)

function resultText(s: State): string {
  const name = s.players[s.current].name
  if (s.winner !== null) return `${name} gewinnt das Match`
  if (s.end === 'checkout') return `${name} gewinnt ${s.setWon ? 'den Satz' : 'das Leg'}`
  if (s.end === 'bust') return 'Überworfen'
  return ''
}

/** Hält den Bildschirm an, solange aktiv. Safari gibt die Sperre beim Wechseln der App frei. */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    let lock: WakeLockSentinel | undefined, done = false
    const get = async () => {
      if (document.hidden) return
      try {
        const l = await navigator.wakeLock.request('screen')
        if (done) l.release(); else lock = l
      } catch { /* nicht unterstützt oder Stromsparmodus */ }
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => { done = true; document.removeEventListener('visibilitychange', get); lock?.release() }
  }, [active])
}

export function App() {
  const [s, setS] = useState(load)
  const [view, setView] = useState<'main' | 'camera' | 'test'>('main')
  useWakeLock(s.playing || view !== 'main')
  const patch = (p: Partial<Saved>) => setS(o => ({ ...o, ...p }))
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* nur Komfort */ } }, [s])
  if (view === 'camera') return <Camera onClose={() => setView('main')} />
  if (view === 'test') return <TestBoard onClose={() => setView('main')} />
  return s.playing ? <Match s={s} patch={patch} /> : <Setup s={s} patch={patch} open={setView} />
}

type Props = { s: Saved; patch: (p: Partial<Saved>) => void }

function Choice<T extends string | number | boolean>({ title, value, options, onChange }: {
  title: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="seg">
        {options.map(([v, t]) => <button type="button" key={t} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}
      </div>
    </fieldset>
  )
}

const counts = [1, 2, 3, 4, 5].map(n => [n, String(n)] as [number, string])

function Setup({ s, patch, open }: Props & { open: (v: 'camera' | 'test') => void }) {
  const c = s.config
  const set = (p: Partial<Config>) => patch({ config: { ...c, ...p } })
  return (
    <form className="setup" onSubmit={e => {
      e.preventDefault()
      const names = c.names.map((n, i) => n.trim() || `Spieler ${i + 1}`)
      patch({ config: { ...c, names }, visits: [], playing: true })
    }}>
      <h1>Neues Match</h1>
      <fieldset>
        <legend>Spieler, der erste beginnt</legend>
        {c.names.map((n, i) => (
          <div className="name" key={i}>
            <input id={`name-${i}`} aria-label={`Name Spieler ${i + 1}`} value={n} maxLength={16} autoComplete="off"
              onFocus={e => e.target.select()}
              onChange={e => set({ names: c.names.map((o, k) => (k === i ? e.target.value : o)) })} />
            {c.names.length > 1 && (
              <button type="button" aria-label={`Spieler ${i + 1} entfernen`} onClick={() => set({ names: c.names.filter((_, k) => k !== i) })}>×</button>
            )}
          </div>
        ))}
        {c.names.length < 6 && (
          <button type="button" onClick={() => set({ names: [...c.names, `Spieler ${c.names.length + 1}`] })}>Spieler hinzufügen</button>
        )}
      </fieldset>
      <Choice title="Startpunkte" value={c.start} options={[[301, '301'], [501, '501'], [701, '701']]} onChange={start => set({ start })} />
      <Choice title="Ende" value={c.doubleOut} options={[[true, 'Double Out'], [false, 'Single Out']]} onChange={doubleOut => set({ doubleOut })} />
      <Choice title="Legs für einen Satz" value={c.legs} options={counts} onChange={legs => set({ legs })} />
      <Choice title="Sätze zum Sieg" value={c.sets} options={counts} onChange={sets => set({ sets })} />
      <button className="go">Match starten</button>
      <fieldset>
        <legend>Kamera (Vorschau, erkennt noch keine Würfe)</legend>
        <div className="seg">
          <button type="button" onClick={() => open('camera')}>Kamera einrichten</button>
          <button type="button" onClick={() => open('test')}>Testscheibe zeigen</button>
        </div>
      </fieldset>
    </form>
  )
}

function Match({ s, patch }: Props) {
  const { config: c, visits } = s
  const [edit, setEdit] = useState<number | null>(null)
  const [leaving, setLeaving] = useState(false)
  const g = replay(c, visits)
  const over = g.winner !== null
  const note = resultText(g)

  const update = (v: Visit[], speak = true) => {
    patch({ visits: v })
    setEdit(null)
    const n = replay(c, v)
    if (s.voice && speak && n.end) say(resultText(n) || String(total(n.visit)))
  }
  const onDart = (d: Dart) => update(edit === null ? addDart(c, visits, d) : replaceDart(c, visits, edit, d))

  return (
    <main className="match">
      <header>
        {leaving ? (
          <>
            <span>Match beenden?</span>
            <button onClick={() => patch({ playing: false, visits: [] })}>Beenden</button>
            <button onClick={() => setLeaving(false)}>Weiterspielen</button>
          </>
        ) : (
          <>
            <span>{c.start} {c.doubleOut ? 'Double Out' : 'Single Out'}</span>
            <button aria-pressed={s.voice} onClick={() => { if (!s.voice) say('Ansage an'); patch({ voice: !s.voice }) }}>
              Ansage {s.voice ? 'an' : 'aus'}
            </button>
            <button onClick={() => setLeaving(true)}>Beenden</button>
          </>
        )}
      </header>

      <section className={'players n' + g.players.length}>
        {g.players.map((p, i) => (
          <div key={i} className={i === g.current ? 'active' : ''} aria-current={i === g.current}>
            <span className="who">{p.name}</span>
            <strong>{p.score}</strong>
            <small>{c.sets > 1 && `Sätze ${p.sets}, `}Legs {p.legs}, Ø {average(p)}</small>
          </div>
        ))}
      </section>

      <section className="visit">
        {[0, 1, 2].map(i => {
          const d = g.visit[i]
          return (
            <button key={i} disabled={!d} aria-pressed={edit === i} aria-label={d ? `Dart ${i + 1}: ${label(d)}, korrigieren` : `Dart ${i + 1}`}
              onClick={() => setEdit(edit === i ? null : i)}>{d ? label(d) : '·'}</button>
          )
        })}
        <output aria-label="Summe der Aufnahme">{total(g.visit)}</output>
      </section>
      <p className="note" role="status">
        {edit !== null ? `Dart ${edit + 1} neu eingeben` : note || (g.end ? 'Dart antippen, um ihn zu korrigieren' : '')}
      </p>

      {over && edit === null ? (
        <section className="result">
          <table>
            <thead><tr><th>Spieler</th><th>Legs</th><th>Average</th><th>Beste</th></tr></thead>
            <tbody>{g.players.map((p, i) => (
              <tr key={i}><td>{p.name}</td><td>{p.legsTotal}</td><td>{average(p)}</td><td>{p.best}</td></tr>
            ))}</tbody>
          </table>
        </section>
      ) : s.keys ? <Keys disabled={false} onDart={onDart} /> : <Board darts={g.visit} disabled={false} onDart={onDart} />}

      <footer>
        <button disabled={!visits.length} onClick={() => update(undo(visits), false)}>Zurück</button>
        {over ? (
          <button onClick={() => patch({ playing: false, visits: [] })}>Neues Match</button>
        ) : (
          <button onClick={() => patch({ keys: !s.keys })}>{s.keys ? 'Scheibe' : 'Tasten'}</button>
        )}
        <button className="go" onClick={() => update(over ? [] : next(c, visits), !g.end)}>{over ? 'Revanche' : 'Weiter'}</button>
      </footer>
    </main>
  )
}
