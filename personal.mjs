// Features are ratios to palm length. No coordinates, images or timestamps
// survive a session. Median templates give each repetition equal weight.
import { captureVoid, voidDistance } from './void-pose.mjs'
import { describe, distance } from './geometry.mjs'

const median = values => {
  const a = [...values].sort((a,b) => a-b)
  return (a[Math.floor(a.length/2)] + a[Math.floor((a.length-1)/2)]) / 2
}
const center = rows => rows[0].map((_,i) => median(rows.map(row => row[i])))
const widths = {
  snap: [.15, .31, .35, .48, .45, .45],
  domain: [.54, .44, .36, .40, .39, .39],
  nova: [.66, .85, .43, .41, .44, .44]
}
const round = v => Math.round(v*1000)/1000
export const snapShape = h => [h.gap, h.thumb, h.middle, h.reach[0], h.reach[2], h.reach[3]]
export function pairShape(a,b,aspect) {
  const size = (a.size + b.size)/2
  return [distance(a.center,b.center,aspect)/size, distance(a.lm[8],b.lm[8],aspect)/size,
    ...a.reach.map((n,i) => (n + b.reach[i])/2)]
}

export function difference(shape, sample, kind) {
  if (kind==='void') return voidDistance(shape,sample)
  const ratios = shape.map((n,i) => Math.abs(n-sample[i])/widths[kind][i])
  // Limit the worst feature as well as the combined deviation.
  return Math.max(Math.max(...ratios)/1.45, Math.hypot(...ratios)/2.1)
}

function eligible(kind,a,b,shape) {
  if (Math.min(a.size,b.size) < .54*Math.max(a.size,b.size)) return false
  if (kind === 'domain') {
    return a.raised.length && b.raised.length && !(a.cupped && b.cupped) &&
      shape[0] < 3 && shape[1] < 1.25 && shape[2] > 1.15
  }
  return a.cupped && b.cupped && shape[0] >= .42 && shape[0] <= 3.55
}

export function classifyPair(profile,a,b,aspect,standard) {
  if (!profile.domain && !profile.nova) return standard
  const shape = pairShape(a,b,aspect)
  const score = kind => profile[kind] ? difference(shape,profile[kind],kind) : Infinity
  const d = score('domain'), n = score('nova')
  // A near miss must not fall through to the competing generic classifier.
  if (Math.min(d,n) <= 1.18) {
    if (Math.abs(d-n) < .2 || Math.min(d,n)>1) return null
    const kind = d<n ? 'domain' : 'nova'
    return eligible(kind,a,b,shape) ? kind : null
  }
  return profile[standard] ? null : standard
}

function plausiblePinch(a) {
  return a && a.gap < .48 && a.thumb > .68 && a.middle > .67 && !a.open && !a.v
}
export function contactMatches(model,hand) {
  if (!model) return hand.gap < .32 && hand.middle > .79 && hand.thumb > .78 && !hand.open && !hand.v
  return plausiblePinch(hand) && hand.gap < Math.min(.48,model.shape[0]+.125) &&
    difference(snapShape(hand),model.shape,'snap') <= 1
}
export function snapRelease(model, pinch, hand, forward) {
  const gap = hand.gap - pinch.gap
  const curl = pinch.middle - hand.middle
  return gap >= model.delta*(forward ? .88 : 1) ||
    (model.curl > 0 && gap >= .13 && curl >= model.curl)
}

export function readProfile(raw) {
  const result = {}
  const vector = v => Array.isArray(v) && v.length === 6 && v.every(n => Number.isFinite(n) && n>=0 && n<10)
  for (const kind of ['domain','nova','void']) if (vector(raw?.[kind])) result[kind]=raw[kind]
  const s = raw?.snap
  if (vector(s?.shape) && Number.isFinite(s.delta) && s.delta >= .19 && s.delta <= .55 &&
      Number.isFinite(s.curl) && s.curl >= 0 && s.curl <= .5 &&
      Number.isFinite(s.window) && s.window >= 125 && s.window <= 225) {
    result.snap = { shape:s.shape, delta:s.delta, curl:s.curl, window:s.window }
  }
  return result
}

