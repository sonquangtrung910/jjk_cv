// Chiều dài/cạnh ngắn tối đa của lớp hiệu ứng. Không đổi kích thước video gốc.
const profiles = [
  { quality: 0.45, long:  960, short:  540, render: 30, detect: 20 },
  { quality: 0.65, long: 1280, short:  720, render: 60, detect: 24 },
  { quality: 0.82, long: 1600, short:  900, render: 60, detect: 30 },
  { quality: 1,    long: 1920, short: 1080, render: 60, detect: 30 },
]

// Giữ nhịp ngay cả khi FPS camera không chia hết cho FPS nhận diện.
// Sau khi bị khựng, bỏ qua các khung cũ thay vì cố chạy bù.
function advance(due, now, rate) {
  const interval = 1000 / rate
  return now >= due + interval ? now + interval : due + interval
}

export class PerformanceManager {
  constructor() {
    this.setMode('auto')
  }

  get quality() { return profiles[this.level].quality }
  get fps() { return this.measuredFPS }
  get mode() { return this.selection }

  setMode(mode) {
    if (!['auto', 'eco', 'high'].includes(mode)) throw new RangeError('Chế độ không hợp lệ')
    this.selection = mode
    this.level = mode === 'eco' ? 0 : mode === 'high' ? 3 : 2
    this.reset()
  }

  reset() {
    this.nextFrame = this.nextDetection = -Infinity
    this.lastTick = this.windowStart = null
    this.frames = this.ticks = this.measuredFPS = 0
    this.slowWindows = this.fastWindows = 0
    this.latency = null
    this.samples = 0
    this.detectionLimit = 30
  }

  frame(now) {
    if (this.lastTick !== null && (now < this.lastTick || now - this.lastTick > 500)) {
      this.reset()
    }
    this.lastTick = now
    const render = now + 1.5 >= this.nextFrame
    if (render) this.nextFrame = advance(this.nextFrame, now, profiles[this.level].render)

    if (this.windowStart === null) {
      this.windowStart = now
      return render
    }
    ++this.ticks
    if (render) ++this.frames
    const elapsed = now - this.windowStart
    if (elapsed >= 999) {
      this.measuredFPS = Math.round(this.frames * 1000 / elapsed)
      if (this.mode === 'auto') this.adapt(this.ticks * 1000 / elapsed)
      this.windowStart = now
      this.frames = this.ticks = 0
    }
    return render
  }

  adapt(refresh) {
    // Khi hạ xuống 30 FPS, cần cả nhịp rAF để biết lúc nào có thể lên 60.
    const rate = profiles[this.level].render
    this.slowWindows = this.fps < rate * 0.82 ? this.slowWindows + 1 : 0
    this.fastWindows = refresh > 55 && this.fps >= rate * 0.93 ? this.fastWindows + 1 : 0
    if (this.level > 0 && this.slowWindows >= 2) {
      --this.level
    } else if (this.level < profiles.length - 1 && this.fastWindows >= 8) {
      ++this.level
    } else {
      return
    }
    const newRate = profiles[this.level].render
    if (newRate !== rate) this.nextFrame = this.lastTick + 1000 / newRate
    this.slowWindows = this.fastWindows = 0
  }

  detect(now) {
    if (now + 1.5 < this.nextDetection) return false
    const rate = Math.min(this.detectionLimit, profiles[this.level].detect)
    this.nextDetection = advance(this.nextDetection, now, rate)
    return true
  }

  result(latencyMs) {
    if (!Number.isFinite(latencyMs) || latencyMs < 0) return
    // Làm mượt riêng thời gian nhận diện, không phạt chất lượng vẽ do worker.
    const sample = Math.min(latencyMs, 120)
    this.latency = this.latency === null ? sample : 0.85 * this.latency + 0.15 * sample
    if (++this.samples < 8) return
    if (this.latency > 35) this.detectionLimit = 20
    if (this.latency < 25) this.detectionLimit = 30
  }

  layout(width, height, dpr = 1) {
    if (!(width > 0 && height > 0)) return { width: 1, height: 1 }
    const { long, short } = profiles[this.level]
    const scale = Math.min(dpr > 0 ? dpr : 1, long / Math.max(width, height),
      short / Math.min(width, height))
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    }
  }
}
