import test from 'node:test'
import assert from 'node:assert/strict'
import { PerformanceManager } from '../performance.mjs'

function runFrames(manager, start, hz, seconds) {
  for (let i = 1; i <= hz * seconds; ++i) manager.frame(start + 1000 * i / hz)
}

function countDetections(manager, start, hz) {
  let count = 0
  for (let i = 0; i < hz; ++i) if (manager.detect(start + 1000 * i / hz)) ++count
  return count
}

test('Cấp cao và tiết kiệm giữ hạn mức trên màn 60, 90, 120 và 144 Hz', () => {
  for (const hz of [60, 90, 120, 144]) {
    for (const [mode, target, camera] of [['high', 60, 30], ['eco', 30, 20]]) {
      const manager = new PerformanceManager()
      manager.setMode(mode)
      let count = 0
      for (let i = 0; i < hz; ++i) if (manager.frame(i * 1000 / hz)) ++count
      manager.frame(1000)
      assert.equal(count, target)
      assert.equal(manager.fps, target)
      assert.equal(countDetections(manager, 0, 30), camera)
    }
  }
})

test('Chế độ tự động hạ từ từ khi khựng kéo dài và chỉ tăng sau khi ổn định', () => {
  const manager = new PerformanceManager()
  assert.equal(manager.mode, 'auto')
  const initial = manager.quality
  manager.frame(0)
  runFrames(manager, 0, 30, 1)
  assert.equal(manager.quality, initial)
  runFrames(manager, 1000, 60, 1)
  runFrames(manager, 2000, 30, 2)
  assert.ok(manager.quality < initial)
  assert.equal(countDetections(manager, 4000, 30), 24)
  runFrames(manager, 4000, 30, 2)
  const lowest = manager.quality
  assert.ok(lowest >= 0.4 && lowest < initial)
  runFrames(manager, 6000, 30, 10)
  assert.equal(manager.quality, lowest)
  runFrames(manager, 16000, 60, 7)
  assert.equal(manager.fps, 30)
  assert.equal(manager.quality, lowest)
  runFrames(manager, 23000, 60, 2)
  assert.ok(manager.quality > lowest)
  assert.equal(manager.fps, 60)
  runFrames(manager, 25000, 60, 20)
  assert.equal(manager.quality, 1)
})

test('Hiệu năng worker chậm chỉ hạ nhịp nhận diện, có khoảng trễ khi phục hồi', () => {
  const manager = new PerformanceManager()
  const initial = manager.quality
  for (let i = 0; i < 16; ++i) manager.result(14)
  manager.result(400)
  assert.equal(countDetections(manager, 0, 30), 30)
  for (let i = 0; i < 16; ++i) manager.result(40)
  assert.equal(countDetections(manager, 1000, 30), 20)
  for (let i = 0; i < 16; ++i) manager.result(30)
  assert.equal(countDetections(manager, 2000, 30), 20)
  for (let i = 0; i < 16; ++i) manager.result(12)
  assert.equal(countDetections(manager, 3000, 30), 30)
  assert.equal(manager.quality, initial)
})

test('Nghỉ nền không kéo tụt chất lượng hoặc khiến rAF chạy bù', () => {
  const manager = new PerformanceManager()
  manager.setMode('high')
  manager.frame(0)
  runFrames(manager, 0, 20, 5)
  assert.equal(manager.frame(15000), true)
  assert.equal(manager.frame(15002), false)
  assert.equal(manager.fps, 0)
  assert.equal(manager.quality, 1)
  assert.equal(manager.mode, 'high')
  manager.reset()
  assert.equal(manager.frame(0), true)
  assert.equal(manager.detect(0), true)
  assert.throws(() => manager.setMode('other'), RangeError)
})

test('Canvas giữ tỉ lệ, hạn chế số điểm ảnh ở độ phân giải Retina', () => {
  const manager = new PerformanceManager()
  manager.setMode('high')
  assert.deepEqual(manager.layout(1920, 1080, 2), { width: 1920, height: 1080 })
  assert.deepEqual(manager.layout(1080, 1920, 2), { width: 1080, height: 1920 })
  assert.deepEqual(manager.layout(1440, 900, 2), { width: 1728, height: 1080 })
  assert.deepEqual(manager.layout(320, 240, 2), { width: 640, height: 480 })
  assert.deepEqual(manager.layout(320, 240), { width: 320, height: 240 })
  assert.deepEqual(manager.layout(0, 0), { width: 1, height: 1 })
  manager.setMode('eco')
  assert.deepEqual(manager.layout(1440, 900, 2), { width: 864, height: 540 })
})
