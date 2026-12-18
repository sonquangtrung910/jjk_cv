// Nhật Thực. The emitter stays at the hand midpoint. The widening column
// projects through the near plane before the impact reaches the whole lens.
const { PI, sin, cos, min, max, hypot } = Math
const tau = 2 * PI
const clamp = n => min(1, max(0, n))
function ease(a, b, n) {
  const k = clamp((n - a) / (b - a))
  return k*k*(3 - 2*k)
}
const sun = {
  shade: '#140612', hot: '#fffde7', light: '#ffda54', rim: '#ff8b10',
  flame: '#ff4506', veil: '#100511', boost: false,
  interior: '#320b0e', band: '#b23a02', flash: '#fff4cb'
}
const voidSun = {
  shade: '#04000d', hot: '#fff0ff', light: '#b366ff', rim: '#7419f2',
  flame: '#ff0137', veil: '#080017', boost: true,
  interior: '#14002c', band: '#661456', flash: '#ffd8fd'
}
const quasar = {
  shade: '#020a20', hot: '#f2ffff', light: '#67eaff', rim: '#044cff',
  flame: '#0094ff', veil: '#000e32', boost: true,
  interior: '#001644', band: '#0060c8', flash: '#d7f7ff'
}
// Repeatable streamlines, with continuous motion between frames.
let seed = 37123
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
const dust = Array.from({length: 240}, () => ({
  a: rnd()*tau, phase: rnd(), v: .4 + rnd(), r: rnd(), size: rnd()**3
}))

function line(c, color, width, alpha = 1) {
  const a = c.globalAlpha
  c.globalAlpha *= alpha
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
  c.globalAlpha = a
}
function trace(c, col, width) {
  line(c, col.rim, width*5, .26)
  line(c, col.light, width*2, .65)
  line(c, col.hot, width)
}
function halo(c, color, radius, alpha, flatten = 1) {
  if (radius <= 0 || alpha <= 0) return
  c.save()
  c.scale(1, flatten)
  c.globalAlpha *= alpha
  const g = c.createRadialGradient(0,0,0,0,0,radius)
  g.addColorStop(0,color)
  g.addColorStop(.22,color+'86')
  g.addColorStop(.58,color+'28')
  g.addColorStop(1,color+'00')
  c.fillStyle = g
  c.fillRect(-radius,-radius,radius*2,radius*2)
  c.restore()
}

// The same polar field pulls sparks inward during charge and tears them
// outward on emission. Each particle follows a spiral rather than sliding.
function stream(c, col, clock, count, radius, outward) {
  const a0 = c.globalAlpha
  for (let i=0; i<count; i++) {
    const d = dust[i]
    const u = (d.phase + clock * d.v * (outward ? 1.52 : .63)) % 1
    const r = outward ? .12 + u*u : .19 + (1-u)**2
    const ang = d.a + (outward ? sin(d.a)*.04 : 1.3*u + clock*.23)
    const dx = cos(ang), dy = sin(ang)
    const x = dx*radius*r, y = dy*radius*r
    const len = (3 + d.size * radius * (outward ? .42 : .14)) * (outward ? -u : 1)
    const w = .6 + d.size*(outward ? 5 : 3)
    c.globalAlpha = a0 * sin(PI*u)
    c.fillStyle = i%4 === 0 ? col.flame : i%2 ? col.hot : col.light
    c.beginPath()
    c.moveTo(x - dy*w,y + dx*w)
    c.lineTo(x + dy*w,y - dx*w)
    c.lineTo(x + dx*len + (outward ? 0 : dy*len*.52),y + dy*len - (outward ? 0 : dx*len*.52))
    c.fill()
  }
  c.globalAlpha = a0
}

