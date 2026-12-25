import { type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { ANCHORS, type Calibration, decode, encode, hasMoved, homography, isValid, project } from './calibration'
import { label, type Pos, R, scoreAt } from './geometry'

const KEY = 'dart-camera-v1'
const REF_W = 320
const loadCal = (): Calibration | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}

function errorText(e: unknown) {
  const name = e instanceof Error ? e.name : ''
  if (name === 'NotAllowedError') return 'Der Kamerazugriff ist nicht erlaubt. Erlaube ihn in den Website-Einstellungen von Safari und versuche es noch einmal.'
  if (name === 'NotFoundError') return 'Es wurde keine Kamera gefunden.'
  if (name === 'NotReadableError') return 'Die Kamera wird gerade von einer anderen App benutzt.'
  return 'Die Kamera konnte nicht gestartet werden. Öffne die Seite direkt in Safari.'
}

function grayFrame(video: HTMLVideoElement): Uint8Array {
  const c = document.createElement('canvas')
  c.width = REF_W
  c.height = Math.round((REF_W * video.videoHeight) / video.videoWidth)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(video, 0, 0, c.width, c.height)
  const d = g.getImageData(0, 0, c.width, c.height).data
  return Uint8Array.from({ length: d.length / 4 }, (_, i) => (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10)
}

const at = (r: number, deg: number): Pos => ({ x: Math.sin((deg * Math.PI) / 180) * r, y: -Math.cos((deg * Math.PI) / 180) * r })
const RINGS = Object.values(R).map(r => Array.from({ length: 73 }, (_, i) => at(r, i * 5)))
const WIRES = Array.from({ length: 20 }, (_, i) => [at(R.outerBull, i * 18 + 9), at(R.doubleOut, i * 18 + 9)])
const startPoints = (w: number, h: number) =>
  ANCHORS.map(a => ({ x: w / 2 + (a.x / R.doubleOut) * Math.min(w, h) * 0.38, y: h / 2 + (a.y / R.doubleOut) * Math.min(w, h) * 0.38 }))

export function Camera({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const loupe = useRef<HTMLCanvasElement>(null)
  const last = useRef<Pos | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [cal, setCal] = useState(loadCal)
  const [editing, setEditing] = useState(false)
  const [points, setPoints] = useState<Pos[]>([])
  const [drag, setDrag] = useState<number | null>(null)
  const [moved, setMoved] = useState(false)
  const [test, setTest] = useState<Pos | null>(null)

  useEffect(() => {
    let stream: MediaStream | undefined, stopped = false
    setError('')
    ;(async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
        if (stopped) return s.getTracks().forEach(t => t.stop())
        stream = s
        s.getVideoTracks()[0].onended = () => setError('Die Kamera wurde unterbrochen.')
        video.current!.srcObject = s
        await video.current!.play()
      } catch (e) { if (!stopped) setError(errorText(e)) }
    })()
    return () => { stopped = true; stream?.getTracks().forEach(t => t.stop()) }
  }, [attempt])

  // Bildgröße ändert sich auch beim Drehen des Handys: dann passt die alte Kalibrierung nicht mehr.
  const onSize = () => {
    const w = video.current!.videoWidth, h = video.current!.videoHeight
    if (!w || (size?.w === w && size.h === h)) return
    const fits = cal?.w === w && cal.h === h
    setSize({ w, h })
    setPoints(fits ? cal.points : startPoints(w, h))
    setEditing(!fits)
    setTest(null)
  }

  useEffect(() => {
    if (!size || editing || !cal || error) return
    const ref = decode(cal.ref)
    let hits = 0
    const id = setInterval(() => {
      if (document.hidden || !video.current?.videoWidth) return
      hits = hasMoved(ref, grayFrame(video.current), cal.refW) ? hits + 1 : 0
      setMoved(hits >= 3) // kurz durchs Bild laufen zählt nicht
    }, 1500)
    return () => clearInterval(id)
  }, [size, editing, cal, error])

  useEffect(() => {
    if (drag === null) return
    let id = 0
    const draw = () => {
      const c = loupe.current, p = points[drag]
      if (c && video.current && size) {
        const g = c.getContext('2d')!, span = Math.min(size.w, size.h) * 0.12
        g.fillStyle = '#000'
        g.fillRect(0, 0, c.width, c.height)
        g.drawImage(video.current, p.x - span / 2, p.y - span / 2, span, span, 0, 0, c.width, c.height)
      }
      id = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [drag, points, size])

  const valid = points.length === 4 && isValid(points)
  const grid = useMemo(() => {
    const h = valid ? homography(ANCHORS, points) : null
    return h && [...RINGS, ...WIRES].map(l => l.map(p => { const q = project(h, p); return `${q.x.toFixed(1)},${q.y.toFixed(1)}` }).join(' '))
  }, [points, valid])

  const toImage = (e: PointerEvent): Pos => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }
  const down = (e: PointerEvent) => {
    if (!e.isPrimary) return
    const p = toImage(e)
    if (!editing) return setTest(p)
    svg.current!.setPointerCapture(e.pointerId)
    last.current = p
    const dist = points.map(q => Math.hypot(q.x - p.x, q.y - p.y))
    setDrag(dist.indexOf(Math.min(...dist)))
  }
  // Der Punkt folgt der Bewegung, nicht dem Finger. So bleibt er sichtbar, und langsames Ziehen ist feiner.
  const move = (e: PointerEvent) => {
    if (drag === null || !last.current || !size) return
    const p = toImage(e), dx = p.x - last.current.x, dy = p.y - last.current.y
    last.current = p
    const gain = Math.hypot(dx, dy) * svg.current!.getScreenCTM()!.a < 2 ? 0.35 : 1
    setPoints(ps => ps.map((q, i) => i !== drag ? q : {
      x: Math.max(0, Math.min(size.w, q.x + dx * gain)), y: Math.max(0, Math.min(size.h, q.y + dy * gain)),
    }))
  }

  const save = () => {
    const c: Calibration = { points, ...size!, ref: encode(grayFrame(video.current!)), refW: REF_W }
    try { localStorage.setItem(KEY, JSON.stringify(c)) } catch { /* gilt dann nur bis zum Schließen */ }
    setCal(c)
    setMoved(false)
    setTest(null)
    setEditing(false)
  }

  const hit = (() => {
    const h = test && valid ? homography(points, ANCHORS) : null
    if (!h || !test) return ''
    const p = project(h, test)
    return label(scoreAt(p.x, p.y))
  })()
  const unit = size ? Math.min(size.w, size.h) / 100 : 1

  return (
    <main className="camera">
      <div className="view">
        <video ref={video} playsInline muted autoPlay onLoadedMetadata={onSize} onResize={onSize} />
        {size && !error && (
          <svg ref={svg} viewBox={`0 0 ${size.w} ${size.h}`} onPointerDown={down} onPointerMove={move}
            onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
            {grid?.map((l, i) => <polyline key={i} points={l} fill="none" stroke="#19f0ff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
            {editing && points.map((p, i) => (
              <g key={i} transform={`translate(${p.x} ${p.y})`} className={drag === i ? 'on' : ''}>
                <circle r={unit * 2.6} />
                <path d={`M${-unit * 2.6} 0h${unit * 5.2}M0 ${-unit * 2.6}v${unit * 5.2}`} />
                <text x={(p.x > size.w / 2 ? 1 : -1) * unit * 4} dy=".36em" fontSize={unit * 5} textAnchor={p.x > size.w / 2 ? 'start' : 'end'}>{ANCHORS[i].name}</text>
              </g>
            ))}
            {!editing && test && <circle cx={test.x} cy={test.y} r={unit * 1.2} fill="#fff" stroke="#111" strokeWidth={unit * 0.4} />}
          </svg>
        )}
        {drag !== null && (
          <div className={'zoom ' + (points[drag].x < size!.w / 2 ? 'right' : 'left')}>
            <canvas ref={loupe} width="320" height="320" /><b>{ANCHORS[drag].name}</b>
          </div>
        )}
        {error && <div className="error"><p>{error}</p><button className="go" onClick={() => setAttempt(a => a + 1)}>Noch einmal versuchen</button></div>}
      </div>
      <p className={'hint' + (moved && !editing ? ' warn' : '')} role="status">
        {error ? '' : !size ? 'Kamera startet …'
          : editing ? (valid ? 'Ziehe die 4 Punkte auf den äußeren Draht des Double-Rings, genau zwischen die angegebenen Zahlen.' : 'Die Punkte liegen falsch. Die Reihenfolge muss im Uhrzeigersinn stimmen.')
          : moved ? 'Handy oder Scheibe hat sich bewegt. Bitte neu ausrichten.'
          : hit ? `Hier liegt: ${hit === '0' ? 'daneben' : hit}` : 'Gespeichert. Tippe zur Probe auf ein Feld.'}
      </p>
      <footer>
        <button onClick={onClose}>Schließen</button>
        {editing ? (
          <>
            <button disabled={!size} onClick={() => setPoints(startPoints(size!.w, size!.h))}>Zurücksetzen</button>
            <button className="go" disabled={!valid || !!error} onClick={save}>Speichern</button>
          </>
        ) : <button className="wide" disabled={!size || !!error} onClick={() => setEditing(true)}>Neu ausrichten</button>}
      </footer>
    </main>
  )
}
