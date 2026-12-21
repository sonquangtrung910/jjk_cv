import test from 'node:test';
import assert from 'node:assert/strict';
import { Gestures } from '../gestures.mjs';
import { describe } from '../geometry.mjs';
import { voidFeedback, voidPose, voidScore } from '../void-pose.mjs';
import { Capture, readProfile } from '../personal.mjs';

// Synthetic, projected landmarks. Change aspect, handedness and palm size
// independently so gesture tests use exactly the camera's input contract.
function hand(pose, { x = 0.5, y = 0.7, size = 0.15, aspect = 16 / 9, sign = 1, gap = 0.08 } = {}) {
  const point = (u, v) => ({ x: x + u * sign * size / aspect, y: y - v * size, z: 0 });
  const p = [
    point(0, 0), point(0.28, 0.3), point(0.45, 0.5), point(0.6, 0.75), point(0.8, 0.9)
  ];
  for (const [i, u] of [0.28, 0, -0.25, -0.5].entries()) {
    const raised = pose === 'open' || (pose === 'seal' && i === 0) ||
      (['v','crossed','joined'].includes(pose) && i < 2) || (pose === 'snap' && i === 0);
    const h = [0.95, 1, 0.95, 0.8][i];
    p.push(point(u, h), point(u * 1.15, h + 0.35));
    if (pose === 'cup') p.push(point(u * 1.25, h + 0.46), point(u * 1.2, h + 0.32));
    else if (raised) p.push(point(u * 1.3, h + 0.6), point(u * 1.6, h + 0.8));
    else p.push(point(u, h + 0.1), point(u, h - 0.2));
  }
  if (pose === 'pinch' || pose === 'curl') {
    p[4] = point(0.25, 1.17);
    p[12] = pose === 'pinch' ? point(0.25 - gap, 1.17) : point(0.25, 0.73);
  }
  if (pose === 'crossed' || pose === 'joined') {
    p[4] = point(-.14, .68);
    p[7] = point(.21, 1.54);
    p[8] = point(pose === 'crossed' ? -.04 : .26, 1.75);
    p[11] = point(.09, 1.56);
    p[12] = point(pose === 'crossed' ? .30 : .09, 1.88);
  }
  if (pose === 'fist') p[4] = point(0, 0.68);
  return p;
}

const seal = [hand('seal', { x: 0.44 }), hand('seal', { x: 0.56, sign: -1 })];
const spread = [hand('open', { x: 0.26 }), hand('open', { x: 0.74, sign: -1 })];
const pair = ({ x = 0.5, span = 0.17, size = 0.15, pose = 'open', aspect } = {}) =>
  [hand(pose, { x: x - span / 2, size, aspect }), hand(pose, { x: x + span / 2, size, aspect, sign: -1 })];
const pinch = [hand('pinch')], snap = [hand('snap')], open = [hand('open')];
const hold = (g, hands, start, end, step = 50) => {
  const events = [];
  for (let t = start; t <= end; t += step) {
    const state = g.update(hands, t);
    if (state.event) events.push([t, state.event]);
  }
  return events;
};

test('domain wins over one-hand cues and does not repeat until released', () => {
  const g = new Gestures();
  assert.deepEqual(hold(g, seal, 0, 2200), [[650, 'domain']]);
  hold(g, [], 2250, 2500);
  assert.deepEqual(hold(g, seal.toReversed(), 2550, 3300), [[3200, 'domain']]);
});

test('brief occlusion pauses feedback, long loss resets the seal', () => {
  const g = new Gestures();
  hold(g, seal, 0, 550);
  const a = g.update([seal[0]], 600);
  const b = g.update([], 650);
  assert.equal(a.candidate, 'domain');
  assert.equal(a.progress, b.progress);
  assert.equal(b.event, null);
  assert.equal(g.update(seal, 700).event, 'domain');
  g.reset();
  hold(g, seal, 0, 500);
  assert.equal(g.update([], 750).candidate, null);
  assert.equal(g.update(seal, 800).progress, 0);
});

