// Blue domain. Depth order: distant clouds and stars, gravitational lens,
// foreground stars, segmented camera subject (app), then the border and shock wave.
const { min, max, sin, cos, PI, abs, floor, sqrt, exp, atan2 } = Math
const TAU = PI*2
const bound = x => min(1,max(0,x))
const ease = x => x*x*(3-2*x)
const ramp = (a,b,x) => ease(bound((x-a)/(b-a)))
const sq = x => x*x
const peak = x => 1/(1+x*x)
function random(seed) {
  return () => {
    seed ^= seed<<13
    seed ^= seed>>>17
    seed ^= seed<<5
    return (seed>>>0)/4294967296
  }
}

const rand = random(51094)
const field = Float32Array.from({length:65536},()=>rand()*2-1)
function noise(x,y) {
  const i = floor(x), j = floor(y), a = i & 255, b = (i+1) & 255
  const c = (j & 255)<<8, d = ((j+1) & 255)<<8
  const f = ease(x-i), g = ease(y-j)
  const left = field[c+a] + f*(field[c+b]-field[c+a])
  return left + g*(field[d+a]+f*(field[d+b]-field[d+a])-left)
}
function cloud(x,y) {
  let n = 0, power = .63
  for (let i=0; i<6; i++) {
    n += power*noise(x,y)
    const u = x*1.65 - y*1.33
    y = x*1.33 + y*1.65
    x = u
    power *= .56
  }
  return n
}

// Paint warped cloud filaments in a luminous arch around the subject.
// The two textures are generated once, never sampled pixel-by-pixel at run time.
function nebula(out,i,u,v) {
  const x = u*6.2, y = v*3.8
  const warp = cloud(x+15,y-4)
  const bend = cloud(1.5*x+37,1.9*y+3)
  const p = x+.54*bend, q = y+.52*warp
  const wave = cloud(p*2+41,q*3)
  const grit = cloud(p*7,q*8+wave)
  const filaments = cloud(p*17,q*21)
  const height = v + .085*warp + .065*wave
  const arc = .09 + sq(u-.55)*2.14
  const arc2 = .32 + u*.47 + .14*sin(4*u)
  const arc3 = .74 - .66*u
  const density = .11 + .64*peak((height-arc)/.15) + .42*peak((height-arc2)/.085) + .54*peak((height-arc3)/.18)
  const knot = .49 + .55*wave + .24*grit + .13*filaments
  const line = peak((wave + .21*bend - .28 + .09*grit)/.047)
  const dust = density * max(0,knot+.28*line) * (.9 + .19*bend)
  const light = dust*dust
  const core = light*light
  const purple = peak((v-.68+.5*u+warp*.08)/.17)
  const aqua = bound(.9 - purple + .5*bend)
  const haze = peak((v-arc)/.26)
  out[i] = 2 + 4*haze + (14 + purple*36)*dust + (24 + purple*48)*light + 42*core
  out[i+1] = 5 + 10*haze + (29+12*aqua)*dust + (68+78*aqua)*light + 80*core
  out[i+2] = 18 + 30*haze + 150*dust + 218*light
  out[i+3] = 255
}

// Units in shadow radii. A foreshortened near disk crosses the shadow;
// light from the far half bends around both sides as nested bright arcs.
function lens(out,i,u,v) {
  const x = 10*(u-.5), y = 5.6*(v-.5)
  const r = sqrt(x*x+y*y), d = r-1
  const falloff = ramp(5,3,abs(x))*ramp(2.8,1.6,abs(y))
  if (!falloff) return
  const angle = atan2(y,x)
  const edge = ramp(.95,1.01,r)
  const light = 1-.35*x/(1+r)
  const curve = sqrt(x*x+sq(y/.227))
  const behind = ramp(.045,-.04,y)
  const halo = edge*peak(d/.46)
  const photon = peak(d/.012)*1.3+peak(d/.048)*.67
  const arc = peak((d-.16)/.17) * edge
  const bands = noise(angle*4,38*d) + .43*noise(x*3,94*d)
  const plasma = arc*(.56+.30*bands+.20*noise(x*5,y*4))*(behind+.16)
  const near = ramp(1.25,1.56,curve)*ramp(4.38,1.65,curve)*(1-behind)
  const scratch = noise(6*angle+curve*2,curve*23)+.38*noise(x*12,curve*65)
  const disk = near*(.71+.31*scratch+.17*noise(x*13,y*34)+.17*noise(x*1.5,curve*5))
  const rays = (peak(y/.03)*.56+peak(y/.16)*.31)*ramp(.82,1.3,r)
  const shine = light*(photon + .95*plasma + disk + rays)
  const blue = (peak(d/.88)*.6*edge+halo*.49+peak(y/.39)*ramp(.7,1.6,r)*.35)*light
  const value = shine + blue
  const alpha = bound(1-ramp(1.02,1.35,r)+value*1.65)
  const hot = shine*shine
  const faint = 1/max(.02,alpha)
  out[i] = 1+faint*(10*value+92*hot)
  out[i+1] = 2+faint*(46*blue+191*shine+71*hot)
  out[i+2] = 8+faint*(175*blue+340*shine)
  out[i+3] = 255*alpha*falloff
}