// Opposed polar jets are perpendicular to the tilted accretion disk.
// Several accelerating knots catch the light before dispersing at the tips.
function polarJets(c, time, q) {
  c.save()
  c.rotate(-.25 + .13 * sin(time))
  const length = 316 + 28 * sin(time * 2.7)
  halo(c, quasar.rim, 71, 1, length / 51)
  halo(c, quasar.light, 16, .96, length / 15)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(1, side)
    c.beginPath()
    for (let i = 0; i < q * 27; i++) {
      const d = dust[i]
      const u = (d.phase + time * d.v) % 1
      const y = 83 + (length - 83) * u * u
      const x = (d.r - .5) * (12 + 43 * u * u)
      c.moveTo(x * .82, y - 10 - 50 * u * d.size)
      c.lineTo(x, y)
    }
    line(c, quasar.light, 3.2, .48)
    line(c, quasar.hot, .95, .9)
    const u = (time * .85 + .17 * side + 1) % 1
    const y = 96 + u * u * (length - 96)
    c.translate(0, y)
    halo(c, quasar.light, 73, sin(PI * u), .22)
    halo(c, quasar.hot, 122, sin(PI * u), .031)
    c.restore()
  }
  c.restore()
}

function core(c, col, time, q, scale) {
  if (scale < .01) return
  c.save()
  c.scale(scale,scale)
  c.globalCompositeOperation = 'lighter'
  halo(c,col.rim,376,.83)
  stream(c,col,time,160*q,510,false)
  if (col === quasar) polarJets(c, time, q)
  // Corona threads lift off the limb and fold back into the magnetic field.
  c.beginPath()
  for (let i=0; i<70+95*q; i++) {
    const d = dust[i]
    const a = d.a + time*.46
    const b = a + .13 + d.r*.46
    const r = 113 + d.size*(52 + 32*sin(time*d.v*5 + d.a))
    c.moveTo(92*cos(a),92*sin(a))
    c.quadraticCurveTo(r*cos(a),r*sin(a),97*cos(b),97*sin(b))
  }
  line(c,col.flame,5,.44)
  line(c,col.light,1.3,.58)
  // A jagged ring of plasma surrounds the opaque eclipse.
  for (let i=0; i<3; i++) {
    c.beginPath()
    for (let j=0; j<=128; j++) {
      const a = j*tau/128
      const r = 104 + 6*sin(9*a+time*4+i) + 3*cos(29*a-time*6+i*3) + 3*sin(50*a+time*4)
      c.lineTo(r*cos(a),r*sin(a))
    }
    line(c,i===1 ? col.flame : col.rim,10,.55)
    line(c,col.light,2.4)
  }
  c.globalCompositeOperation = 'source-over'
  const shade = c.createRadialGradient(-8,7,40,0,0,101)
  shade.addColorStop(0,col.shade)
  shade.addColorStop(.62,col.interior)
  shade.addColorStop(.9,col.band)
  shade.addColorStop(1,col.hot)
  c.beginPath()
  c.arc(0,0,100,0,tau)
  c.fillStyle = shade
  c.fill()
  c.globalCompositeOperation = 'lighter'
  trace(c,col,3.4)
  // Lensed accretion disk: foreground arcs cross the dark core.
  c.rotate(-.25 + .13*sin(time))
  for (let i=0; i<8; i++) {
    const r = 135 + 13*i + 7*sin(time*3+i)
    c.beginPath()
    c.ellipse(0,0,r,r*(.12+.02*sin(time+i)),0,-.62,PI+.62)
    line(c,i<3 ? col.hot : col.light,i===0 ? 4.5 : 1.5,.86-i*.06)
  }
  halo(c,col.rim,346,.72,.106)
  halo(c,col.hot,421,1,.024)
  c.translate(96,-20)
  halo(c,col.light,112,1)
  halo(c,col.hot,118,1,.08)
  halo(c,col.hot,92,1, .43)
  c.restore()
}

