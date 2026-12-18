import assert from 'node:assert/strict'
import test from 'node:test'
import { Camera, cropPoint } from '../camera.mjs'
import { findSeal } from '../seal.mjs'
import { Gestures } from '../gestures.mjs'

test('Mirrored camera, center and both directions of object-fit: cover', () => {
  const mid = { x:.5, y:.5 }
  assert.deepEqual(cropPoint(mid, 16/9, 9/16), mid)
  assert.deepEqual(cropPoint({ x:.25, y:.5 }, 2, 1), { x:0, y:.5 })
  assert.deepEqual(cropPoint({ x:.4, y:.75 }, 1, 2), { x:.4, y:1 })
  assert.equal(cropPoint(null, 2, 1), null)
})

test('Camera stop terminates the worker and releases the stream, even when called twice', () => {
  let streams = 0, workers = 0
  const camera = new Camera({ srcObject: { getTracks: () => [{ stop: () => streams++ }] } })
  camera.worker = { terminate: () => workers++ }
  camera.stop()
  camera.stop()
  assert.equal(streams, 1)
  assert.equal(workers, 1)
  assert.equal(camera.video.srcObject, null)
})

test('Flat images, single edges and noise do not cast a seal', () => {
  const width = 192, height = 108, data = new Uint8ClampedArray(width*height*4)
  const detect = () => findSeal({ data, width, height })
  assert.equal(detect(), null)
  for (let i=0; i < width*height; i++) if (i%width < width/2) data.fill(235,4*i,4*i+4)
  assert.equal(detect(), null)
  let seed = 1
  for (let k=0; k<15; k++) {
    for (let i=0; i<data.length; i++) {
      seed = (seed * 16807) % 2147483647
      data[i] = seed % 256
    }
    assert.equal(detect(), null)
  }
})

test('A sustained two-wrist silhouette can hold a seal through palm occlusion', () => {
  const g = new Gestures()
  const center = { x:.5, y:.5 }
  const events = []
  for (let ms=0; ms<=1600; ms+=50) {
    const { event } = g.update([], ms, 16/9, center)
    if (event) events.push([event, ms])
  }
  assert.deepEqual(events, [['domain',650]])
  g.sync('summon', 1700, center)
  for (let ms=1800; ms<=2800; ms+=50) {
    assert.equal(g.update([], ms, 16/9, center).event, null)
  }
})