function surface(w,h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

// Keep camera startup responsive even without requestIdleCallback.
function bake(w,h,paint) {
  const canvas = surface(w,h)
  const c = canvas.getContext('2d')
  const data = c.createImageData(w,h)
  const job = {canvas,ready:false}
  let y = 0
  function chunk() {
    const until = performance.now()+5
    do {
      for (let x=0;x<w;x++) paint(data.data,(y*w+x)*4,(x+.5)/w,(y+.5)/h)
      y++
    } while (y<h && performance.now()<until)
    if (y<h) setTimeout(chunk,0)
    else {
      c.putImageData(data,0,0)
      job.ready = true
    }
  }
  setTimeout(chunk,0)
  return job
}

function glow(c,x,y,r,color,alpha) {
  const grad = c.createRadialGradient(x,y,0,x,y,r)
  grad.addColorStop(0,color)
  grad.addColorStop(.24,color+'78')
  grad.addColorStop(1,color+'00')
  c.globalAlpha = bound(alpha)
  c.fillStyle = grad
  c.fillRect(x-r,y-r,2*r,2*r)
}

function glint(c,x,y,r,alpha) {
  c.save()
  c.translate(x,y)
  c.globalCompositeOperation = 'lighter'
  glow(c,0,0,2.8*r,'#338eff',alpha*.45)
  glow(c,0,0,r*.62,'#c9ffff',alpha)
  c.globalAlpha = bound(alpha)
  c.scale(r,r)
  c.fillStyle = '#fff'
  c.beginPath()
  c.moveTo(-1.6,0)
  c.lineTo(-.095,-.07)
  c.lineTo(0,-1)
  c.lineTo(.095,-.07)
  c.lineTo(1.6,0)
  c.lineTo(.095,.07)
  c.lineTo(0,1)
  c.lineTo(-.095,.07)
  c.fill()
  c.restore()
}

function starDust() {
  const stars = surface(1600,960), c = stars.getContext('2d')
  const rng = random(186)
  for (let i=0;i<14500;i++) {
    const u = rng()
    const v = i<6000 ? rng() : .09 + sq(u-.55)*2.14 + (rng()+rng()+rng()-1.5)*.31
    const x = u*1600, y = v*960
    const d = .53+1.65*rng()**7
    c.globalAlpha = (.2+.8*rng())*bound(d*.8)
    c.fillStyle = i%3 ? '#defdff' : '#6fbbff'
    c.fillRect(x,y,d,d)
    if (d>2.12 && i%3===0) glow(c,x+1,y+1,8,'#5bbcff',.55)
  }
  return stars
}

const stars = Array.from({length:325},()=>({
  phase:rand(), angle:rand()*TAU, z:rand(), speed:.34+.66*rand(), size:.4+rand()**4*2.4
}))
let textures
function sky(c,w,h,t,intro,power,quality) {
  const k = min(w,h), zoom = 1+.1*intro+.004*power
  const drift = .012*sin(t*.068), sway = .012*cos(t*.12)
  c.save()
  c.globalCompositeOperation = 'source-over'
  if (textures.sky.ready) {
    c.drawImage(textures.sky.canvas,w*(drift-.024),h*(sway-.024),w*1.048,h*1.048)
  } else {
    c.fillStyle='#040822'
    c.fillRect(0,0,w,h)
    glow(c,w*.8,h*.28,k*.67,'#0065ca',.65)
    glow(c,w*.2,h*.38,k*.75,'#2938dc',.45)
  }
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = .92
  const size = (1.08+.14*intro)/zoom
  c.drawImage(textures.stars,w*(.5-.5*size-drift*1.8),h*(.5-.5*size-sway*1.8),w*size,h*size)

  // Offset the lens so the shadow and the disk stay visible beside a face.
  const radius = k*(w>h ? .14 : .119)*zoom
  const x = w*(w>h ? .77 : .73)+k*.008*sin(t*.25)
  const y = h*(w>h ? .345 : .28)+k*.007*cos(t*.27)
  c.save()
  c.translate(x,y)
  c.rotate(-.215+.026*sin(t*.21))
  c.scale(radius,radius)
  glow(c,0,0,2.9,'#117dff',.56+power*.22)
  if (textures.lens.ready) {
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    c.drawImage(textures.lens.canvas,-5,-2.8,10,5.6)
    c.globalCompositeOperation = 'lighter'
    for (let i=0;i<32;i++) {
      const p = stars[i], r = 1.3 + 2.65*p.phase
      const a = p.angle + t*(.85+1.8*p.speed)/r
      if (sin(a)<0 && abs(cos(a))*r<1.12) continue
      c.beginPath()
      c.ellipse(0,0,r,r*.225,0,a,a+.08+.6*p.z)
      c.lineWidth = .005+.009*p.speed
      c.strokeStyle = '#affbff'
      c.globalAlpha = .13+.15*p.speed
      c.stroke()
    }
    glint(c,-1.12,.03,.24+.045*sin(2.1*t),.95)
  }
  c.restore()

  const count = floor(125+quality*190)
  for (let i=0;i<count;i++) {
    const p = stars[i]
    const u = (p.z+t*.041*p.speed)%1
    const r = (.06+u*u*.69)*zoom
    const sx = w*(.5+cos(p.angle)*r)+k*.035*sin(t*.13+p.phase*3)
    const sy = h*(.5+sin(p.angle)*r)+k*.035*cos(t*.16+p.phase*3)
    const alpha = min(1,u*4,(1-u)*6)*(.69+.31*sin(t*2*p.speed+p.angle))
    const d = p.size*(.62+u)*k/830
    if (i<30) glint(c,sx,sy,d*4.7+2.5,alpha)
    else {
      c.fillStyle = i%3 ? '#cbfaff' : '#69aeff'
      c.globalAlpha = alpha
      c.fillRect(sx,sy,d,d)
    }
  }
  c.restore()
}

// Draw each side in coordinates where +y points inwards.
function rim(c,length,t,side,power,reduced) {
  const time = side*4.3 + t*(side%2 ? -.7 : .7)
  const base = 10 + power*14
  const depth = 56 + power*34
  const wash = c.createLinearGradient(0,0,0,depth)
  wash.addColorStop(0,'#09cfff')
  wash.addColorStop(.12,'#0793ffbd')
  wash.addColorStop(.46,'#1250ff46')
  wash.addColorStop(1,'#0724ff00')
  c.globalAlpha = .8
  c.fillStyle = wash
  c.fillRect(0,0,length,depth)
  c.lineJoin = 'round'
  const node = length*(.5+.45*sin(time*.63))
  const slope = .019
  for (let j=0;j<3;j++) {
    c.beginPath()
    for (let x=0;x<length+8;x+=7) {
      const u = x*slope
      const pulse = peak((x-node)/75)
      const crest = (1+sin(u*.74 + 1.7*time + sin(u*.45-time)))*.5
      const wave = sq(1+noise(u*.47+time,side+j*1.54))
      const flicker = noise(u*2.4-time,2.8+time)*2
      const y = 2 + base*(.21+crest*.6+.5*pulse)*(1+j*.6) + wave*2.5*j + flicker*(1+j*.35)
      c.lineTo(x,y)
    }
    c.strokeStyle = j===0?'#aeffff':'#159aff'
    c.lineWidth = j===0?1.55:1.1
    c.globalAlpha = j===0?.74:.61
    c.stroke()
    c.lineTo(length,-2)
    c.lineTo(0,-2)
    c.closePath()
    c.globalAlpha = j===0?.22:.12
    c.fillStyle = j===0?'#43eaff':'#0954ff'
    c.fill()
  }
  glint(c,node,base,19+power*21,.66)
  if (reduced) return
  for (let i=0;i<27;i++) {
    const p = stars[i+side*30]
    const a = (t*p.speed*.32+p.z)%1
    const x = p.phase*length+sin(t+p.angle)*22
    const y = 7+(57+power*42)*a*a
    c.fillStyle = '#9aefff'
    c.globalAlpha = sin(PI*a)*.85
    c.fillRect(x,y,p.size,p.size*1.7)
  }
}

function border(c,w,h,t,power,reduced) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i=0;i<4;i++) {
    rim(c,i%2?h:w,t,i,power,reduced)
    c.translate(i%2?h:w,0)
    c.rotate(PI*.5)
  }
  c.restore()
}

