// This worker receives one frame at a time, only while V2 is visible.
// Composite the original frame with its own mask to avoid halos on moving arms.
import { FilesetResolver, ImageSegmenter } from './vendor/vision_bundle.mjs'

const local = path => new URL('./vendor/' + path, import.meta.url).href
let segmenter, matte, mask, stage, low
const context = (w,h) => new OffscreenCanvas(w,h).getContext('2d')

function composite(frame, result) {
  const masks = result.confidenceMasks
  const person = masks[1] ?? masks[0]
  const {width:w, height:h} = person
  if (!mask || mask.width!==w || mask.height!==h) {
    matte = context(w,h)
    mask = matte.createImageData(w,h)
  }
  const values = person.getAsFloat32Array()
  const pixels = mask.data
  for (let i=0; i<values.length; i++) {
    const a = Math.min(1,Math.max(0,(values[i]-.23)/.54))
    pixels[i*4+3] = 255*a*a*(3-2*a)
  }
  matte.putImageData(mask,0,0)
  if (!stage || stage.canvas.width!==frame.width || stage.canvas.height!==frame.height)
    stage = context(frame.width, frame.height)
  stage.globalCompositeOperation = 'copy'
  stage.drawImage(frame,0,0)
  stage.globalCompositeOperation = 'destination-in'
  stage.drawImage(matte.canvas,0,0,frame.width,frame.height)
  const layer = stage.canvas.transferToImageBitmap()
  self.postMessage({layer},[layer])
}

self.onmessage = async ({data:{frame,time}}) => {
  try {
    if (!frame) {
      const vision=await FilesetResolver.forVisionTasks(local('wasm'),true)
      segmenter=await ImageSegmenter.createFromOptions(vision,{
        baseOptions:{modelAssetPath:local('selfie_landscape.tflite'),delegate:'CPU'},
        runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false
      })
      self.postMessage({ready:true})
      return
    }
    const w=320, h=Math.round(w*frame.height/frame.width)
    if (!low || low.canvas.height!==h) low=context(w,h)
    low.drawImage(frame,0,0,w,h)
    segmenter.segmentForVideo(low.canvas,time,result=>composite(frame,result))
  } catch (error) {
    self.postMessage({error:String(error)})
  } finally {
    frame?.close()
  }
}
