// Short synthesized cues. All voices share a gain envelope that can be cut
// when the user changes techniques, hides the tab, or disables sound.
export class Sound {
  enable(enabled) {
    this.enabled = enabled
    if (!enabled) return this.stop()
    if (!window.AudioContext) return
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    this.ctx.resume().catch(() => {})
  }

  stop() {
    if (!this.bus) return
    const bus = this.bus
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, .015)
    setTimeout(() => bus.disconnect(), 130)
    this.bus = null
  }

  play(event, boosted = false) {
    if (!this.enabled || !this.ctx) return
    this.stop()
    const c = this.ctx, now = c.currentTime
    const bus = this.bus = c.createGain()
    bus.gain.value = boosted ? .25 : .32
    bus.connect(c.destination)
    const voice = (wave, from, to, delay, duration, volume, attack = .012) => {
      const t = now + delay
      const source = wave === 'noise' ? c.createBufferSource() : c.createOscillator()
      const env = c.createGain()
      let pitch
      if (wave === 'noise') {
        source.buffer = this.noise
        source.loop = true
        const filter = c.createBiquadFilter()
        filter.type = 'bandpass'
        filter.Q.value = 1.2
        pitch = filter.frequency
        source.connect(filter).connect(env)
      } else {
        source.type = wave
        pitch = source.frequency
        source.connect(env)
      }
      pitch.setValueAtTime(from, t)
      pitch.exponentialRampToValueAtTime(to, t + duration)
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(volume, t + attack)
      env.gain.exponentialRampToValueAtTime(.0001, t + duration)
      env.connect(bus)
      source.start(t)
      source.stop(t + duration)
    }
    const impact = t => {
      voice('sine', 175, 35, t, 1.28, .9)
      voice('noise', 2300, 80, t, 1.14, .54)
    }
    if (boosted) {
      voice('triangle', 95, 43, 0, 1.55, .55, .06)
      voice('sine', 147, 52, .1, 1.2, .4)
    }
    if (event === 'nova') {
      for (const f of [147, 221, 294]) voice('sine', f*.33, f, 0, 2.5, .32, .39)
      voice('noise', 230, 3900, 0, 1.5, .36, .4)
      voice('triangle', 58, 73, .36, 4, .19, .36)
    } else if (event === 'beam') {
      voice('sine', 260, 55, 0, .24, .42)
      impact(.14)
      voice('noise', 450, 2000, .13, 1.85, .53, 1.16)
      voice('triangle', 74, 113, .13, 1.65, .26, .94)
      voice('sine', 370, 780, .16, 1.45, .1, .82)
      impact(1.6)
    } else if (event === 'fire') {
      voice('noise', 240, 4300, 0, .55, .5, .36)
      impact(.47)
    } else if (event === 'summon') {
      voice('noise', 5800, 700, 0, .15, .6)
      voice('triangle', 88, 246, .04, 1.52, .4, .18)
      for (let i = 0; i < 7; i++) voice('noise', 2800, 170, .09 * i, .076, .25)
    } else if (event === 'void') {
      voice('sine', 46, 110, 0, 2.2, .42, .5)
      for (const [i,n] of [220,330,494,659,988].entries()) voice('sine',n*.94,n,.12*i,3.8,.17,.28)
      voice('noise',250,4800,0,1.9,.22,.64)
    } else if (event === 'shield') {
      for (const [i, n] of [330, 494, 659, 988].entries()) voice('sine', n, n, i * .093, 2.2, .27)
    } else {
      const boom = .6
      voice('noise', 145, 1690, 0, boom + .35, .44, boom * .88)
      impact(boom)
      for (const f of [110, 165, 221]) voice('triangle', f * .97, f, 0, 4.2, .22, .7)
    }
  }
}