// The origin briefly contracts before releasing a wave of stretched stars.
// Its center is transparent, so the tracked hand remains visible at activation.
function shock(c,w,h,t,quality) {
  if (t>=2.7 || t<0) return
  const r = sqrt(w*w+h*h)*.55
  const launch = ramp(.24,.67,t), fade = 1-ramp(.73,2.65,t)
  const speed = launch*fade
  const blast = peak((t-.56)/.24)
  c.save()
  c.translate(w*.5,h*.46)
  c.globalCompositeOperation = 'lighter'
  for (let i=0;i<150*quality+48;i++) {
    const p = stars[i], a = p.angle
    const s = (p.z-.32*ramp(0,.3,t)+2.4*max(0,t-.3)*p.speed+1)%1
    const d = r*(.11 + sq(s)*.95)
    const line = (18+speed*290)*p.speed*s
    const ax = cos(a), ay = sin(a)
    c.beginPath()
    c.moveTo(ax*d,ay*d)
    c.lineTo(ax*(d+line),ay*(d+line))
    c.lineWidth = p.size*(.45+speed*1.4)
    c.strokeStyle = i%4?'#419dff':'#d0ffff'
    c.globalAlpha = bound(sin(PI*s)*(.45+speed*.47)*fade)
    c.stroke()
  }
  const contraction = 340-183*ramp(0,.36,t)
  for (let i=0;i<3;i++) {
    const wave = 1-(1-bound((t-.33-i*.13)/1.5))**3
    const radius = contraction+i*12+r*wave
    if(radius>r) continue
    const alpha = (1-wave)*(.55+.45*blast)
    c.beginPath()
    c.arc(0,0,radius,0,TAU)
    c.lineWidth = 11+i*4
    c.globalAlpha = alpha*.38
    c.strokeStyle = '#005fff'
    c.stroke()
    c.lineWidth = i?1.5:4
    c.globalAlpha = alpha
    c.strokeStyle = '#98fcff'
    c.stroke()
  }
  c.scale(1,.06)
  glow(c,0,0,w*.74,'#53daff',.87*blast)
  c.restore()
}