// Draw in beam-local coordinates. u is distance from the emitter in
// screen space. The logarithmic twist and growing pitch imply depth.
function column(c,col,time,q,length,reach,power,reduced) {
  const thick = power * (col.boost ? 1.26 : 1)
  const radius = u => thick*(36 + u*196)
  const end = length*reach
  const rate = time * 8
  const a0 = c.globalAlpha
  c.globalCompositeOperation = 'source-over'
  // Volumetric sheaths, then a sharply inked spine.
  const layers = col === quasar
    ? [[2.55,col.rim,.17],[2.09,col.flame,.23],[1.61,col.shade,.92],[1.37,col.rim,.98],
       [1.21,col.hot,.93],[1.1,col.light,.91],[.95,col.flame,1],[.81,col.rim,1],[.58,col.shade,.75],
       [.3,col.flame,1],[.25,col.light,1],[.19,col.hot,1]]
    : col.boost
    ? [[2.4,col.rim,.16],[1.96,col.flame,.18],[1.53,col.shade,.84],[1.33,col.rim,.93],
       [1.22,col.light,.94],[1.08,col.hot,1],[.98,col.flame,1],[.86,col.shade,1],[.38,col.rim,.48],[.09,col.hot,1]]
    : [[2.7,col.flame,.08],[2.2,col.flame,.16],[1.7,col.rim,.3],[1.37,col.flame,.68],
       [1.14,col.rim,.96],[.91,col.light,1],[.66,col.hot,1],[.48,'#ffffff',1]]
  const steps = reduced ? 2 : 60
  const noise = (u,side) => .09*sin(45*u-3*rate+side)+.07*sin(17*u-rate+2*side)+
    .06*sin(133*u-4*rate+side*4)+.025*sin(577*u+side*3-rate)
  for (const [width, color, alpha] of layers) {
    const r1=radius(reach)*width
    c.globalAlpha=a0*alpha
    c.fillStyle=color
    c.beginPath()
    for (const side of [-1,1]) {
      if (side===1) c.ellipse(end,0,r1*.52,r1,0,-PI/2,PI/2)
      for (let j=0; j<=steps; j++) {
        const u=reach*(side<0 ? j : steps-j)/steps
        const dv = reduced ? 0 : noise(u,side*width)
        c.lineTo(u*length,side*radius(u)*width*(1+dv))
      }
    }
    c.closePath()
    c.fill()
  }
  c.globalAlpha=a0
  c.globalCompositeOperation='lighter'
  for (let i=0;i<4;i++) {
    // Rotating helices with the rear half occluded by the column.
    const turn = rate + i*PI/2
    c.beginPath()
    let visible=false
    for (let j=0;j<=84;j++) {
      const u=reach*j/84, ang=turn-8*Math.log(1+6*u)
      const r=radius(u)*(i%2 ? 1.54 : 1.87)
      const x=u*length+r*.19*cos(ang), y=r*sin(ang)
      if (cos(ang)<-.54) visible=false
      else if (!visible) { c.moveTo(x,y); visible=true }
      else c.lineTo(x,y)
    }
    line(c,col.rim,14,.43)
    line(c,i%2 ? col.flame : col.light,7,.83)
    line(c,col.hot,1.8)
  }
  // Broken lines moving down the stream.
  for (const side of [-1,1]) {
    c.beginPath()
    for (let i=0; i<q*115; i++) {
      const d=dust[i]
      const u=(d.phase+time*d.v*1.75)%1
      if (u>=reach) continue
      const v=max(0,u-.35*d.r)
      const s=side*(.46+d.size*1.16)
      c.moveTo(v*length,s*radius(v))
      c.lineTo(u*length,(s+.08*sin(rate+d.a))*radius(u))
    }
    line(c,col.light,4,.16)
    line(c,col.hot,1.25,.64)
    // In the domain, a fractured arc runs beside each edge.
    if (col.boost) {
      for (const offset of [1.56,.47]) {
        c.beginPath()
        for (let i=0; i<=55; i++) {
          const u=reach*i/55, d=dust[i+12]
          const y=radius(u)*side*(offset+.18*sin(d.a+rate)+.41*cos(18*u-rate*.51+side))
          c.lineTo(u*length,y)
        }
        line(c,col.flame,24,.25)
        line(c,col.flame,8)
        line(c,col.hot,1.8,.96)
      }
    }
  }
  if (!reduced) {
    for (let i=0; i<4; i++) {
      const u=((time*1.3+i/4)%1)**1.4
      if (u>reach) continue
      const r=radius(u)*(1.44+u*.69)
      c.globalAlpha=a0*sin(u*PI)
      c.beginPath()
      c.ellipse(length*u,0,r*.33,r,0,0,tau)
      trace(c,col,1+u*4)
    }
  }
  c.globalAlpha=a0
  if (reach<1) {
    c.translate(end,0)
    halo(c,col.light,2.8*radius(reach),1)
    halo(c,col.hot,2*radius(reach),1,1.46)
  }
}

