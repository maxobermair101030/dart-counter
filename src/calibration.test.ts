import { expect, it } from 'vitest'
import { ANCHORS, decode, encode, hasMoved, homography, isValid, project } from './calibration'
import { label, scoreAt } from './geometry'

const img = [{ x: 620, y: 160 }, { x: 900, y: 610 }, { x: 560, y: 900 }, { x: 250, y: 480 }]

it('bildet Board auf Bild und zurück ab', () => {
  const toImg = homography(ANCHORS, img)!, toBoard = homography(img, ANCHORS)!
  ANCHORS.forEach((a, i) => {
    expect(project(toImg, a).x).toBeCloseTo(img[i].x, 5)
    expect(project(toImg, a).y).toBeCloseTo(img[i].y, 5)
  })
  const back = project(toBoard, project(toImg, { x: 0, y: -103 }))
  expect(back.x).toBeCloseTo(0, 5)
  expect(label(scoreAt(back.x, back.y))).toBe('T20')
})

it('lehnt vertauschte und zusammenfallende Punkte ab', () => {
  expect(isValid(img)).toBe(true)
  expect(isValid([img[1], img[0], img[2], img[3]])).toBe(false)
  expect(isValid([img[0], img[0], img[2], img[3]])).toBe(false)
})

const W = 320, H = 180
const scene = (dx: number, gain = 1, off = 0) => Uint8Array.from({ length: W * H }, (_, i) => {
  const x = (i % W) + dx, y = Math.floor(i / W)
  const noise = ((i * 7919) % 13) - 6
  return Math.max(0, Math.min(255, (120 + 50 * Math.sin(x / 7) + 40 * Math.cos(y / 9 + x / 23)) * gain + off + noise))
})

it('meldet Verschiebung, aber keine Lichtänderung', () => {
  const ref = scene(0)
  expect(hasMoved(ref, scene(0), W)).toBe(false)
  expect(hasMoved(ref, scene(0, 0.7, 15), W)).toBe(false)
  expect(hasMoved(ref, scene(2), W)).toBe(true)
  expect(hasMoved(ref, scene(0).reverse(), W)).toBe(true)
  expect(decode(encode(ref))).toEqual(ref)
})

it('bleibt ruhig, wenn ein Dart im Bild steckt', () => {
  const dart = scene(0)
  for (let y = 60; y < 90; y++) for (let x = 150; x < 156; x++) dart[y * W + x] = 250
  expect(hasMoved(scene(0), dart, W)).toBe(false)
})
