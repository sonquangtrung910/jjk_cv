import { drawNova } from './nova.mjs'

// VFX pass. All distances use a 1000-unit short edge so the same geometry
// survives DPI and quality changes. All clocks are in seconds after entry.
export const durations = Object.freeze({ domain: 6200, summon: Infinity, fire: 1550, shield: 3500, nova: Infinity, beam: 2300 })
const { PI, sin, cos, hypot, abs, min, max, pow, floor, exp } = Math
const TAU = PI * 2
const clamp = (n, a = 0, b = 1) => min(b, max(a, n))
const mix = (a, b, f) => a + (b - a) * f
const smooth = (a, b, n) => {
  const x = clamp((n - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const out = x => 1 - (1 - clamp(x)) ** 3
const pointOrCenter = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : { x: .5, y: .5 }
const red = ['#ec003a', '#ff2a43', '#ffb897']
const blue = ['#1747f9', '#00a4ff', '#a3ffff']
const jade = ['#00acac', '#02edd9', '#c2fff2']
const crimson = ['#840010', '#f31032', '#ffd0a7']
const indigo = ['#251390', '#6550fd', '#b9b4ff']
const frost = ['#003994', '#00becc', '#91fff3']
const amethyst = ['#420091', '#a422ff', '#f3b4ff']
const violet = ['#6624ff', '#bc6aff', '#ffcaff']
const cobalt = ['#0013a0', '#1464ff', '#a1e7ff']
const polar = ['#0058ef', '#13d6ff', '#e6ffff']

// Keep the blue domain's energy and the dark outline on separate ramps.
// A global hue adjustment would recolour flashes and flatten the black core.
const lightning = {
  orbit: [crimson, amethyst], halo:'#080014', tint:'#180618d9', edge:'#100014',
  bolts: ['#f70020','#ff1539','#ffd4cf','#100011'],
  pupil: ['#0b0014','#04000b','#2c000c','#bb001f','#fff4b5'],
  shock: ['#2c000892','#380115d7','#860425ed','#fa1025ee','#23001f00'],
  rays: ['#580016','#ff795e','#0b0018'], flash: ['#ff2735','#fff8ee']
}
const blueLightning = {
  orbit: [cobalt, polar], halo:'#020625', tint:'#00123cde', edge:'#020b24',
  bolts: ['#083aff','#128cff','#bffaff','#000928'],
  pupil: ['#001532','#000620','#002876','#009eff','#e0ffff'],
  shock: ['#020c2a92','#05165ed7','#004bceed','#0cbeffee','#1114ff00'],
  rays: ['#071485','#7fefff','#000829'], flash: ['#1664ff','#eafaff']
}

function random(seed) {
  return () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
}
const rand = random(22937)
const dust = Array.from({ length: 540 }, () => ({
  a: TAU * rand(), r: rand(), speed: .3 + rand(), size: .4 + 4 * rand() ** 5,
  phase: TAU * rand(), tail: rand() ** 5,
}))

function surface(size) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas
}

// Generate a shared, domain-warped fractal field once. Palette ramps map it
// to translucent plasma. Only compositing and rotation happen in the hot loop.
function bakePlasma() {
  const seed = random(33211)
  const field = Float32Array.from({ length: 65536 }, () => seed() * 2 - 1)
  function noise(x, y) {
    const i = floor(x), j = floor(y)
    const a = i & 255, b = (i + 1) & 255, c = (j & 255) << 8, d = ((j + 1) & 255) << 8
    const u = x - i, v = y - j
    const s = u * u * (3 - 2 * u)
    return mix(mix(field[c + a], field[c + b], s), mix(field[d + a], field[d + b], s), v * v * (3 - 2 * v))
  }
  function fbm(x, y) {
    let v = 0, gain = .69
    for (let i = 0; i < 6; i++) {
      v += gain * noise(x, y)
      const t = 1.72 * x - 1.11 * y
      y = 1.11 * x + 1.72 * y
      x = t
      gain *= .57
    }
    return v
  }
  const size = 448
  const plasma = new Float32Array(size * size)
  for (let j = 0; j < size; j++) {
    const y = 2.8 * (j / size - .5)
    for (let i = 0; i < size; i++) {
      const x = 2.8 * (i / size - .5), r = Math.sqrt(x * x + y * y)
      if (r > 1.39) continue
      const a = (1 - r) * 1.55, u = cos(a) * x - sin(a) * y, v = sin(a) * x + cos(a) * y
      const p = fbm(3.3 * u + 56, 3.7 * v + 93), q = fbm(1.6 * u + 6, 4.7 * v + 17)
      const m = u + p * .19, n = v + q * .18
      const z = fbm(m * 3 + 91, n * 5.5 + 32), fine = fbm(m * 11, n * 14)
      const d = r + .065 * q + .045 * z
      const rim = .025 / (.025 + abs(d - .97))
      const band = .1 / (.1 + abs(n - .25 * z + .16))
      const wire = .012 / (.012 + abs(z + .3 * q - .21))
      const hot = .43 + .27 * p + .31 * z + .22 * fine + .5 * band + .68 * rim + .19 * wire
      const inside = 1 - smooth(.96, 1.12, d)
      plasma[j * size + i] = clamp(hot * (.46 + .54 * r) * (.53 + .47 * inside) + .1 * rim + .06 * inside, .01, 1.38) *
        (1 - smooth(1.01, 1.32, d)) * (1 - smooth(1.27, 1.39, r))
    }
  }
  const cache = new Map()
  return function plasmaSprite(palette) {
    if (cache.has(palette)) return cache.get(palette)
    const tex = surface(size), ctx = tex.getContext('2d')
    const pixels = ctx.createImageData(size, size)
    const ramp = palette === red
      ? [[39, 0, 22], [141, 0, 29], [255, 10, 40], [255, 90, 65], [255, 227, 174]]
      : palette === crimson
        ? [[6, 0, 9], [29, 0, 21], [100, 0, 15], [210, 0, 32], [255, 144, 80]]
        : [[2, 9, 49], [8, 44, 148], [16, 138, 255], [70, 227, 255], [208, 255, 255]]
    for (let i = 0; i < plasma.length; i++) {
      const v = plasma[i], k = min(v * 3.4, 3.9999), idx = floor(k)
      for (let c = 0; c < 3; c++) pixels.data[i * 4 + c] = mix(ramp[idx][c], ramp[idx + 1][c], k - idx)
      pixels.data[i * 4 + 3] = 255 * smooth(0, .27, v)
    }
    ctx.putImageData(pixels, 0, 0)
    cache.set(palette, tex)
    return tex
  }
}
let texture
// Pay the one-time noise synthesis cost while the user is choosing a mode.
if (typeof requestIdleCallback === 'function') {
  requestIdleCallback(() => {
    texture ??= bakePlasma()
    for (const color of [red, blue, crimson]) texture(color)
  })
}
function cloud(ctx, palette, radius, angle, alpha = 1) {
  texture ??= bakePlasma()
  const r = radius * 1.4
  ctx.save()
  ctx.rotate(angle)
  ctx.globalAlpha *= alpha
  ctx.drawImage(texture(palette), -r, -r, r * 2, r * 2)
  ctx.restore()
}

function circle(c, r, x = 0, y = 0) {
  c.moveTo(x + r, y)
  c.arc(x, y, r, 0, TAU)
}
function disc(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  circle(c, r, x, y)
  c.fill()
}
const halos = new Map()
function bakeHalo(color) {
  const canvas = surface(192)
  const c = canvas.getContext('2d')
  const g = c.createRadialGradient(96, 96, 0, 96, 96, 96)
  g.addColorStop(0, color)
  g.addColorStop(.22, color + '90')
  g.addColorStop(.56, color + '31')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(0, 0, 192, 192)
  halos.set(color, canvas)
  return canvas
}
function glow(c, x, y, r, color, alpha = 1) {
  if (r <= 0 || alpha <= 0) return
  const old = c.globalAlpha
  c.globalAlpha *= alpha
  c.drawImage(halos.get(color) ?? bakeHalo(color), x - r, y - r, 2 * r, 2 * r)
  c.globalAlpha = old
}
function stroke(c, color, width, alpha = 1) {
  const old = c.globalAlpha
  c.globalAlpha *= alpha
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
  c.globalAlpha = old
}
function radiant(c, col, w, alpha = 1) {
  stroke(c, col[0], w * 8, alpha * .13)
  stroke(c, col[1], w * 3, alpha * .48)
  stroke(c, col[2], w, alpha)
}
function flare(c, x, y, size, col, angle = 0, alpha = 1) {
  c.save()
  c.globalAlpha *= alpha
  c.translate(x, y)
  c.rotate(angle)
  glow(c, 0, 0, size * .5, col[1], .7)
  c.scale(1, .043)
  glow(c, 0, 0, size, col[2])
  c.scale(.055, 4.2)
  glow(c, 0, 0, size, '#ffffff')
  c.restore()
}
function wave(c, x, y, r, col, alpha, w = 2) {
  if (alpha <= 0 || r <= 0) return
  c.beginPath()
  circle(c, r, x, y)
  radiant(c, col, w, alpha)
}

// Fractured, forked bolts with interpolated jitter instead of per-frame
// randomization. Long branches can connect to the wielder's fingers.
function bolt(c, x, y, tx, ty, jitter, t, seed, fork = true) {
  const dx = tx - x, dy = ty - y
  const steps = fork ? 18 : 8
  const len = max(1, hypot(dx, dy))
  c.moveTo(x, y)
  for (let i = 1; i < steps; i++) {
    const d = dust[(i * 19 + seed) % dust.length]
    const f = i / steps, a = d.phase + t * (2.3 + d.speed * 5.7)
    const v = jitter * sin(PI * f)
    const offset = v * (sin(a) * .53 + sin(seed + 11 * f + t) * .66) / len
    const u = x + f * dx - dy * offset
    const w = y + f * dy + dx * offset
    c.lineTo(u, w)
    if (fork && i === 9) {
      bolt(c, u, w, u + .21 * dx - .19 * dy, w + .21 * dy + .19 * dx, v * .37, t, seed + 70, false)
      c.moveTo(u, w)
    }
  }
  c.lineTo(tx, ty)
}

function motes(c, col, r, t, count, stretch = 1, drift = 1) {
  c.save()
  const alpha = c.globalAlpha
  c.fillStyle = col[2]
  for (let i = 0; i < count; i++) {
    const d = dust[i], f = (d.r + drift * t * .11 * d.speed) % 1
    const a = d.a - .25 * drift * t
    const v = r * (.72 + f * 1.58)
    const x = cos(a) * v, y = sin(a) * v
    const w = d.size * (.66 + f * .6)
    const len = stretch * d.tail * (.018 + .07 * f) * r
    c.globalAlpha = alpha * sin(f * PI) * (.7 + .3 * sin(6 * t + d.phase))
    if (len > 2.5) {
      c.beginPath()
      c.moveTo(x - sin(a) * w, y + cos(a) * w)
      c.lineTo(x + sin(a) * w, y - cos(a) * w)
      c.lineTo(x - len * cos(a + .4), y - len * sin(a + .4))
      c.fill()
    } else c.fillRect(x, y, w, w)
  }
  c.restore()
}

// In local coordinates each giant has a radius of 300. The two sides
// counter-rotate and use different phases, so they never mirror exactly.
function giant(c, x, y, r, side, t, quality) {
  if (r < .1) return
  const col = side < 0 ? red : blue
  c.save()
  c.translate(x, y)
  c.scale(-side * r / 300, r / 300)
  c.rotate(side < 0 ? -.22 : .13)
  c.globalCompositeOperation = 'lighter'
  glow(c, 0, 0, 580, col[0], .9)
  c.globalCompositeOperation = 'source-over'
  disc(c, 0, 0, 278, side < 0 ? '#1d0017' : '#050735')
  cloud(c, col, 305, -.24 * t + side * .65)
  c.globalCompositeOperation = 'lighter'
  if (quality > .5) cloud(c, col, 278, .27 * t - side * .2, .31)
  // Turbulent accretion arcs, with a few bright glints spinning along the rim.
  const n = 14 + floor(22 * quality)
  for (let i = 0; i < n; i++) {
    const d = dust[i + 50]
    const a = d.phase - t * d.speed * .8
    const radius = 297 + 90 * d.r ** 3 + 8 * sin(a * 3)
    c.beginPath()
    c.arc(0, 0, radius, a, a + d.speed * (i % 3 === 0 ? 1.3 : .32))
    stroke(c, i % 3 === 0 ? col[2] : col[1], i % 4 === 0 ? 3 : 1.3, .24 + .4 * d.r)
  }
  c.beginPath()
  for (let i = 0; i < 18; i++) {
    const a = i * TAU / 18 - t * .25
    const b = a + .39, v = 297 + 8 * sin(t * 2 + i)
    bolt(c, v * cos(a), v * sin(a), v * cos(b), v * sin(b), 17, t * .7, i * 16, false)
  }
  radiant(c, col, 2.3, .94)
  c.beginPath()
  for (let i = 0; i < 3 + floor(quality * 4); i++) {
    const d = dust[i + 170], a = d.a + .29 * t
    const b = a + .8
    bolt(c, 294 * cos(a), 294 * sin(a), 428 * cos(b), 428 * sin(b), 48, t, 20 * i)
  }
  radiant(c, col, 1.6, .55)
  // Stars and curved wakes break the circular silhouette.
  for (let i = 0; i < 4; i++) {
    const a = -.55 * t + side + PI * .5 * i
    flare(c, 302 * cos(a), 302 * sin(a), 116 + 49 * sin(t + i), col, .12)
  }
  flare(c, 50 * sin(t * .7), -45 + 31 * sin(t), 430, col, .17, .72)
  motes(c, col, 296, t, floor(290 * quality), 1.5)
  c.restore()
}

function twins(c, w, h, t, quality, origin = null, reduced = false) {
  const preview = !origin
  const alpha = preview ? 1 : smooth(0, .32, t) * smooth(6.2, 5.15, t)
  const build = preview || reduced ? 1 : out((t - .24) / 1.16)
  const surge = preview || reduced ? 0 : smooth(4.28, 5.5, t)
  const clock = reduced ? t * .18 : t
  const ox = origin?.x ?? w / 2, oy = origin?.y ?? h / 2
  const cx = mix(ox, w / 2, build), cy = mix(oy, h / 2, build)
  c.save()
  c.globalAlpha *= alpha
  if (!preview) {
    const r = hypot(w, h) * .79 * (reduced ? 1 : out(t / 1.13))
    if (r > 1) {
      const shade = c.createRadialGradient(cx, cy, 0, cx, cy, r)
      shade.addColorStop(0, '#0300151c')
      shade.addColorStop(.17, '#07021556')
      shade.addColorStop(.41, '#030219eb')
      shade.addColorStop(.86, '#01020bfb')
      shade.addColorStop(.97, '#160741e0')
      shade.addColorStop(1, '#29097600')
      c.fillStyle = shade
      c.fillRect(0, 0, w, h)
      c.globalCompositeOperation = 'lighter'
      wave(c, cx, cy, r * .96, violet, 1 - build, 6)
      wave(c, cx, cy, r * .92, blue, 1 - build, 1)
    }
    flare(c, cx, cy, 500, violet, 0, 1 - build)
  }
  c.globalCompositeOperation = 'lighter'
  if (preview || build > .1) {
    for (let i = 0; i < 3; i++) {
      const k = (clock * .23 + i / 3) % 1
      const r = (k * .66 + .04) * w
      wave(c, cx, cy, r, violet, (preview ? .095 : .22) * sin(PI * k) * build, 1.15)
    }
    motes(c, violet, w * .33, clock, floor(285 * quality), 1 + surge * 6, .44)
  }
  const gap = (preview ? .258 : .41) * w * build * (1 + .27 * surge)
  const r = (preview ? min(h * .317, w * .182) : min(h * .406, w * .22)) * build * (1 + .42 * surge)
  for (const side of [-1, 1]) {
    const x = cx + side * gap + sin(clock * .74 + side) * r * .043
    const y = cy + sin(clock * .83 + side * 1.28) * r * .086
    giant(c, x, y, r * (1 + .025 * sin(2.6 * clock + side)), side, clock + side * .37 + 1, quality)
  }
  c.restore()
}

// Two orbiting streams pass first behind the sphere and then in front.
// Keeping the same clock and phase on launch avoids a jump in the orbit.
function stormOrbit(c, t, front, colors) {
  const start = front ? 0 : PI
  for (const side of [-1, 1]) {
    c.save()
    const col = colors.orbit[side > 0 ? 0 : 1]
    c.rotate(side * .52 + .12 * sin(t * 1.3))
    const rx = 164 + 12 * side, ry = 38 + 8 * sin(t * 2 + side)
    c.beginPath()
    c.ellipse(0, 0, rx, ry, 0, start, start + PI)
    c.globalCompositeOperation = 'source-over'
    stroke(c, colors.edge, 7)
    stroke(c, col[1], 3)
    stroke(c, col[2], .8)
    const a = (t * 3.7 + 4 + side) % TAU
    if ((a < PI) === front) {
      c.globalCompositeOperation = 'lighter'
      flare(c, cos(a) * rx, sin(a) * ry, 86, col)
    }
    c.restore()
  }
}

// The four long caustics breathe inside the blue singularity. Short stars
// travel in the opposite direction just outside its event horizon.
function starLens(c, time, quality) {
  c.save()
  c.rotate(.42 * time)
  c.beginPath()
  for (let i = 0; i < 16; i++) {
    const a = i * PI / 8
    const r = i % 2 ? 6 : i % 4 ? 18 : 69 + 8 * sin(3 * time)
    c.lineTo(r * cos(a), r * sin(a))
  }
  c.closePath()
  c.fillStyle = polar[2]
  c.fill()
  glow(c, 0, 0, 76, polar[1], .68)
  c.rotate(-1.2 * time)
  const count = quality > .55 ? 8 : 4
  for (let i = 0; i < count; i++) {
    const a = i * TAU / count, r = 126 + 12 * sin(2 * time + i)
    flare(c, r * cos(a), r * sin(a), 40 + 12 * cos(time + i), polar, a + PI / 2)
  }
  c.restore()
}

function blackFlash(c, x, y, r, t, quality, impact, boosted, colors) {
  if (r < 1) return
  c.save()
  c.translate(x, y)
  c.scale(r / 100, r / 100)
  const cosmic = colors === blueLightning
  const col = cosmic ? blue : boosted ? crimson : red
  const {bolts: boltColors, pupil} = colors
  if (boosted) {
    glow(c, 0, 0, 420, colors.halo)
    disc(c, 0, 0, 122, colors.tint)
  }
  c.globalCompositeOperation = 'lighter'
  glow(c, 0, 0, 325, cosmic ? '#0035db' : boosted ? '#8c001c' : '#ef001f', .87)
  cloud(c, col, 125, t * 1.1, cosmic ? .59 : .75)
  motes(c, col, 135, t, floor(145 * quality), boosted ? 3 : 1.2, 3)
  if (boosted) stormOrbit(c, t, false, colors)
  c.beginPath()
  const bolts = boosted ? 12 + floor(5 * quality) : 11
  for (let i = 0; i < bolts; i++) {
    const a = i * TAU / bolts + t * .44 + .2 * sin(t * 3 + i)
    const b = a + .48 * sin(t * 4 + i)
    const end = (boosted ? 240 : 205) + 89 * sin(t * 5 + i)
    bolt(c, 83 * cos(a), 83 * sin(a), end * cos(b), end * sin(b), 28, t * 1.45, i * 5)
  }
  c.lineJoin = 'bevel'
  stroke(c, boltColors[0], 20, .31)
  stroke(c, boltColors[1], boosted ? 13 : 9)
  stroke(c, boosted ? boltColors[2] : '#fffeb9', boosted ? 8 : 5.9)
  c.globalCompositeOperation = 'source-over'
  stroke(c, boltColors[3], boosted ? 6.5 : 3.9)
  const core = c.createRadialGradient(-15, 10, 12, 0, 0, 103)
  core.addColorStop(0, pupil[0])
  core.addColorStop(.72, pupil[1])
  core.addColorStop(.87, pupil[2])
  core.addColorStop(.96, pupil[3])
  core.addColorStop(1, pupil[4])
  disc(c, 0, 0, 103, core)
  c.globalCompositeOperation = 'lighter'
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = PI * i / 3 - t * 1.8
    c.moveTo(cos(a) * 113, sin(a) * 113)
    c.quadraticCurveTo(cos(a - .92) * 145, sin(a - .92) * 145,
      cos(a - 1.52) * 70, sin(a - 1.52) * 70)
  }
  radiant(c, col, 1.35)
  if (boosted) {
    // A counter-rotating plasma vortex surrounding a pitch-black pupil.
    cloud(c, col, 70, -t * 1.9, cosmic ? .55 : .8)
    const pulse = 30 + 6 * sin(5 * t)
    c.globalCompositeOperation = 'source-over'
    disc(c, 0, 0, pulse, '#030009')
    c.globalCompositeOperation = 'lighter'
    wave(c, 0, 0, pulse, col, .99, 1.8)
    if (cosmic) starLens(c, t, quality)
    stormOrbit(c, t, true, colors)
  }
  flare(c, cos(2 * t) * 98, sin(2 * t) * 98, 137, col, -.21)
  flare(c, 0, 0, 58 + impact * 210, col, .22, .45 + .55 * impact)
  c.restore()
}

function projectile(c, w, h, t, p, quality, firing, reduced, phase, boosted, cosmic, secondary=false) {
  const colors = cosmic ? blueLightning : lightning
  const col = cosmic ? polar : red
  const shock = cosmic ? polar : crimson
  const approach = firing ? clamp(t / .52) : 0
  const move = smooth(.03, .53, t) * (firing ? 1 : 0)
  const clock = (phase + t) * (reduced ? .24 : 1)
  const margin = boosted ? 142 : 98
  const x = mix(clamp(p.x * w, margin, w - margin), w * .5, move)
  const y = mix(clamp(p.y * h - margin - 20, margin + 12, h - margin - 7) + 6 * sin(clock * 4), h * .5, move)
  const alpha = firing ? 1 - smooth(.465, .57, t) : 1
  const charge = firing ? 1 : out(t / .37)
  const r = ((boosted ? 132 : 91) + 3 * sin(clock * 8)) * charge / (1 - pow(approach, 2.5) * (reduced ? .54 : .90))
  // Once the impact is opaque the enlarged orb is many times the viewport.
  // Avoid rasterising its lightning underneath an all-white frame.
  if (alpha > 0 && (!firing || reduced || t < .49)) {
    c.save()
    c.globalAlpha = alpha
    if (!firing) {
      c.beginPath()
      bolt(c, p.x * w, p.y * h, x, y, 23, clock, 39)
      radiant(c, col, 2.2, charge)
      wave(c, x, y, 278 * (1 - charge), col, 1 - charge)
    } else {
      c.globalCompositeOperation = 'lighter'
      if (!reduced) motesFrom(c, x, y, col, 630, approach * .34, quality)
    }
    blackFlash(c, x, y, r, clock, quality, move, boosted, colors)
    c.restore()
  }
  if (firing && !secondary) {
    const burst = smooth(.37, .52, t) * smooth(1.38, .56, t)
    c.globalCompositeOperation = 'lighter'
    if (burst > 0) {
      glow(c, x, y, w, colors.flash[0], burst * (reduced ? .2 : .95))
      c.globalAlpha = burst * (reduced ? .16 : 1)
      c.fillStyle = colors.flash[1]
      c.fillRect(0, 0, w, h)
    }
    c.globalAlpha = 1
    if (t > .52) {
      const k = (t - .52) / 1.03
      if (!reduced) wave(c, x, y, out(k) * w * .68, col, .76 * (1 - k), 8)
      if (boosted && !reduced) {
        // A second, slower front of black lightning follows the flash.
        const radius = k * hypot(w, h) * .69
        const intensity = sin(PI * k)
        c.globalCompositeOperation = 'source-over'
        c.globalAlpha = intensity
        const shadow = c.createRadialGradient(x, y, 0, x, y, radius * 1.38)
        shadow.addColorStop(0, colors.shock[0])
        shadow.addColorStop(.5, colors.shock[1])
        shadow.addColorStop(.69, colors.shock[2])
        shadow.addColorStop(.75, colors.shock[3])
        shadow.addColorStop(1, colors.shock[4])
        disc(c, x, y, radius * 1.38, shadow)
        c.beginPath()
        for (let i = 0; i < 87 * quality; i++) {
          const d = dust[i], dx = radius * cos(d.a), dy = radius * sin(d.a)
          const far = 1.19 + d.r * .55
          c.moveTo(x + dx, y + dy)
          c.lineTo(x + dx * far, y + dy * far)
        }
        stroke(c, colors.rays[0], 5.8, .38)
        stroke(c, colors.rays[1], 1)
        c.beginPath()
        for (let i = 0; i < 18; i++) {
          const a = i * TAU / 18, b = (i + 1) * TAU / 18
          bolt(c, x + radius*cos(a), y + radius*sin(a), x + radius*cos(b), y + radius*sin(b), radius*.11, t, i*7)
        }
        stroke(c, shock[1], 22, .7)
        stroke(c, shock[2], 11)
        stroke(c, colors.rays[2], 8)
        c.globalAlpha = 1
        c.globalCompositeOperation = 'lighter'
      }
      motesFrom(c, x, y, col, reduced ? 209 : 551, k, quality)
    }
  }
}
function motesFrom(c, x, y, col, radius, k, quality) {
  c.save()
  c.globalAlpha *= sin(clamp(k) * PI)
  c.translate(x, y)
  motes(c, col, radius * k, k, floor(345 * quality), 5, 2)
  c.restore()
}

function polygon(c, radius, n, start = 0) {
  c.moveTo(radius * cos(start), radius * sin(start))
  for (let i = 1; i < n; i++) {
    const a = start + i * TAU / n
    c.lineTo(radius * cos(a), radius * sin(a))
  }
  c.closePath()
}
// A ring of twelve articulated obsidian plates. Each starts folded inside
// the barrier, then fans out just as its inner seal finishes drawing.
function armor(c, time, deploy, quality) {
  c.save()
  c.rotate(-time * .33)
  c.globalCompositeOperation = 'source-over'
  glow(c, 0, 0, 602, '#030214')
  const glass = c.createRadialGradient(0, 0, 22, 0, 0, 325)
  glass.addColorStop(0, '#0202144c')
  glass.addColorStop(.68, '#06082dca')
  glass.addColorStop(.93, '#09203dec')
  glass.addColorStop(1, '#020218eb')
  disc(c, 0, 0, 324, glass)
  const rise = 68 * deploy
  const path = (r, tip) => {
    c.beginPath()
    c.moveTo(r - 21, -74)
    c.lineTo(r + 3, -69)
    c.lineTo(r + 23, -30)
    c.lineTo(tip, 0)
    c.lineTo(r + 23, 30)
    c.lineTo(r + 3, 69)
    c.lineTo(r - 21, 74)
    c.lineTo(r - 8, 0)
    c.closePath()
  }
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6)
    const z = 290 + rise + 6 * sin(time * 3.6 + i * .84)
    const tip = z + (i % 2 ? 46 : 89)
    c.globalCompositeOperation = 'source-over'
    path(z, tip)
    c.fillStyle = '#080723'
    c.fill()
    stroke(c, indigo[1], 3.9)
    stroke(c, indigo[2], 1.2)
    c.fillStyle = i % 2 ? '#2b2071' : '#0c4266'
    c.beginPath()
    c.moveTo(z + 2, 0)
    c.lineTo(z + 20, -28)
    c.lineTo(tip - 7, 0)
    c.lineTo(z + 20, 14)
    c.closePath()
    c.fill()
    c.globalCompositeOperation = 'lighter'
    c.beginPath()
    c.moveTo(z + 1, -55)
    c.lineTo(z + 20, -1)
    c.lineTo(tip - 9, -1)
    c.lineTo(z + 20, 1)
    c.lineTo(z + 1, 55)
    radiant(c, i % 2 ? indigo : frost, 1.4)
    if (i % 2 === 0 && quality > .55) flare(c, tip, 0, 105, frost, PI / 2, .8)
  }
  c.restore()
}
// V2 barrier. Each rotating shard has its own cut faces. Moving the ridge
// shifts light across the crown while the transparent centre follows the hand.
function crystalCrown(c, time, deploy, quality) {
  c.save()
  c.globalCompositeOperation = 'source-over'
  glow(c, 0, 0, 590, '#020e4a', .86)
  const glass = c.createRadialGradient(0, 0, 48, 0, 0, 332)
  glass.addColorStop(0, '#0017474a')
  glass.addColorStop(.74, '#002568c9')
  glass.addColorStop(.96, '#0059c0ed')
  glass.addColorStop(1, '#70ebffd9')
  disc(c, 0, 0, 332, glass)
  c.rotate(-time * .38)
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6)
    const phase = 2.2 * time - i * PI / 3
    const z = 282 + 73 * deploy + 6 * cos(phase)
    const tip = z + (i % 2 ? 50 : 96)
    const half = i % 2 ? 39 : 67
    const ridge = 15 * sin(phase)
    c.globalCompositeOperation = 'source-over'
    c.beginPath()
    c.moveTo(z - 42, 0)
    c.lineTo(z, -half)
    c.lineTo(tip, 0)
    c.lineTo(z, half)
    c.closePath()
    c.fillStyle = '#020d48e8'
    c.fill()
    stroke(c, polar[1], 2.6)
    stroke(c, polar[2], 1)
    for (const side of [-1,1]) {
      c.beginPath()
      c.moveTo(z, side * half)
      c.lineTo(z + 15, ridge)
      c.lineTo(tip, 0)
      c.fillStyle = side > 0 ? '#184dfd' : '#008dff'
      c.fill()
      c.beginPath()
      c.moveTo(z - 42, 0)
      c.lineTo(z, side * half)
      c.lineTo(z + 15, ridge)
      c.fillStyle = side > 0 ? '#002883' : '#0d41bf'
      c.fill()
    }
    c.globalCompositeOperation = 'lighter'
    c.beginPath()
    c.moveTo(z - 42, 0)
    c.lineTo(z + 15, ridge)
    c.lineTo(tip, 0)
    c.lineTo(z, -half)
    c.lineTo(z + 15, ridge)
    radiant(c, polar, 1.6, .66 + .3 * cos(phase))
    if (i % 2 === 0) flare(c, tip, 0, 94, polar, PI / 2)
  }
  c.globalCompositeOperation = 'lighter'
  if (quality > .55) {
    c.beginPath()
    for (let i = 0; i < 48; i++) {
      const a = TAU * i / 48
      const r = 390 + 35 * deploy + 37 * sin(a * 6 + time)
      circle(c, i % 4 === 0 ? 3.5 : 1.3, r * cos(a), r * sin(a))
    }
    c.fillStyle = polar[2]
    c.fill()
  }
  c.restore()
}

