// Inline portrait video never leaves the device. Limit inference independently
// of the hand tracker and stop the worker when the blue domain closes.
export class Portrait {
  constructor(video, canvas, onFailure) {
    this.video=video
    this.ctx=canvas.getContext('2d')
    this.onFailure=onFailure
  }
  start() {
    if (this.worker) return
    this.busy=true
    this.next=0
    this.lastFrame=-1
    try {
      const worker=this.worker=new Worker('./portrait.worker.mjs',{type:'module'})
      const fail=error=>{
        if (this.worker!==worker) return
        this.stop()
        this.onFailure(error)
      }
      this.timeout=setTimeout(()=>fail('Không nạp được mô hình tách nền.'),15000)
      worker.onerror=e=>fail(e.message)
      worker.onmessage=({data})=>{
        const layer=data.layer
        if (worker!==this.worker) return layer?.close()
        if (data.error) return fail(data.error)
        this.busy=false
        clearTimeout(this.timeout)
        if (!layer) return
        const canvas=this.ctx.canvas
        if (canvas.width!==layer.width || canvas.height!==layer.height) {
          canvas.width=layer.width
          canvas.height=layer.height
        }
        this.ctx.globalCompositeOperation='copy'
        this.ctx.drawImage(layer,0,0)
        layer.close()
      }
      worker.postMessage({init:true})
    } catch (error) {
      this.stop()
      this.onFailure(error)
    }
  }
  async sample(now,quality) {
    const {video,worker}=this
    if (!worker || this.busy || now<this.next || video.readyState<2 || !video.videoWidth) return
    const id=video.getVideoPlaybackQuality?.().totalVideoFrames || video.currentTime
    if (this.lastFrame===id) return
    this.lastFrame=id
    this.busy=true
    this.next=now+(quality<.6 ? 62 : quality<.8 ? 44 : 32)
    const scale=Math.min(1,(quality<.6 ? 720 : 1280)/Math.max(video.videoWidth,video.videoHeight))
    try {
      const frame=await createImageBitmap(video,{resizeWidth:Math.round(video.videoWidth*scale),
        resizeHeight:Math.round(video.videoHeight*scale),resizeQuality:'low'})
      if (worker!==this.worker) return frame.close()
      worker.postMessage({frame,time:now},[frame])
    } catch (error) {
      if (worker!==this.worker) return
      this.busy=false
      if (error.name!=='InvalidStateError') {
        this.stop()
        this.onFailure(error)
      }
    }
  }
  stop() {
    clearTimeout(this.timeout)
    this.worker?.terminate()
    this.worker=null
    this.ctx.clearRect(0,0,this.ctx.canvas.width,this.ctx.canvas.height)
  }
}