test('two relaxed fists, distant index tips and one raised finger never cast', () => {
  const g = new Gestures();
  for (const hands of [[hand('fist'), hand('fist')], [hand('seal', { x: 0.2 }), seal[1]], [seal[0]]]) {
    assert.deepEqual(hold(g, hands, 0, 1000), []);
    g.reset();
  }
});

test('only a nearby pair of open or cupped hands charges nova, not distant palms', () => {
  const g = new Gestures();
  assert.deepEqual(hold(g, open, 0, 1000), [[600, 'shield']]);
  assert.deepEqual(hold(g, spread, 1050, 2100), []);
  for (const pose of ['open', 'cup']) {
    g.reset();
    assert.deepEqual(hold(g, pair({ pose }), 0, 1500), [[500, 'nova']]);
    const status = g.update(pair({ pose }), 1550);
    assert.equal(status.novaCharged, true);
    assert.equal(status.charged, false);
  }
});

test('a temporarily hidden second hand does not interrupt nova or arm a one-hand spell', () => {
  const g = new Gestures();
  const near = pair();
  hold(g, near, 0, 350);
  assert.equal(g.update([near[1]], 400).candidate, 'nova');
  assert.equal(g.update([near[1]], 450).candidate, 'nova');
  assert.equal(g.update(near, 500).event, 'nova');
  g.reset();
  hold(g, seal, 0, 500);
  assert.equal(g.update(pinch, 550).candidate, 'domain');
  assert.equal(g.update(pinch, 600).candidate, 'domain');
  assert.equal(g.update(snap, 650).event, null);
  assert.equal(g.update(seal, 700).event, 'domain');
});

test('nova follows the midpoint, accepts a quick two-palm push, and waits for release', () => {
  const g = new Gestures();
  const near = pair();
  hold(g, near, 0, 700);
  const moving = g.update(pair({ x:.63 }).toReversed(), 750);
  assert.ok(moving.point.x > .59 && moving.point.x < .63);
  assert.equal(moving.event, null);
  assert.equal(g.update(pair({ x:.64, size:.17 }), 800).event, null);
  const far = pair({ x:.64, size:.20 });
  assert.equal(g.update(far, 850).event, null);
  const beam = g.update(far.toReversed(), 900);
  assert.equal(beam.event, 'beam');
  assert.equal(beam.novaCharged, false);
  assert.deepEqual(hold(g, far, 950, 4300), []);
  hold(g, [], 4350, 4650);
  assert.deepEqual(hold(g, near, 4700, 5500), [[5200, 'nova']]);
});

test('an intentional fast spread after charging works at different aspect ratios', () => {
  for (const aspect of [9/16, 4/3, 16/9]) {
    const g = new Gestures();
    const hands = width => pair({ span: width / aspect, aspect });
    for (let t = 0; t <= 800; t += 80) g.update(hands(.21), t, aspect);
    assert.equal(g.novaCharged, true);
    assert.equal(g.update(hands(.30), 880, aspect).event, null);
    assert.equal(g.update(hands(.40), 960, aspect).event, null);
    assert.equal(g.update(hands(.46), 1040, aspect).event, 'beam');
  }
});

test('nova ignores small tremors, a depth outlier, single-palm growth and slow spreading', () => {
  const g = new Gestures();
  hold(g, pair(), 0, 800);
  for (let i = 0; i <= 30; i++) {
    const hands = pair({ size:.15 + (i % 3) * .005, span:.17 + .01*i });
    if (i === 16) hands[0] = hand('open', { size:.21, x:.5 - (.17 + .01*i)/2 });
    if (i === 22) hands.reverse();
    assert.equal(g.update(hands, 850 + 50*i).event, null);
  }
  assert.equal(g.update(pair({ size:.22, span:.48 }), 2400).event, null);
  assert.deepEqual(hold(g, spread, 2450, 2800), []);
  const uneven = [hand('open', { x:.26, size:.23 }), spread[1]];
  assert.deepEqual(hold(g, uneven, 2850, 3400), []);
  assert.equal(g.novaCharged, true);
});

