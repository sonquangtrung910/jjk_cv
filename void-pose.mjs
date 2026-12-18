import { clamp, distance, midpoint } from './geometry.mjs'

// One upright hand. Test fingertip separation across the fingers, not across
// the frame: the middle fingertip often sits higher and the wrist may tilt.
function match(hand, aspect, feedback) {
  if (!hand) return false
  const {lm, size} = hand
  if (size < .057 || [0,4,8,12,16,20].some(i =>
    lm[i].x < 0 || lm[i].x > 1 || lm[i].y < 0 || lm[i].y > 1)) {
    if (feedback) feedback.message='Giữ trọn cổ tay và các đầu ngón trong hình.'
    return false
  }

  const base = midpoint(lm[5], lm[9])
  const tip = midpoint(lm[8], lm[12])
  const dx = (tip.x-base.x)*aspect, dy = base.y-tip.y
  const length = Math.max(Math.hypot(dx,dy), .001)*size
  const across = (i,j) => ((lm[i].x-lm[j].x)*aspect*dy + (lm[i].y-lm[j].y)*dx)/length
  const lateral = across(8,12), knuckles = across(5,9)
  const crossed = Math.abs(knuckles) > .07 && lateral*knuckles < 0
  const sideLimit = crossed ? .50 : .30
  const indexUp = Math.min((lm[0].y-lm[8].y)/size-1.20, (lm[5].y-lm[8].y)/size-.38)
  const middleUp = Math.min((lm[0].y-lm[12].y)/size-1.20, (lm[9].y-lm[12].y)/size-.38)
  // A resting fingertip may point toward the camera. Measure against its own
  // knuckle rather than assuming all four fingers are equally long.
  const ring = hand.reach[2] - distance(lm[0],lm[13],aspect)/size
  const pinky = hand.reach[3] - distance(lm[0],lm[17],aspect)/size
  const apart = Math.max(Math.abs(lateral)-sideLimit, distance(lm[8],lm[12],aspect)/size-.62)
  const ok = indexUp>=0 && middleUp>=0 && apart<=0 && ring<.26 && pinky<.26 &&
    hand.gap>.48 && !hand.open && !hand.cupped
  if (!feedback) return ok

  const problems=[]
  let penalty=0
  function check(error, weight, message, ...fingers) {
    penalty += weight * clamp(error)
    if (error < .35) return
    problems.push({message, weight:weight*clamp(error)})
    if (!feedback.marks.has(lm)) feedback.marks.set(lm,new Set())
    for (const finger of fingers) feedback.marks.get(lm).add(finger)
  }
  check((.15-indexUp)/.48,24,'Dựng ngón trỏ',8)
  check((.15-middleUp)/.48,24,'Dựng ngón giữa',12)
  check((apart+.09)/.29,27,'Chụm hoặc bắt chéo ngón trỏ và giữa',8,12)
  check((ring-.08)/.49,17,'Gập ngón áp út',16)
  check((pinky-.08)/.49,17,'Gập ngón út',20)
  check((.62-hand.gap)/.42,14,'Tách ngón cái khỏi ngón giữa',4,12)
  feedback.score=Math.min(ok ? 100 : 74, Math.round(100*clamp(1-penalty/100)))
  feedback.message=problems.sort((a,b)=>b.weight-a.weight).slice(0,2).map(p=>p.message).join('  •  ') ||
    (ok ? 'Giữ ấn một tay trong 0,7 giây.' : 'Chụm ngón trỏ và giữa, gập các ngón còn lại.')
  return ok
}

export function voidPose(hand, aspect=16/9) {
  return match(hand,aspect)
}

export function voidFeedback(hand, aspect=16/9) {
  const feedback={score:null,marks:new Map(),message:'Đưa một tay vào khung hình.'}
  match(hand,aspect,feedback)
  return feedback
}

export function voidScore(hand, aspect=16/9) {
  return voidFeedback(hand,aspect).score
}
