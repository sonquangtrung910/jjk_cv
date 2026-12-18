// A separate canvas keeps the four energy currents alive between casts.
// Each strip is drawn inwards from its edge in coordinates based on the short side.
const { PI, sin, cos, min, max } = Math
const blend = (a, b, x) => a + (b - a) * x
const limit = x => min(1, max(0, x))
function noiseSeed() {
  let n = 586283
  return () => {
    n = Math.imul(n, 1664525) + 1013904223 | 0
    return (n >>> 0) / 4294967296
  }
}
const rnd = noiseSeed()
const waves = Float32Array.from({length:1024}, () => rnd() * 2 - 1)
function noise(x) {
  const i = Math.floor(x), f = x - i
  return blend(waves[i & 1023], waves[(i+1) & 1023], f * f * (3-2*f))
}
const sparks = Array.from({ length: 192 }, () => ({
  seed: rnd(), pos: rnd(), speed: .25 + rnd() * .35, scale: 1 + rnd() ** 3 * 4,
  length: 24 + rnd() ** 2 * 130
}))
const tones = ['#ff0d44','#c437fa','#425aff']
function paintStops(gradient, alpha) {
  tones.forEach((color,i) => gradient.addColorStop(i*.5, color + alpha))
  return gradient
}

function strip(c, side, length, t, energy, quality, reduced) {
  const horizontal = side < 2
  const sideColor = side === 2 ? tones[0] : tones[2]
  const phase = 15 * side + t * (side % 2 ? 1 : -1)
  const color = horizontal ? paintStops(c.createLinearGradient(0,0,length,0), 'ff') : sideColor
  const size = 1 + energy * .57
  const edge = x => 4 + 8 * (1 - sin(PI*x / length)) ** 2 +
    6 * (1 + noise(x*.013 + phase * .76)) + 4 * noise(x*.052 - phase) + 2 * noise(x*.11 + phase*2)

  c.globalCompositeOperation = 'lighter'
  c.strokeStyle = c.fillStyle = color
  c.lineJoin = 'round'
  // Uneven filaments curl around the rim, a few cresting inwards like flames.
  const stride = quality > .6 ? 4 : 7
  for (let j=0; j<3; j++) {
    c.beginPath()
    for (let x=0; x<length + stride; x+=stride) {
      const k = x*.013 + j*71 + phase * (j===1 ? -.65 : .46)
      const z = 1 + noise(k) + .35*noise(k*3-phase)
      const y = max(0,edge(x)*(.46 + j*.38) + (j * z*z*5 + 3)*size)
      const dx = -j * 7 * z*z
      c.lineTo(x+dx, y)
    }
    c.lineTo(length+5,-6)
    c.lineTo(-5,-6)
    c.closePath()
    c.globalAlpha = [.46,.23,.082][j]
    c.fill()
    c.globalAlpha = [.73,.45,.31][j]
    c.lineWidth = j===0 ? 2.2 : 1.35
    c.stroke()
  }

  // Sweeping forks of lightning are continuous in time, avoiding per-frame jitter.
  const a = length * (.5 + .51 * sin(t*.82 + side*3.8))
  c.beginPath()
  for (let x=0; x<=length; x+=stride) {
    const d = (x-a)/85
    const pulse = 38 / (1 + d*d)
    const k = x*.019 + phase * 1.1
    const y = (4 + pulse + 3 * noise(k * 4) + 2 * noise(k * 13 + phase)) * size
    c.lineTo(x, y)
    if (pulse > 18 && x % (stride*13) === 0) {
      for (let i=1; i<=6; i++) c.lineTo(x + i*6 + noise(i*17+phase)*8, y + i*4 + noise(x+i*7-phase)*7)
      c.moveTo(x,y)
    }
  }
  for (const [width,alpha] of [[14,.22],[5,.48],[1.25,.8]]) {
    c.lineWidth = width
    c.globalAlpha = alpha
    if (width<2) c.strokeStyle = '#ffd9ff'
    c.stroke()
  }

  if (reduced) return
  const count = Math.round(42 * quality)
  for (let i=0; i<count; i++) {
    const d = sparks[side*44+i]
    const u = (d.seed + t*d.speed) % 1
    const x = d.pos*length + 36*sin(phase + i)
    const y = (9 + d.length * u) * size
    c.globalAlpha = sin(u*PI)**2 * .92
    c.fillStyle = i%4 ? color : '#ffdffc'
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x+d.scale,y+d.scale*1.1)
    c.lineTo(x-d.scale*1.7,y-d.scale*2.35)
    c.lineTo(x-.34*d.scale,y-d.scale*1.55)
    c.fill()
  }
}

export class DomainAura {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.last = -Infinity
  }
  pulse(now) {
    this.pulseAt = now
    this.last = -Infinity
  }
  resize(width,height) {
    // The glow is intentionally soft, so a single capped buffer works on Retina.
    const k = min(1,1440/max(width,height))
    this.canvas.width = Math.round(width*k)
    this.canvas.height = Math.round(height*k)
    this.last = -Infinity
  }
  draw(now,quality,reduced) {
    if (now - this.last < (reduced ? Infinity : quality > .5 ? 32 : 48) && this.reduced === reduced && Number.isFinite(this.last)) return
    this.last = now
    this.reduced = reduced
    const t = reduced ? 0 : now/1000
    const energy = reduced ? 0 : Math.exp(-max(0, now - this.pulseAt) / 490)
    const c = this.ctx
    const {width,height} = this.canvas
    const k = min(width,height)/1000, w=width/k, h=height/k
    c.clearRect(0,0,width,height)
    const sides = [[1,0,0,1,0,0], [1,0,0,-1,0,h], [0,1,1,0,0,0], [0,1,-1,0,w,0]]
    for (const [side, matrix] of sides.entries()) {
      c.save()
      c.setTransform(...matrix.map(x=>x*k))
      strip(c,side,side < 2 ? w : h,t,energy,quality,reduced)
      c.restore()
    }
  }
}