// Delay the distant reveal until the first shock wave catches up. The
// composited camera subject is outside this layer and remains unaffected.
function aperture(c,w,h,t) {
  const r = sqrt(w*w+h*h)*.55
  const progress = 1-(1-bound((t-.33)/1.5))**3
  const wave = min(w,h)*(.34-.183*ramp(0,.36,t))+r*progress
  const grad = c.createRadialGradient(0,0,wave*.71,0,0,wave*1.27)
  grad.addColorStop(0,'#016aff00')
  grad.addColorStop(.42,'#087cff7a')
  grad.addColorStop(.51,'#6cf8ffba')
  grad.addColorStop(.57,'#0463edb3')
  grad.addColorStop(1,'#010214ee')
  c.save()
  c.translate(w*.5,h*.46)
  c.globalAlpha = 1-ramp(.62,1.25,t)
  c.fillStyle = grad
  c.fillRect(-w*.5,-h*.46,w,h)
  c.restore()
}

export class Cosmos {
  constructor(backgroundCanvas,foregroundCanvas) {
    this.back = backgroundCanvas.getContext('2d')
    this.front = foregroundCanvas.getContext('2d')
    this.active = false
    this.last = -Infinity
    textures ??= {sky:bake(768,448,nebula),lens:bake(1050,588,lens),stars:starDust()}
  }
  resize(width,height) {
    const scale = min(1,1600/max(width,height))
    for (const ctx of [this.back,this.front]) {
      ctx.canvas.width = max(1,Math.round(width*scale))
      ctx.canvas.height = max(1,Math.round(height*scale))
    }
    this.last = -Infinity
  }
  activate(now) {
    this.active = true
    this.start = now
    this.pulse(now)
  }
  pulse(now) {
    this.hit = now
    this.last = -Infinity
  }
  draw(now,quality=1,reduced=false) {
    if (!this.active) return
    const age = (now-this.start)/1000
    const ready = textures.sky.ready && textures.lens.ready
    // The slower background can run independently of the live hand tracking.
    const interval = reduced && ready ? Infinity : age<2.7 && quality>.5 ? 15 : quality>.5?31:46
    if (this.reduced===reduced && this.ready===ready && Number.isFinite(this.last) && now-this.last<interval) return
    this.last = now
    this.reduced = reduced
    this.ready = ready
    const t = reduced ? 0 : age
    const power = reduced ? 0 : exp(-max(0,now-this.hit)/540)
    const intro = reduced ? 0 : 1-ramp(.3,1.8,t)
    const {width,height} = this.back.canvas
    sky(this.back,width,height,t,intro,power,quality)
    if (!reduced && t<1.25) aperture(this.back,width,height,t)
    const c = this.front
    c.clearRect(0,0,width,height)
    const k = min(width,height)/1000
    const w = width/k, h = height/k
    c.save()
    c.scale(k,k)
    border(c,w,h,t,power,reduced)
    if (!reduced) shock(c,w,h,t,quality)
    c.restore()
  }
  reset() {
    this.active = false
    this.last = -Infinity
    for (const ctx of [this.back,this.front]) ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  }
}
