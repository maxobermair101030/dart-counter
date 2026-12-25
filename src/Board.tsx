import { memo, type PointerEvent, useRef, useState } from 'react'
import { type Dart, label, type Pos, R, scoreAt, SECTORS } from './geometry'

const polar = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`
}
const ring = (i: number, r0: number, r1: number) => {
  const a = i * 18 - 9, b = a + 18
  return `M${polar(r0, a)}L${polar(r1, a)}A${r1} ${r1} 0 0 1 ${polar(r1, b)}L${polar(r0, b)}A${r0} ${r0} 0 0 0 ${polar(r0, a)}Z`
}

const Face = memo(() => (
  <>
    <circle r="205" fill="#0b0d0c" />
    {SECTORS.map((n, i) => {
      const base = i % 2 ? '#f0dfb8' : '#1d1c1a'
      const color = i % 2 ? '#12804a' : '#d3202f'
      return (
        <g key={n} stroke="#b9bdba" strokeWidth=".9">
          <path d={ring(i, R.outerBull, R.tripleIn)} fill={base} />
          <path d={ring(i, R.tripleIn, R.tripleOut)} fill={color} />
          <path d={ring(i, R.tripleOut, R.doubleIn)} fill={base} />
          <path d={ring(i, R.doubleIn, R.doubleOut)} fill={color} />
          <text x={Math.sin((i * Math.PI) / 10) * 187} y={-Math.cos((i * Math.PI) / 10) * 187} dy=".36em"
            textAnchor="middle" fontSize="24" stroke="none" fill="#fff">{n}</text>
        </g>
      )
    })}
    <circle r={R.outerBull} fill="#12804a" stroke="#b9bdba" strokeWidth=".9" />
    <circle r={R.bull} fill="#d3202f" stroke="#b9bdba" strokeWidth=".9" />
  </>
))

export function Board({ darts, disabled, onDart }: { darts: Dart[]; disabled: boolean; onDart: (d: Dart) => void }) {
  const svg = useRef<SVGSVGElement>(null)
  const [aim, setAim] = useState<Pos | null>(null)

  const toBoard = (e: PointerEvent): Pos => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }
  const down = (e: PointerEvent) => {
    if (disabled || !e.isPrimary) return
    svg.current!.setPointerCapture(e.pointerId)
    setAim(toBoard(e))
  }
  const up = (e: PointerEvent) => {
    if (!aim) return
    const p = toBoard(e)
    setAim(null)
    onDart(scoreAt(p.x, p.y))
  }

  return (
    <div className="board">
      <svg ref={svg} viewBox="-205 -205 410 410" role="img" aria-label="Dartscheibe: antippen, um einen Wurf einzutragen"
        onPointerDown={down} onPointerMove={e => aim && setAim(toBoard(e))} onPointerUp={up} onPointerCancel={() => setAim(null)}>
        <Face />
        {darts.map((d, i) => d.pos && (
          <g key={i} transform={`translate(${d.pos.x} ${d.pos.y})`}>
            <circle r="9" fill="#fff" stroke="#111" strokeWidth="2" />
            <text dy=".36em" textAnchor="middle" fontSize="13" fill="#111">{i + 1}</text>
          </g>
        ))}
      </svg>
      {aim && (
        <div className={'loupe ' + (aim.x < 0 ? 'right' : 'left')}>
          <svg viewBox={`${aim.x - 28} ${aim.y - 28} 56 56`}>
            <Face />
            <path d={`M${aim.x - 6} ${aim.y}h12M${aim.x} ${aim.y - 6}v12`} stroke="#000" strokeWidth="2.6" />
            <path d={`M${aim.x - 6} ${aim.y}h12M${aim.x} ${aim.y - 6}v12`} stroke="#fff" strokeWidth="1.2" />
          </svg>
          <b>{label(scoreAt(aim.x, aim.y))}</b>
        </div>
      )}
    </div>
  )
}

export function Keys({ disabled, onDart }: { disabled: boolean; onDart: (d: Dart) => void }) {
  const [mult, setMult] = useState<1 | 2 | 3>(1)
  const hit = (field: number) => { onDart({ field, mult: field ? mult : 1 }); setMult(1) }
  return (
    <div className="keys">
      <div className="seg">
        {(['Single', 'Double', 'Triple'] as const).map((t, i) => (
          <button key={t} aria-pressed={mult === i + 1} onClick={() => setMult((i + 1) as 1 | 2 | 3)}>{t}</button>
        ))}
      </div>
      <div className="pad">
        {Array.from({ length: 20 }, (_, i) => i + 1).map(n => (
          <button key={n} disabled={disabled} onClick={() => hit(n)}>{n}</button>
        ))}
        <button className="wide" disabled={disabled || mult === 3} onClick={() => hit(25)}>{mult === 2 ? 'Bull 50' : 'Bull 25'}</button>
        <button className="wide" disabled={disabled} onClick={() => hit(0)}>Daneben</button>
      </div>
    </div>
  )
}

/** Scheibe zum Abfilmen: auf einem zweiten Gerät öffnen und die Kamera darauf richten. */
export function TestBoard({ onClose }: { onClose: () => void }) {
  return (
    <main className="testboard">
      <svg viewBox="-205 -205 410 410" role="img" aria-label="Testscheibe"><Face /></svg>
      <button onClick={onClose}>Schließen</button>
    </main>
  )
}
