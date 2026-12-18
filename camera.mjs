// Map the mirrored camera to the visible crop of a centered object-fit:cover video.
export function cropPoint(point, videoAspect, viewAspect) {
  if (!point) return null
  return {
    x: .5 + (point.x - .5) * Math.max(1, videoAspect / viewAspect),
    y: .5 + (point.y - .5) * Math.max(1, viewAspect / videoAspect)
  }
}

const failures = {
  NotAllowedError: 'Hãy cho phép camera tại biểu tượng bên trái địa chỉ trang. Trong Cài đặt hệ thống của Mac, vào Quyền riêng tư & Bảo mật → Camera và bật quyền cho Chrome.',
  NotFoundError: 'Máy chưa tìm thấy camera. Kiểm tra thiết bị, sau đó thử lại.',
  NotReadableError: 'Camera đang bận hoặc đã bị ngắt. Hãy đóng ứng dụng khác đang dùng camera rồi thử lại.',
  AbortError: 'Kết nối với camera bị gián đoạn. Hãy thử lại.',
}

export class Camera {
  constructor(video, budget, receive, onFailure) {
    Object.assign(this, { video, budget, receive, onFailure })
    this.session = 0
  }

  async start() {
    const token = ++this.session
    if (!navigator.mediaDevices?.getUserMedia || !window.Worker) {
      this.onFailure('Hãy mở ứng dụng bằng Chrome tại địa chỉ 127.0.0.1 hiển thị trong Terminal.')
      return false
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 },
                 frameRate: { ideal: 30, max: 30 } }, audio: false
      })
      if (this.session !== token) {
        stream.getTracks().forEach(track => track.stop())
        return false
      }
      this.video.srcObject = stream
      stream.getVideoTracks()[0].onended = () => {
        if (this.session === token) this.onFailure(failures.NotReadableError)
      }
      const worker = this.worker = new Worker('./tracker.worker.mjs', { type: 'module' })
      const ready = new Promise((resolve, reject) => {
        this.cancel = () => resolve(false)
        const fail = reason => {
          if (token !== this.session) return
          console.error('MediaPipe', reason)
          const message = 'Không khởi chạy được bộ nhận diện tay. Kiểm tra thư mục vendor và mở lại bằng Chrome với tính năng tăng tốc đồ họa.'
          if (this.running) this.onFailure(message)
          else reject(new Error(message))
        }
        this.timeout = setTimeout(() => fail('Timeout'), 25000)
        worker.onerror = e => fail(e.message)
        worker.onmessage = ({ data }) => {
          if (token !== this.session) return
          if (data.error) return fail(data.error)
          if (data.ready) {
            clearTimeout(this.timeout)
            resolve(true)
            return
          }
          this.busy = false
          if (document.hidden) return
          const latency = performance.now() - data.time
          this.budget.result(latency)
          this.receive(data.hands, data.time, this.aspect, latency, data.seal)
        }
        worker.postMessage({ init: true })
      })
      const [ok] = await Promise.all([ready, this.video.play()])
      if (!ok || token !== this.session) return false
      this.busy = false
      this.lastFrame = -1
      this.running = true
      return true
    } catch (error) {
      if (token === this.session) this.onFailure(failures[error.name] || error.message)
      return false
    }
  }

  get aspect() { return this.video.videoWidth / this.video.videoHeight || 16 / 9 }

  async sample(now) {
    const { video, worker, session } = this
    if (!this.running || this.busy || video.readyState < 2) return
    const frame = video.getVideoPlaybackQuality?.().totalVideoFrames || video.currentTime
    if (frame === this.lastFrame || !this.budget.detect(now)) return
    this.lastFrame = frame
    this.busy = true
    try {
      // Downsample inference only. Keep the original 720p image on screen.
      const scale = Math.min(1, 768 / Math.max(video.videoWidth, video.videoHeight))
      const bitmap = await createImageBitmap(video, {
        resizeWidth: Math.round(video.videoWidth * scale),
        resizeHeight: Math.round(video.videoHeight * scale),
        resizeQuality: 'low'
      })
      if (session !== this.session) return bitmap.close()
      worker.postMessage({ bitmap, time: now }, [bitmap])
    } catch (error) {
      if (session !== this.session) return
      this.busy = false
      if (error.name !== 'InvalidStateError') this.onFailure(failures.NotReadableError)
    }
  }

  stop() {
    this.session++
    this.running = false
    this.cancel?.()
    this.cancel = null
    clearTimeout(this.timeout)
    this.worker?.terminate()
    this.worker = null
    this.video.srcObject?.getTracks().forEach(track => track.stop())
    this.video.srcObject = null
  }
}
