import { voidPose, captureVoid } from './void-pose.mjs'
import { describe, distance, midpoint, clamp, smoothPoint } from './geometry.mjs'
import { classifyPair, contactMatches, snapRelease } from './personal.mjs'
// Distances are measured in palm lengths; times are monotonic milliseconds.
const HOLD = { domain: 650, void: 700, shield: 600, nova: 500 };
const GRACE = 220;
const LOST = 2000;
export function pairPose(a, b, aspect) {
  const size = (a.size + b.size) / 2;
  if (Math.min(a.size, b.size) < size * 0.6) return null;
  if (a.cupped && b.cupped) {
    const span = distance(a.center, b.center, aspect) / size;
    return span >= 0.45 && span <= 2.8 ? 'nova' : null;
  }
  const dx = Math.abs(a.center.x - b.center.x) * aspect / size;
  if (dx > 2.55 || Math.abs(a.center.y - b.center.y) > size) return null;
  // In an interlaced seal the tracker may swap index and middle fingertips.
  for (const i of a.raised) for (const j of b.raised) {
    if (distance(a.lm[i], b.lm[j], aspect) < 1.05 * size) return 'domain';
  }
  return null;
}

function thrustSample(a, b, now, aspect) {
  // Sort in image space. Detector array order can change from frame to frame.
  if (a.center.x > b.center.x) [a, b] = [b, a];
  return { time: now, left: a.size, right: b.size, center: midpoint(a.center, b.center),
    span: distance(a.center, b.center, aspect) };
}

function isThrust(start, end, aspect) {
  const left = end.left / start.left, right = end.right / start.right;
  if (Math.min(left, right) >= 1.15 && (left + right) / 2 >= 1.20) return true;
  // Alternative for shallow cameras: spread both palms apart around the orb.
  // Reject one hand drifting away or the pair simply moving sideways.
  const widening = end.span - start.span;
  return widening > 0.90 * (start.left + start.right) / 2 &&
    distance(start.center, end.center, aspect) < widening * 0.38;
}

export class Gestures {
  constructor(profile = {}, focus = false) {
    this.profile = profile;
    this.focus = focus;
    this.reset();
  }

  reset() {
    this.dual=false;
    this.points=null;
    this.charged = this.novaCharged = false;
    this.point = this.track = this.latch = null;
    this.lastSeen = this.readyAt = this.singleAfter = this.voidAfter = -Infinity;
    this.clearMotion();
  }

  clearMotion() {
    this.pinch = this.hold = null;
    this.thrust = [];
    this.both=null;
  }

  // Keyboard and camera casts share the same charge, cooldown and latch.
  sync(event, nowMs, point = this.point) {
    this.clearMotion();
    this.dual=false;
    this.points=null;
    this.point = point;
    this.charged = event === 'summon';
    this.novaCharged = event === 'nova';
    this.lastSeen = nowMs;
    this.readyAt = nowMs + (event === 'beam' ? 2300 : this.novaCharged ? 150 : 400);
    const latch = event === 'beam' ? 'nova' : event;
    this.latch = HOLD[latch] ? { name: latch, last: nowMs } : null;
  }

  report(candidate = null, progress = 0, event = null) {
    return { event, candidate, progress, charged: this.charged, novaCharged: this.novaCharged,
      point: this.point, points:this.points };
  }

  cast(event, now) {
    this.sync(event, now);
    return this.report(event, 1, event);
  }

  snap(hand, now, state=this) {
    const { size, gap, middle } = hand;
    let p = state.pinch;
    if (p && now - p.last > GRACE) p = state.pinch = null;
    const model = this.profile.snap;
    const contact = contactMatches(model,hand);
    if (contact) {
      if (!p) p = state.pinch = { start: now, size, gap, middle };
      p.last = now;
      p.confirm = null;
      p.gap = Math.min(gap, p.gap);
      p.middle = Math.max(middle, p.middle);
    } else if (p) {
      // A growing palm is a supporting cue for a forward flick. A single
      // camera cannot reliably measure depth, so a crisp second snap works too.
      const forward = this.charged && size > 1.08 * p.size;
      if (model) {
        const dt = now-p.last;
        if (Math.abs(size/p.size-1) > .45) {
          state.pinch = null;
          return false;
        }
        const valid = p.last-p.start >= 60 && snapRelease(model,p,hand,forward);
        // Time the release at its first frame, even on a 15 FPS camera.
        if (valid && p.confirm != null && now-p.confirm <= 105) return true;
        if (dt > model.window) state.pinch = null;
        else p.confirm = valid ? now : null;
        return false;
      }
      const fast = now - p.last <= (forward ? 215 : 175);
      const opened = gap > (forward ? 0.46 : 0.56) && gap - p.gap > 0.26;
      const curled = p.middle - middle > 0.30 && gap > 0.34 && gap - p.gap > 0.16;
      if (p.last - p.start >= 35 && fast && (opened || curled)) return true;
      if (!fast) state.pinch = null;
    }
    return false;
  }