test('a missing palm cannot lead to a beam on recovery, and sustained loss expires the orb', () => {
  const g = new Gestures();
  hold(g, pair(), 0, 800);
  const previous = g.point;
  assert.deepEqual(g.update(open, 850).point, previous);
  assert.deepEqual(hold(g, pair({ size:.22 }), 900, 1300), []);
  assert.deepEqual(hold(g, open, 1350, 3250), []);
  assert.equal(g.novaCharged, true);
  assert.equal(g.update([], 3300).novaCharged, false);
  assert.equal(g.point, null);
});

test('manual nova and beam synchronize with tracking and reset cleanly', () => {
  const g = new Gestures();
  g.sync('nova', 200, { x:.45, y:.50 });
  assert.equal(g.novaCharged, true);
  assert.equal(g.update([], 300).point.x, .45);
  hold(g, pair(), 350, 600);
  assert.deepEqual(hold(g, spread, 650, 800), [[700, 'beam']]);
  g.sync('nova', 1000);
  g.sync('beam', 1100);
  assert.equal(g.novaCharged, false);
  assert.deepEqual(hold(g, pair(), 1150, 4400), []);
  g.sync('nova', 4500);
  g.sync('summon', 4600);
  assert.equal(g.novaCharged, false);
  assert.equal(g.charged, true);
  g.reset();
  assert.equal(g.charged, false);
  assert.equal(g.novaCharged, false);
});

test('snap requires sustained contact plus a fast release, not a slow stretch', () => {
  const g = new Gestures();
  assert.equal(g.update(pinch, 0).candidate, 'summon');
  assert.equal(g.update(snap, 60).event, null);
  hold(g, pinch, 350, 500);
  for (const [i, gap] of [0.35, 0.40, 0.45, 0.51, 0.57, 0.65].entries()) {
    assert.equal(g.update([hand('pinch', { gap })], 560 + 60 * i).event, null);
  }
  assert.deepEqual(hold(g, [hand('fist')], 1000, 1300), []);
  assert.equal(g.update(open, 1350).event, null);
});

test('two snaps summon and fire, with cooldown and no unrelated casts while charged', () => {
  const g = new Gestures();
  hold(g, pinch, 0, 100);
  const charged = g.update(snap, 150);
  assert.equal(charged.event, 'summon');
  assert.equal(charged.charged, true);
  assert.equal(charged.progress, 1);
  hold(g, pinch, 200, 300);
  assert.equal(g.update(snap, 350).event, null);
  assert.deepEqual(hold(g, open, 400, 1200), []);
  assert.deepEqual(hold(g, spread, 1250, 2050), []);
  assert.deepEqual(hold(g, seal, 2100, 2900), []);
  assert.equal(g.update(pinch, 2950).candidate, 'fire');
  g.update(pinch, 3000);
  const fired = g.update([hand('curl')], 3050);
  assert.equal(fired.event, 'fire');
  assert.equal(fired.charged, false);
});

test('active point follows the same hand through detector reordering, then expires', () => {
  const g = new Gestures();
  const other = hand('open', { x: 0.1 });
  hold(g, pinch, 0, 100);
  g.update(snap, 150);
  const one = g.update([other, hand('open', { x: 0.56 })], 200);
  const two = g.update([hand('open', { x: 0.62 }), other], 250);
  assert.ok(one.point.x > 0.5 && two.point.x > one.point.x);
  assert.deepEqual(g.update([other], 300).point, two.point);
  assert.equal(g.update([], 1600).charged, true);
  const lost = g.update([], 2250);
  assert.equal(lost.charged, false);
  assert.equal(lost.point, null);
});

test('forward motion assists a short second snap but cannot fire by itself', () => {
  const g = new Gestures();
  g.sync('summon', 0, { x: 0.5, y: 0.5 });
  hold(g, pinch, 450, 550);
  assert.equal(g.update([hand('pinch', { size: 0.18 })], 600).event, null);
  assert.equal(g.update([hand('pinch', { gap: 0.49, size: 0.18 })], 650).event, 'fire');
});

