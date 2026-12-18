// Secondary detector for the one pose that can completely occlude both
// palms. Look for the narrow joined fingers, wider clasp and two diverging
// wrists. Compare local colour contrast instead of assuming a skin tone.
// Frame is a small RGBA thumbnail, *before* the preview is mirrored.
export function findSeal({ data, width, height }) {
  const offset = (x, y) => 4 * (Math.round(y) * width + Math.round(x))
  function delta(a, b) {
    // A cheap distance in luma and two colour differences.
    const r = data[a] - data[b], g = data[a+1] - data[b+1], b2 = data[a+2] - data[b+2]
    return Math.abs((r + 2*g + b2) / 4) + .8 * Math.abs(r - b2) + .4 * Math.abs(r - g)
  }
  let best = 0, hit = null
  for (let h = Math.floor(height * .87); h >= Math.max(24, height * .21); h = Math.floor(h * .86)) {
    const step = Math.max(2, Math.round(h * .047))
    const margin = Math.ceil(.38 * h)
    for (let y = 1; y + h < height; y += step) {
      for (let x = Math.max(margin, Math.round(width * .19)); x < Math.min(width - margin, width * .81); x += step) {
        const p = (u, v) => offset(x + u*h, y + v*h)
        const finger = p(.034,.21)
        // Require contrast on both sides of an upright pair, including the
        // upper boundary. One flat wall or a single bright edge is not a seal.
        const left = delta(finger, p(-.17,.19)), right = delta(finger, p(.17,.19))
        if (Math.min(left, right) < 38 || delta(finger, p(-.034,.21)) > 54) continue
        const contrast = Math.min(165, (left + right) / 2)
        const inner = Math.max(30, contrast * .57)
        const outer = Math.max(31, contrast * .56)
        if (delta(finger,p(.038,.08)) > inner || delta(finger,p(-.038,.08)) > inner ||
            delta(finger,p(.048,.31)) > inner || delta(finger,p(-.048,.31)) > inner ||
            delta(finger,p(.12,.55)) > inner || delta(finger,p(-.12,.55)) > inner ||
            delta(finger,p(0,.58)) > inner || delta(finger,p(0,.93)) < outer) continue

        // Two wrists separate below the knuckles. Require both
        // paths, and contrast against the background above each wrist.
        let score = 0
        for (const side of [-1,1]) {
          const near = (u,v) => delta(finger,p(side*u,v)) < inner
          const far = (u,v) => delta(finger,p(side*u,v)) > outer
          if (!near(.14,.71) || !near(.224,.86) || !near(.304,.94) ||
              !far(.30,.54) || !far(.19,.29) || !far(.08,.987)) break
          score += 6 + near(.08,.46) + near(.18,.65) + near(.34,.965) +
            far(.28,.32) + far(.22,.1) + far(.355,.67)
        }
        if (score < 21 || score <= best) continue
        best = score
        hit = { x: 1 - x / width, y: (y + .55*h) / height }
      }
    }
  }
  return hit
}