export class Capture {
  constructor(kind) {
    this.kind = kind
    this.records = []
    this.total = kind === 'snap' ? 3 : 2
    this.restart()
  }
  restart() {
    this.frames=[]
    this.armed=null
    this.release=null
  }
  status(message,fraction=0) {
    return { message, fraction:(this.records.length + fraction)/this.total, count:this.records.length }
  }
  reject(message) {
    this.restart()
    return this.status(message)
  }
  record(shape, motion={}) {
    this.restart()
    this.rest = true
    this.restHint = 'Hạ tay ra khỏi khung hình rồi lặp lại.'
    if (this.records.length && difference(shape,this.records[0].shape,this.kind) > 1) {
      this.restHint = 'Tư thế khác lần đầu. Hạ tay rồi lặp lại cùng góc tay.'
      return this.status(this.restHint)
    }
    this.records.push({shape,...motion})
    if (this.records.length < this.total) return this.status('Đã nhận. Hạ tay trước lần tiếp theo.')
    const template = center(this.records.map(r=>r.shape)).map(round)
    if (this.kind !== 'snap') this.result = template
    else {
      const mid = key => median(this.records.map(r=>r[key]))
      this.result = {
        shape:template,
        delta:round(Math.min(.55,Math.max(.19,.58*mid('gap')))),
        curl:mid('curl') > .23 ? round(Math.min(.46,Math.max(.18,.6*mid('curl')))) : 0,
        window:Math.min(225,Math.max(125,Math.round(mid('ms')+85)))
      }
    }
    return this.status('Đã đủ mẫu. Thử lại động tác để kiểm tra.')
  }
  update(hands,time,aspect,seal=null) {
    if (this.result) return this.status('Đã đủ mẫu')
    const snap = this.kind === 'snap'
    const v2 = this.kind === 'void'
    const single = snap || v2
    const visible = hands.map(h=>describe(h,aspect)).filter(Boolean)
    const [a,b]=visible
    if (time-this.last>160) { this.restart(); this.restSince=null }
    this.last=time
    if (this.rest) {
      const lowered = snap ? !b && !plausiblePinch(a) && !seal : visible.length===0 && !seal
      if (!lowered) this.restSince=null
      else this.restSince ??= time
      if (this.restSince == null || time-this.restSince < 240) return this.status(this.restHint)
      this.rest=false
      this.restSince=null
    }
    if (visible.length !== (single?1:2) || (single && seal))
      return this.reject(single ? 'Đưa một bàn tay vào khung hình.' : 'Cần thấy cả hai tay. Tách nhẹ hai cổ tay.')
    if (visible.some(h=>h.size < .057 || [0,4,8,12,16,20].some(i=>{
      const p=h.lm[i]
      return p.x<0 || p.y<0 || p.x>1 || p.y>1
    }))) return this.reject('Giữ trọn bàn tay trong hình, cách camera vừa phải.')
    if (snap && this.armed) return this.observeRelease(a,time)
    const shape=v2 ? captureVoid(a,aspect) : snap ? snapShape(a) : pairShape(a,b,aspect)
    if (!shape) return this.reject('Bắt chéo ngón trỏ và giữa, tách ngón cái, gập áp út và út.')
    if (v2 && this.frames.length && distance(a.center,this.frames[0].center,aspect)>.65*a.size)
      return this.reject('Giữ cổ tay yên khi kết ấn V2.')
    if (snap && !plausiblePinch(a)) return this.reject('Chạm ngón cái vào ngón giữa, hơi nghiêng bàn tay.')
    if (!single && !eligible(this.kind,a,b,shape)) return this.reject(this.kind==='domain' ?
      'Chụm hai đầu ngón trỏ hướng lên. Gập các ngón còn lại.' :
      'Khum hai bàn tay gần nhau, giữ các ngón hơi mở.')
    if (this.frames.length && difference(shape,this.frames[0].shape,this.kind)>.85)
      return this.reject('Giữ tay ổn định ở cùng một góc.')
    this.frames.push({shape,time,center:a.center})
    const fraction=Math.min(1,(time-this.frames[0].time)/(snap?135:720))
    if (fraction<1 || this.frames.length<(snap?3:8))
      return this.status('Giữ yên…',fraction*(snap ? .55 : .95))
    const template=center(this.frames.map(f=>f.shape))
    if (!snap) return this.record(template)
    this.armed={shape:template, time, size:a.size, center:a.center, aspect}
    return this.status('Búng ngay!',.6)
  }
  observeRelease(hand,time) {
    const p=this.armed
    if (distance(hand.center,p.center,p.aspect)>.85*p.size || Math.abs(hand.size/p.size-1)>.36)
      return this.reject('Giữ cổ tay yên khi búng. Thử lại.')
    const gap=hand.gap-p.shape[0], curl=p.shape[2]-hand.middle
    if (gap<.09 && curl<.15) {
      this.release=null
      p.time=time
      return this.status('Búng ngay!',.6)
    }
    const ms=time-p.time
    if (ms>240) return this.reject('Tách ngón nhanh hơn. Chạm lại để thử.')
    if (gap>.29 || (gap>.16 && curl>.27)) {
      if (this.release) return this.record(p.shape,this.release)
      this.release={gap,curl,ms}
    } else this.release=null
    return this.status('Đang đo cú búng…',.8)
  }
}