test('mixed keyboard and camera casts keep charge and cooldown in sync', () => {
  const g = new Gestures();
  g.sync('summon', 0, { x: 0.2, y: 0.3 });
  assert.deepEqual(g.update([], 100).point, { x: 0.2, y: 0.3 });
  hold(g, pinch, 500, 600);
  assert.equal(g.update(snap, 655).event, 'fire');
  hold(g, pinch, 1100, 1200);
  assert.equal(g.update(snap, 1250).event, 'summon');
  g.sync('fire', 1300);
  assert.equal(g.update(pinch, 1350).charged, false);
  assert.equal(g.update(pinch, 1750).candidate, 'summon');
  g.reset();
  assert.equal(g.update(snap, 1800).event, null);
});

test('snap recognition scales to both hands, low frame rates and portrait crops', () => {
  for (const aspect of [9 / 16, 4 / 3, 16 / 9]) for (const sign of [-1, 1]) {
    const g = new Gestures();
    const opts = { aspect, sign, size: sign === -1 ? 0.10 : 0.21 };
    g.update([hand('pinch', opts)], 0, aspect);
    g.update([hand('pinch', opts)], 85, aspect);
    assert.equal(g.update([hand('snap', opts)], 170, aspect).event, 'summon');
  }
});

test('one-hand seal works crossed or joined, with either hand and camera orientation', () => {
  for (const aspect of [9/16,4/3,16/9]) for (const sign of [-1,1]) {
    for (const pose of ['crossed','joined']) {
      const g = new Gestures({},true);
      const hands = [hand(pose,{aspect,sign,size:sign===1 ? .10 : .22})];
      const h = describe(hands[0],aspect);
      assert.equal(voidPose(h,aspect),true);
      assert.ok(voidScore(h,aspect)>=95);
      for(let t=0;t<700;t+=100) {
        const f=g.update(hands,t,aspect);
        assert.equal(f.event,null);
        assert.equal(f.candidate,'void');
        assert.equal(f.progress,t/700);
      }
      assert.equal(g.update(hands,700,aspect).event,'void');
      for(let t=800;t<2250;t+=100) assert.equal(g.update(hands,t,aspect).event,null);
      g.update([],2500,aspect);
      for(let t=2600;t<3300;t+=100) assert.equal(g.update(hands,t,aspect).event,null);
      assert.equal(g.update(hands,3300,aspect).event,'void');
    }
  }
});

test('a spread V, a moving hand, clipped fingers and two-hand transitions cannot cast the one-hand seal', () => {
  const g = new Gestures();
  const v = [hand('v')];
  assert.deepEqual(hold(g,v,0,1200),[]);
  for (let i=0;i<10;i++) {
    const frame=g.update([hand('v',{x:.2+i*.065})],1250+50*i);
    assert.equal(frame.candidate,null);
    assert.equal(frame.event,null);
  }
  for(let i=0;i<24;i++)
    assert.equal(g.update([hand('joined',{x:.23+i*.021})],1800+50*i).event,null);
  g.reset();
  const cut = hand('crossed',{y:.2});
  assert.equal(voidFeedback(describe(cut,16/9)).score,null);
  assert.deepEqual(hold(g,[cut],0,1000),[]);
  const crossed=[hand('crossed')];
  assert.deepEqual(hold(g,crossed,1300,1900),[]);
  assert.equal(g.update([crossed[0],hand('fist')],1950).candidate,null);
  assert.equal(g.update(crossed,2000).progress,0);
  assert.deepEqual(hold(g,seal,2050,2900),[[2700,'domain']]);
});

test('raising a crossed pair cancels a pinch without firing a charged orb', () => {
  const crossed=[hand('crossed')];
  const g=new Gestures();
  hold(g,pinch,0,100);
  assert.deepEqual(hold(g,crossed,150,1000),[[850,'void']]);
  g.sync('summon',1200);
  hold(g,pinch,1700,1850);
  assert.deepEqual(hold(g,crossed,1900,2800),[]);
  assert.equal(g.charged,true);
  g.sync('void',3000);
  assert.deepEqual(hold(g,crossed,3050,4400),[]);
});

test('one-hand feedback targets the raised or folded fingers that need correction',()=>{
  const wrong=hand('joined');
  wrong[16]=open[0][16];
  const feedback=voidFeedback(describe(wrong,16/9));
  assert.ok(feedback.score<75);
  assert.equal(feedback.marks.get(wrong).has(16),true);
  assert.match(feedback.message,/áp út/);
  const wide=hand('v');
  assert.deepEqual([...voidFeedback(describe(wide,16/9)).marks.get(wide)],[8,12]);
});