  // Track each palm independently in mirrored screen order. Both releases
  // must follow overlapping contact and arrive within a short time window.
  wideHands(hands,now,aspect) {
    const [a,b]=hands;
    const span=b && Math.abs(a.center.x-b.center.x)*aspect/((a.size+b.size)/2);
    const threshold=this.dual && this.charged ? 1.25 : this.profile.nova ? 3.6 : 3.1;
    if (!b || span<threshold || this.charged && !this.dual) {
      this.both=null;
      if (this.dual && this.charged) return this.report();
      this.points=null;
      return null;
    }
    if (a.center.x>b.center.x) hands.reverse();
    const palms=hands.every(h=>h.open);
    const points=hands.map(h=>palms && !this.charged ? h.center : h.aim);
    this.lastSeen=now;
    this.point=midpoint(...points);
    this.points=points;
    this.track=this.pinch=this.hold=null;
    this.singleAfter=now+360;
    if (this.dual && this.latch?.name==='shield' && palms) {
      this.latch.last=now;
      return this.report();
    }
    if (now<this.readyAt) return this.report();
    const cast=event=>{
      this.sync(event,now);
      this.dual=true;
      this.points=points;
      return this.report(event,1,event);
    };
    const state=this.both ??= {sides:[{},{}]};
    if (hands.some(h=>voidPose(h,aspect))) {
      this.both=null;
      return this.report();
    }
    if (hands.every(h=>contactMatches(this.profile.snap,h))) {
      if (!state.armed || state.sides.some(s=>s.released!=null)) state.sides=[{},{}];
      state.armed=true;
      state.since=null;
    }
    if (state.armed) {
      for (const [i,side] of state.sides.entries()) {
        if (side.released==null && this.snap(hands[i],now,side)) side.released=now;
        if (now-side.released>240 || !side.pinch) {
          this.both=null;
          return this.report();
        }
      }
      const event=this.charged?'fire':'summon';
      if (state.sides.every(s=>s.released!=null)) return cast(event);
      return this.report(event,.65);
    }
    if (!this.charged && !this.focus && palms) {
      if (this.latch?.name==='shield') {
        this.latch.last=now;
        return this.report();
      }
      state.since ??= now;
      const progress=(now-state.since)/HOLD.shield;
      return progress>=1 ? cast('shield') : this.report('shield',progress);
    }
    state.since=null;
    return this.report();
  }

  followNova([a, b], now, aspect) {
    const path = this.thrust;
    if (!b) {
      // Never connect a movement across a missing hand. Preserve the orb at
      // the last known midpoint until both hands return or LOST expires.
      path.length = 0;
      return this.report();
    }
    const sample = thrustSample(a, b, now, aspect);
    const dt = now - this.lastSeen;
    this.point = smoothPoint(this.point, sample.center, dt);
    this.lastSeen = now;
    if (dt > 150 || !a.cupped || !b.cupped) path.length = 0;
    if (!a.cupped || !b.cupped) return this.report();
    while (path.length && now - path[0].time > 360) path.shift();
    path.push(sample);
    if (now < this.readyAt || path.length < 4) return this.report();
    // Require two early and two late samples. Neither a single bad depth
    // estimate nor a brief swap of the detected palms can launch the beam.
    const prev = path.at(-2);
    let votes = 0;
    for (let i = 0; i < path.length - 2; i++) {
      const start = path[i];
      if (now - start.time >= 65 && isThrust(start, prev, aspect) && isThrust(start, sample, aspect)) {
        if (++votes === 2) return this.cast('beam', now);
      }
    }
    return this.report();
  }