function barrier(c, w, h, t, p, quality, reduced, boosted, cosmic) {
  const x = p.x * w, y = p.y * h
  const time = reduced ? .26 * t : t
  const opening = out(t / .6)
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha *= smooth(0, .17, t) * smooth(3.5, 2.94, t)
  c.translate(x, y)
  const size = (.12 + .88 * opening - .29 * smooth(3, 3.5, t)) * (boosted ? 1.1 : 1)
  c.scale(size, size)
  c.rotate(sin(time) * .12)
  c.scale(.96 + .04 * sin(time * 2), 1)
  const col = cosmic ? polar : boosted ? frost : jade
  if (boosted) {
    const rim = cosmic ? crystalCrown : armor
    rim(c, time, reduced ? 1 : out((t - .24) / .55), quality)
  } else {
    glow(c, 0, 0, 520, jade[0], .45)
    disc(c, 0, 0, 316, '#00787f40')
  }
  for (let i = 0; i < 2; i++) {
    const v = (time * .77 + i / 2) % 1
    wave(c, 0, 0, 316 + (boosted ? 196 : 113) * v, col, .38 * (1 - v), 2)
  }
  c.save()
  c.rotate(time * .49)
  c.beginPath()
  for (const r of [116, 207, 262, 285, 318, 324]) circle(c, r)
  for (let i = 0; i < 6; i++) {
    if (i < 2) polygon(c, 262, 3, i * PI / 3)
    const angle = i * PI / 3, u = 125 * cos(angle), v = 125 * sin(angle)
    circle(c, 125, u, v)
  }
  radiant(c, col, 1.7)
  c.beginPath()
  for (let i = 0; i < 144; i++) {
    const a = TAU * i / 144, r = i % 6 === 0 ? 286 : i % 3 === 0 ? 296 : 306
    c.moveTo(cos(a) * 315, sin(a) * 315)
    c.lineTo(cos(a) * r, sin(a) * r)
  }
  stroke(c, col[2], 2.1, .83)
  for (let i = 0; i < 6; i++) {
    c.rotate(TAU / 6)
    c.save()
    c.translate(262, 0)
    c.rotate(-time * 1.73)
    c.beginPath()
    polygon(c, 23, 4)
    polygon(c, 16, 4, PI / 4)
    radiant(c, col, 2.4)
    flare(c, 0, 0, 92, col)
    c.restore()
  }
  c.restore()
  c.rotate(-time * 1.16)
  c.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6
    c.moveTo(276 * cos(a), 276 * sin(a))
    c.arc(0, 0, 276, a, a + .22)
    c.moveTo(83 * cos(a), 83 * sin(a))
    c.arc(0, 0, 83, a, a + .32)
  }
  radiant(c, cosmic ? cobalt : boosted ? indigo : col, 4)
  c.beginPath()
  polygon(c, 96, 4)
  polygon(c, 96, 4, PI / 4)
  circle(c, 62)
  radiant(c, col, 2)
  flare(c, 0, 0, 166, col, time)
  if (cosmic) starLens(c, time, quality)
  motes(c, col, boosted ? 312 : 263, time, floor(220 * quality))
  c.restore()
}