test('invalid frames are ignored instead of producing a NaN anchor', () => {
  const g = new Gestures();
  assert.equal(g.update([null, []], 0).point, null);
  const broken = hand('open');
  broken[8].x = Number.NaN;
  assert.equal(g.update([broken], 100).candidate, null);
});

const widePinch = [hand('pinch', {gap:.42})];
const wideNova = pair({span:.26});
function learn(kind, hands) {
  const sample = new Capture(kind);
  let t = 0;
  const feed = (pose,n) => {
    for (let i=0;i<n;i++,t+=50) sample.update(pose,t,16/9);
  };
  for (let rep=0;rep<sample.total;rep++) {
    feed(hands,kind === 'snap' ? 5 : 17);
    if (kind === 'snap') feed(snap,3);
    feed([],9);
  }
  assert.ok(sample.result,kind);
  return sample.result;
}

test('a learned snap adjusts contact distance and requires two consecutive release frames', () => {
  const profile = {snap:learn('snap',widePinch)};
  const g = new Gestures(profile);
  const standard = new Gestures();
  hold(standard,widePinch,0,150);
  assert.deepEqual(hold(standard,snap,200,350),[]);
  hold(g,widePinch,0,150);
  assert.deepEqual(hold(g,snap,200,350),[[250,'summon']]);
  hold(g,widePinch,750,950);
  assert.deepEqual(hold(g,snap,1000,1200),[[1050,'fire']]);
  for (const interruption of [[],seal,[hand('snap',{size:.23})]]) {
    g.reset();
    hold(g,widePinch,0,150);
    assert.equal(g.update(snap,200).event,null);
    assert.equal(g.update(interruption,230).event,null);
    assert.deepEqual(hold(g,snap,260,400),[]);
  }
  g.reset();
  hold(g,widePinch,0,150);
  assert.deepEqual(hold(g,snap,330,500),[]);
  g.reset();
  hold(g,widePinch,0,140,70);
  assert.deepEqual(hold(g,snap,210,280,70),[[280,'summon']]);
});

test('learned pair is scale and order invariant and rejects a generic but different pose', () => {
  const g = new Gestures({domain:learn('domain',seal),nova:learn('nova',wideNova)});
  assert.deepEqual(hold(new Gestures(),wideNova,0,1000),[]);
  assert.deepEqual(hold(g,pair({span:.12}),0,1000),[]);
  assert.deepEqual(hold(g,seal.toReversed(),1100,1900),[[1750,'domain']]);
  assert.deepEqual(hold(g,pair({size:.12,span:.208}).toReversed(),2400,3400),[[2900,'nova']]);
  g.reset();
  for (let t=0;t<=1000;t+=50)
    assert.equal(g.update(pinch,t,16/9,{x:.5,y:.4}).event,null);
  assert.deepEqual(hold(g,snap,1050,1200),[]);
});

test('focus mode filters shield while retaining a learned seal', () => {
  const g = new Gestures({domain:learn('domain',seal)},true);
  assert.deepEqual(hold(g,open,0,1100),[]);
  for (let i=0;i<6;i++)
    assert.equal(g.update([hand('v',{x:.2+i*.1})],1200+i*40).event,null);
  assert.deepEqual(hold(g,seal,1600,2400),[[2250,'domain']]);
});

test('training rejects partial hands, wrong gesture, uninterrupted holds and invalid stored data', () => {
  const sample = new Capture('nova');
  for(let t=0;t<900;t+=50) sample.update([open[0]],t,16/9);
  for(let t=900;t<1800;t+=50) sample.update(seal,t,16/9);
  assert.equal(sample.records.length,0);
  for(let t=1800;t<4800;t+=50) sample.update(wideNova,t,16/9);
  assert.equal(sample.records.length,1);
  assert.equal(sample.result,undefined);
  const valid = learn('domain',seal);
  assert.deepEqual(readProfile({domain:valid,nova:[1,2,NaN],snap:{shape:valid,delta:-1}}),{domain:valid});
});