  /** Input: one detector frame, in mirrored, normalized video coordinates. */
  update(hands, nowMs, aspect = 16 / 9, silhouette = null) {
    const now = Math.max(this.lastSeen, nowMs);
    const dt = now - this.lastSeen;
    if (dt >= LOST && (this.charged || this.novaCharged)) this.reset();
    if (dt > GRACE) {
      this.track = null;
      if (!this.charged && !this.novaCharged) this.point = null;
      this.clearMotion();
    }
    if (this.latch && now - this.latch.last > GRACE) this.latch = null;
    if (this.hold && now - this.hold.last > GRACE) this.hold = null;
    const visible = hands.map(lm => describe(lm, aspect)).filter(Boolean);
    if (this.novaCharged) return this.followNova(visible, now, aspect);
    const wide=this.wideHands(visible,now,aspect);
    if (wide) return wide;
    if (!this.charged && visible.length<2 && !silhouette && now<this.singleAfter) return this.pending();
    // Allow a hand to disappear briefly during a two-hand transition without
    // reinterpreting the remaining fingers as a one-hand pose.
    const personal = this.profile.void || this.profile.snap || this.profile.domain || this.profile.nova;
    if (this.profile.snap && (visible.length !== 1 || silhouette)) this.pinch = null;
    if (personal && this.charged && (visible.length !== 1 || silhouette)) return this.report();
    if (personal && !this.charged) {
      if (visible.length === 2 || silhouette) {
        this.singleAfter = now + 360;
        this.pinch = null;
        if (this.hold?.name === 'shield' || this.hold?.name === 'void') this.hold = null;
      }
      if (visible.length < 2 && now < this.singleAfter && (!silhouette || this.profile.domain))
        return this.pending();
    }
    if (!this.charged && visible.length < 2 && silhouette && !visible[0]?.open &&
        Number.isFinite(silhouette.x) && Number.isFinite(silhouette.y)) {
      // The clasp itself may look like a single pinching hand. Never let
      // that pinch arm a projectile when we have a two-wrist silhouette.
      this.pinch = this.track = null;
      this.point = silhouette;
      this.lastSeen = now;
      if (this.latch?.name === 'domain') this.latch.last = now;
      if (now < this.readyAt || this.latch?.name === 'domain') return this.report();
      return this.holdPose('domain', now);
    }
    if (!visible.length) return this.pending();

    let [a, b] = visible;
    const paired = b && !this.charged;
    // Do not reinterpret an occluded second hand as a shield or snap.
    const previous = this.hold?.name ?? this.latch?.name;
    if (!paired && (previous === 'domain' || previous === 'nova')) return this.pending();
    if (b && this.track && distance(b.center, this.track.center, aspect) <
        distance(a.center, this.track.center, aspect)) [a, b] = [b, a];
    // A new seal must cancel a partially armed snap before the raised
    // middle finger is interpreted as a release, including while charged.
    const model = this.profile.void;
    const one = !b && !silhouette;
    const sealLike = one && (voidPose(a,aspect) || (model && captureVoid(a,aspect)));
    // A seal-like release must not fire a snap, even if it misses the
    // personal template. Require a fresh hold after thumb contact.
    if (model && (this.pinch || a.gap<.48)) this.voidAfter=now+320;
    if (sealLike) this.pinch=null;
    const singleSeal = sealLike && now>=this.voidAfter && (!model || voidPose(a,aspect,model));
    if (model && !singleSeal && this.hold?.name==='void') this.hold=null;
    const pose = paired ? classifyPair(this.profile,a,b,aspect,pairPose(a,b,aspect))
      : this.charged ? null
      : singleSeal ? 'void'
      : !this.focus && a.open ? 'shield' : null;
    if (personal && paired && !pose) this.hold = null;
    const target = paired ? midpoint(a.center, b.center) : pose ? a.center : a.aim;
    const lostTrack = !this.track || distance(a.center, this.track.center, aspect) >
      2.6 * Math.max(a.size, this.track.size) ||
      Math.max(a.size, this.track.size) > 1.9 * Math.min(a.size, this.track.size);
    if (lostTrack || paired) this.pinch = null;
    if (this.hold?.name === 'void' && (lostTrack || paired ||
        distance(a.center, this.hold.anchor, aspect) > .85 * a.size)) this.hold = null;
    // When only a distant hand remains, wait for the active hand to reappear.
    if (lostTrack && this.charged && this.track) return this.report();
    if (lostTrack && this.hold?.name === 'shield') this.hold = null;
    this.point = smoothPoint(lostTrack ? null : this.point, target, dt);
    this.lastSeen = now;
    this.track = a;

    // Keep a completed pose latched until released. Missing landmarks may
    // delay a cast for a few frames, but cannot complete a cast on their own.
    if (pose && pose === this.latch?.name) this.latch.last = now;
    if (now < this.readyAt || this.latch?.name === pose) return this.report();
    if (!paired && !sealLike) {
      if (this.snap(a, now)) return this.cast(this.charged ? 'fire' : 'summon', now);
      if (this.pinch) {
        this.hold = null;
        return this.report(this.charged ? 'fire' : 'summon',
          Math.min(0.9, 0.2 + (now - this.pinch.start) / 100));
      }
    }
    if (!pose) return this.pending();
    const result = this.holdPose(pose, now);
    if (result.event === 'nova') this.thrust.push(thrustSample(a, b, now, aspect));
    return result;
  }

  holdPose(pose, now) {
    if (this.hold?.name !== pose) this.hold = { name: pose, start: now, anchor: this.track?.center };
    this.hold.last = now;
    if (now - this.hold.start >= HOLD[pose]) return this.cast(pose, now);
    return this.pending();
  }

  pending() {
    const h = this.hold;
    return h ? this.report(h.name, clamp((h.last - h.start) / HOLD[h.name])) : this.report();
  }
}