export class Effects {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: true })
    this.reset()
  }

  resize(width, height) {
    this.canvas.width = max(1, Math.round(width))
    this.canvas.height = max(1, Math.round(height))
  }

  reset() {
    this.event = null
    this.boosted = this.blue = false
    this.second = null
    this.point = null
    this.start = this.last = 0
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  cast(event, point, nowMs, boosted = false, blue = false, second=null) {
    if (!Object.hasOwn(durations, event)) return
    this.blue = blue
    this.boosted = boosted || blue
    const launching = (event === 'fire' && this.event === 'summon') ||
      (event === 'beam' && this.event === 'nova')
    // Retain the position and animation phase of the orb on release.
    this.phase = launching ? max(0, nowMs - this.start) * .001 : 0
    if (!launching) this.second=second ? {...second} : null
    if (!launching) this.point = { ...pointOrCenter(point) }
    this.event = event
    this.start = this.last = nowMs
  }

  preview(nowMs, quality = 1, reduced = false) {
    this.render(nowMs, null, quality, reduced, true)
  }

  draw(nowMs, point, quality = 1, reduced = false, second=null) {
    this.render(nowMs, point, quality, reduced, false, second)
  }

  render(nowMs, point, quality, reduced, preview, second) {
    const c = this.ctx
    const { width, height } = this.canvas
    c.clearRect(0, 0, width, height)
    const age = max(0, nowMs - this.start)
    if (!preview && (!this.event || age >= durations[this.event])) {
      this.event = null
      return
    }
    const scale = min(width, height) / 1000
    if (scale <= 0) return
    const w = width / scale, h = height / scale
    const q = clamp(quality, .4, 1) * (reduced ? .64 : 1)
    const t = age * .001
    c.save()
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.lineJoin = 'bevel'
    if (preview) {
      twins(c, w, h, reduced ? .6 : nowMs * .001, q)
    } else {
      const p = this.point
      if (point && (this.event === 'summon' || this.event === 'shield' || this.event === 'nova')) {
        const f = 1 - exp(-max(0, nowMs - this.last) / (this.event === 'nova' ? 21 : 46))
        p.x = mix(p.x, pointOrCenter(point).x, f)
        p.y = mix(p.y, pointOrCenter(point).y, f)
      }
      if (this.second) {
        if (second && this.event!=='fire') {
          const f=1-exp(-max(0,nowMs-this.last)/46)
          this.second.x=mix(this.second.x,second.x,f)
          this.second.y=mix(this.second.y,second.y,f)
        }
        c.save()
        if (this.event==='shield') barrier(c,w,h,t,this.second,q,reduced,this.boosted,this.blue)
        else projectile(c,w,h,t,this.second,q,this.event==='fire',reduced,this.phase,this.boosted,this.blue,true)
        c.restore()
      }
      this.last = nowMs
      switch (this.event) {
        case 'domain': twins(c, w, h, t, q, { x: p.x * w, y: p.y * h }, reduced); break
        case 'summon':
        case 'fire': projectile(c, w, h, t, p, q, this.event === 'fire', reduced, this.phase, this.boosted, this.blue); break
        case 'shield': barrier(c, w, h, t, p, q, reduced, this.boosted, this.blue); break
        case 'nova':
        case 'beam': drawNova(c, w, h, t, p, q, reduced, this.event === 'beam', this.boosted, this.phase, this.blue); break
      }
    }
    c.restore()
  }
}