export function drawNova(c,w,h,t,p,q,reduced,firing,boosted,phase=0,blue=false) {
  const col=blue ? quasar : boosted ? voidSun : sun
  const x=max(55,min(w-55,p.x*w)), y=max(55,min(h-55,p.y*h))
  const clock=(firing ? phase+t : t)*(reduced ? .18 : 1)
  const size=(boosted ? 1.25 : 1) * (1+.034*sin(clock*5))
  const gain=firing ? 1 : ease(0,.37,t)
  const beam=firing ? ease(.08,.33,t)*ease(1.82,1.42,t) : 0
  const fade=firing ? ease(2.3,1.63,t) : 1
  if (!fade || !gain) return
  c.save()
  c.globalAlpha*=fade
  c.fillStyle=col.veil
  c.globalAlpha*=gain*(boosted ? .35+.35*beam : .15+.38*beam)
  c.fillRect(0,0,w,h)
  c.restore()
  c.save()
  c.translate(x,y)
  c.globalAlpha*=fade
  const collapse=firing ? ease(0,.125,t)*ease(.31,.125,t) : 0
  if (firing && !reduced) {
    c.save()
    c.globalCompositeOperation='lighter'
    c.globalAlpha*=beam*.78
    stream(c,col,clock,235*q,hypot(w,h)*.6,true)
    c.restore()
  }
  c.save()
  c.globalAlpha*=gain*(firing ? ease(1.87,1.48,t) : 1)
  core(c,col,clock,q,size*(reduced ? 1 : .14+.86*gain)*(1-.36*collapse))
  c.restore()
  if (beam>.001) {
    c.save()
    // Steer toward the far upper corner, including when the hands meet
    // dead centre. This leaves the source and a long foreshortened shaft visible.
    const dx=x<=w*.5 ? w-x : -x, dy=y<h*.29 ? h*.81-y : h*.12-y
    const len=hypot(dx,dy)*1.28
    c.rotate(Math.atan2(dy,dx))
    c.globalAlpha*=ease(.08,.18,t)*ease(1.82,1.6,t)
    const reach=reduced ? 1 : ease(.08,.58,t)
    c.save()
    column(c,col,clock,q,len,reach,beam*(1+.32*ease(1.24,1.57,t)),reduced)
    c.restore()
    c.globalCompositeOperation='lighter'
    halo(c,col.flame,410,beam)
    halo(c,col.hot,185,beam)
    halo(c,col.hot,530,beam,.046)
    c.restore()
  }
  c.restore()
  if (!firing || t<1.31) return
  const impact=ease(1.31,1.64,t)*ease(2.26,1.64,t)
  c.save()
  c.globalCompositeOperation='lighter'
  c.globalAlpha*=impact*(reduced ? .11 : 1)
  c.fillStyle=col.flash
  c.fillRect(0,0,w,h)
  c.translate(w*.5,h*.5)
  halo(c,col.light,hypot(w,h)*.91,1)
  c.restore()
  if (reduced || t<1.64) return
  c.save()
  c.translate(w*.5,h*.5)
  c.globalCompositeOperation='lighter'
  const u=clamp((t-1.64)/.66)
  c.globalAlpha*=sin(PI*u)
  stream(c,col,u*.55,182*q,hypot(w,h)*.53,true)
  c.beginPath()
  c.arc(0,0,hypot(w,h)*.59*(1-(1-u)**2),0,tau)
  trace(c,col,6*(1-u)+.4)
  c.restore()
}
