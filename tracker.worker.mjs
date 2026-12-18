// The worker has no network dependencies. Drop the frame immediately after inference.
import { FilesetResolver, HandLandmarker } from './vendor/vision_bundle.mjs'
import { findSeal } from './seal.mjs'

let model, small, lastCheck = -Infinity, seal = null
const local = path => new URL('./vendor/' + path, import.meta.url).href

function silhouette(bitmap, time) {
  if (time - lastCheck < 80) return seal
  lastCheck = time
  const scale = 192 / Math.max(bitmap.width, bitmap.height)
  const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale)
  if (!small || small.canvas.width !== w || small.canvas.height !== h) {
    small = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })
  }
  small.drawImage(bitmap, 0, 0, w, h)
  return findSeal(small.getImageData(0, 0, w, h))
}

self.onmessage = async ({ data }) => {
  const { bitmap, time } = data
  try {
    if (data.init) {
      const files = await FilesetResolver.forVisionTasks(local('wasm'), true)
      model = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: local('hand_landmarker.task'), delegate: 'CPU' },
        runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: 0.44, minHandPresenceConfidence: 0.42,
        minTrackingConfidence: 0.44
      })
      self.postMessage({ ready: true })
      return
    }
    const { landmarks } = model.detectForVideo(bitmap, time)
    for (const hand of landmarks) for (const p of hand) p.x = 1 - p.x
    seal = landmarks.length < 2 && typeof OffscreenCanvas === 'function' ? silhouette(bitmap, time) : null
    self.postMessage({ hands: landmarks, time, seal })
  } catch (error) {
    self.postMessage({ error: String(error) })
  } finally {
    bitmap?.close()
  }
}