import { evaluateHands } from '../coach.mjs';
test('pose feedback identifies individual fingers and missing hands',()=>{
  const score=(hands,profile)=>evaluateHands(hands,16/9,profile);
  assert.equal(score([]).snap.score,null);
  assert.equal(score(open).domain.score,null);
  assert.ok(score(pinch).snap.score>score(open).snap.score);
  assert.ok(score(open).snap.marks.get(open[0]).has(12));
  assert.ok(score(seal).domain.score>score(seal).nova.score);
  const mixed=[seal[0],hand('open',{x:.56,sign:-1})];
  const report=score(mixed.toReversed()).domain;
  assert.ok(report.marks.get(mixed[1]).has(16));
  assert.match(report.message,/Bên phải/);
  assert.ok(score(pair()).nova.score>score(pair()).domain.score);
  assert.ok(score(wideNova,{nova:learn('nova',wideNova)}).nova.score>score(wideNova).nova.score);
});

test('personal V2 separates crossed and joined poses and blocks snap transitions',()=>{
  const crossed=[hand('crossed')],joined=[hand('joined')];
  const profile=readProfile({void:learn('void',crossed),snap:learn('snap',pinch)});
  assert.equal(profile.void.length,6);
  const g=new Gestures(profile);
  assert.deepEqual(hold(g,joined,0,1000),[]);
  assert.deepEqual(hold(g,pinch,1100,1300),[]);
  assert.deepEqual(hold(g,joined,1350,2250),[]);
  assert.deepEqual(hold(g,pinch,2300,2500),[]);
  assert.deepEqual(hold(g,crossed,2550,3350),[]);
  assert.deepEqual(hold(g,crossed,3400,4000).map(x=>x[1]),['void']);
  g.reset();
  hold(g,pinch,0,150);
  assert.deepEqual(hold(g,snap,200,450),[[250,'summon']]);
  assert.deepEqual(hold(g,crossed,500,1500),[]);
  assert.deepEqual(readProfile({void:[1,2]}),{});
});
test('V2 capture refuses pinches, two hands and a changed second sample',()=>{
  const c=new Capture('void');
  let time=0;
  const feed=hands=>{for(let i=0;i<20;i++) c.update(hands,time+=50,16/9)};
  feed(pinch);feed(seal);assert.equal(c.records.length,0);
  feed([hand('joined')]);feed([]);feed([hand('crossed')]);
  assert.equal(c.records.length,1);
  feed([]);feed([hand('joined')]);assert.ok(c.result);
});

test('wide open palms hold two barriers, respecting focus and nearby nova',()=>{
  const g=new Gestures();
  hold(g,spread,0,550);
  const shield=g.update(spread.toReversed(),600);
  assert.equal(shield.event,'shield');
  assert.ok(shield.points[0].x<shield.points[1].x);
  assert.deepEqual(hold(g,spread,650,1700),[]);
  assert.deepEqual(hold(new Gestures({},true),spread,0,1000),[]);
  assert.deepEqual(hold(new Gestures(),pair(),0,900),[[500,'nova']]);
});
test('double snap requires two releases and fires both despite detector reordering',()=>{
  const both=pose=>pair({pose,span:.48});
  const g=new Gestures({snap:learn('snap',pinch),void:learn('void',[hand('joined')])});
  hold(g,both('pinch'),0,150);
  const partial=[both('snap')[0],both('pinch')[1]];
  assert.deepEqual(hold(g,partial,200,300),[]);
  g.update(both('snap'),350);
  const result=g.update(both('snap').toReversed(),400);
  assert.equal(result.event,'summon');
  assert.equal(result.points.length,2);
  assert.deepEqual(hold(g,both('pinch'),900,1050),[]);
  assert.deepEqual(hold(g,snap,1100,1400),[]);
  hold(g,both('pinch'),1500,1700);
  assert.deepEqual(hold(g,both('snap'),1750,2000),[[1800,'fire']]);
  g.reset();
  hold(g,both('pinch'),0,150);
  assert.deepEqual(hold(g,partial,200,600),[]);
  assert.deepEqual(hold(g,both('snap'),650,900),[]);
});
