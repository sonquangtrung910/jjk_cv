import { voidFeedback } from './void-pose.mjs'
// Visual feedback only. Scores describe the current pose, separate from
// the dwell time, release velocity and cooldown required for an actual cast.
import { clamp, describe, distance } from './geometry.mjs'
import { pairPose } from './gestures.mjs'
import { classifyPair, contactMatches, difference, pairShape, snapShape } from './personal.mjs'

export const names = {snap:'Búng tay',domain:'Ấn V1',void:'Ấn V2',nova:'Nhật Thực'}
const fingers = {4:'cái',8:'trỏ',12:'giữa',16:'áp út',20:'út'}
const tips = [8,12,16,20]
function assess(kind, hands, aspect, profile, pose) {
  const snap = kind==='snap'
  const model = profile[kind]
  const [a,b] = hands
  const marks = new Map()
  const need = snap ? 'Chỉ đưa một tay vào khung hình.' : 'Tách hai cổ tay để thấy đủ hai tay.'
  if (!a || snap === Boolean(b)) return {
    score:null, marks, message: !a ? 'Đưa '+(snap?'một':'hai')+' tay vào khung hình.' : need
  }
  for (const h of hands) {
    if (h.size<.057 || [0,4,...tips].some(i=>{
      const {x,y}=h.lm[i]
      return x<0 || x>1 || y<0 || y>1
    })) return {score:null,marks,message:'Giữ trọn cổ tay và các đầu ngón trong khung hình.'}
  }

  const issues=[]
  let penalty=0
  function check(error, weight, text, ...locations) {
    if (error<=0) return
    penalty+=weight*clamp(error)
    if (error<.12) return
    for (const [h,...indices] of locations) {
      if (!marks.has(h.lm)) marks.set(h.lm,new Set())
      for (const i of indices) marks.get(h.lm).add(i)
    }
    issues.push({text,priority:weight*clamp(error)})
  }
  function finger(h,tip,error,weight,action) {
    const side=b ? (h===a?'Bên trái · ':'Bên phải · ') : ''
    check(error,weight,side+action+' ngón '+fingers[tip],[h,tip])
  }
  const shape=snap ? snapShape(a) : pairShape(a,b,aspect)
  const sample=snap ? model?.shape : model
  const matches=snap ? contactMatches(model,a) : pose===kind
  if (snap) {
    const gap=sample ? Math.min(.45,sample[0]+.045) : .15
    check((a.gap-gap)/.62,55,'Chạm đầu ngón cái và ngón giữa',[a,4,12])
    for (const [tip,val,target] of [[4,a.thumb,sample?.[1]],[12,a.middle,sample?.[2]]]) {
      finger(a,tip,((target ? target-.18 : .88)-val)/.42,19,'Duỗi thêm')
      finger(a,tip,(val-(target ? target+.18 : 1.46))/.46,16,'Co nhẹ')
    }
    for (const [tip,index] of [[8,3],[16,4],[20,5]]) {
      const reach=a.reach[tip/4-2]
      if (sample) {
        const delta=reach-sample[index]
        finger(a,tip,(Math.abs(delta)-.26)/.53,9,delta>0?'Gập bớt':'Duỗi thêm')
      } else if (tip!==8) finger(a,tip,(reach-1.19)/.55,10,'Gập bớt')
    }
  } else {
    const seal=kind==='domain'
    const [span,gap]=shape
    const aim=sample?.[0]
    const lo=aim ? aim-.33 : seal ? .55 : .86
    const hi=aim ? aim+.33 : seal ? 2.2 : 2.45
    check(Math.max(lo-span,span-hi)/.9,22,span<lo?'Tách hai lòng bàn tay':'Đưa hai lòng bàn tay gần nhau')
    check((.78-Math.min(a.size,b.size)/Math.max(a.size,b.size))/.3,20,'Giữ hai bàn tay cách camera ngang nhau')
    if (seal) {
      check((gap-(sample ? sample[1]+.12 : .28))/.95,32,'Chụm hai đầu ngón trỏ',[a,8],[b,8])
    } else if (sample) {
      const delta=gap-sample[1]
      check((Math.abs(delta)-.47)/.8,14,delta>0?'Khép hai ngón trỏ gần hơn':'Tách hai ngón trỏ',[a,8],[b,8])
    }
    for (const h of hands) {
      for (const [i,tip] of tips.entries()) {
        const extension=h.reach[i]-distance(h.lm[0],h.lm[tip-3],aspect)/h.size
        if (seal && tip===8 && !h.raised.includes(8)) {
          finger(h,8,1,22,'Dựng thẳng')
        } else if (sample) {
          // Paired profiles store mean reach. Only flag the hand deviating
          // on the same side of the target as the overall discrepancy.
          const delta=h.reach[i]-sample[i+2]
          if (Math.sign(delta)===Math.sign(shape[i+2]-sample[i+2]))
            finger(h,tip,(Math.abs(delta)-.21)/.46,11,delta>0?'Gập bớt':'Duỗi thêm')
        } else if (seal && tip!==8) {
          finger(h,tip,(extension-.17)/.55,10,'Gập')
        } else if (!seal) {
          finger(h,tip,(.23-extension)/.36,11,'Mở thêm')
        }
      }
    }
  }
  // Reuse the calibrated recognition distance. A high score cannot bypass
  // a rejected pose, e.g. an ambiguous match between the two templates.
  if (sample) penalty=Math.max(penalty,Math.max(0,difference(shape,sample,kind)-.12)*33)
  const score=Math.min(matches ? 100 : 74, Math.round(100*clamp(1-penalty/100)))
  const fallback = matches ? (snap?'Giữ chạm, rồi búng nhanh.':kind==='domain'?'Giữ yên hai ngón trỏ.':'Giữ hai tay như ôm bóng.') :
    (snap?'Hơi nghiêng tay để lộ ngón cái và giữa.':kind==='domain'?'Dựng hai ngón trỏ, gập các ngón còn lại.':'Khum hai tay, mở nhẹ các ngón.')
  const message=issues.sort((x,y)=>y.priority-x.priority).slice(0,2).map(x=>x.text).join('  •  ') || fallback
  return {score,marks,message}
}

export function evaluateHands(raw,aspect,profile={}) {
  const hands=raw.map(lm=>describe(lm,aspect)).filter(Boolean).sort((a,b)=>a.center.x-b.center.x)
  const [a,b]=hands
  const pose=b ? classifyPair(profile,a,b,aspect,pairPose(a,b,aspect)) : null
  const results={}
  for (const key of Object.keys(names)) {
    if (key==='void') results.void=b ? {score:null, marks:new Map(), message:'Chỉ đưa một tay vào khung hình.'} : voidFeedback(a,aspect,profile.void)
    else results[key]=assess(key,hands,aspect,profile,pose)
  }
  return results
}

// Only one selected gesture paints corrections, even when all scores are visible.
export function scorePanel(container, tip, select) {
  const rows={}
  let last=-Infinity, target='', previous='', successUntil=0
  for (const [key,name] of Object.entries(names)) {
    const button=document.createElement('button')
    button.dataset.kind=key
    button.innerHTML='<span>'+name+'<small></small></span><b>—</b><i></i>'
    button.onclick=()=>select(key)
    container.append(button)
    rows[key]=button
  }
  function reset() {
    last=-Infinity
    successUntil=0
    previous=target=''
    tip.textContent='Đưa tay vào khung hình để xem gợi ý.'
    for (const button of Object.values(rows)) {
      button.querySelector('b').textContent='—'
      button.style.setProperty('--match','0%')
      button.removeAttribute('data-level')
      button.setAttribute('aria-pressed','false')
    }
  }
  function update(hands,aspect,profile,time,chosen,event) {
    if (event==='summon'||event==='fire') successUntil=time+550
    const results=evaluateHands(hands,aspect,profile)
    let key=chosen
    if (!key) {
      const pair=hands.length===2 ? ['domain','nova'] : ['snap','void']
      key=results[pair[0]].score>=results[pair[1]].score ? pair[0] : pair[1]
      if (pair.includes(previous) && results[previous].score+7>=results[key].score) key=previous
      if (hands.length===1 && time<successUntil) key='snap'
      previous=key
    }
    const success=key==='snap' && time<successUntil && hands.length===1
    if (key!==target || time-last>=75 || !hands.length || success || time<last) {
      last=time
      target=key
      for (const [id,button] of Object.entries(rows)) {
        const score=results[id].score
        const text=score==null?'—':score+'%'
        const number=button.querySelector('b')
        if (number.textContent!==text) {
          number.textContent=text
          button.style.setProperty('--match',score==null?'0%':text)
          button.dataset.level=score==null?'':score>=85?'good':score>=60?'mid':'low'
        }
        const value=String(id===key && Boolean(chosen || hands.length))
        if (button.getAttribute('aria-pressed')!==value) button.setAttribute('aria-pressed',value)
      }
      const message=success?'Đã nhận cú búng nhanh.':!chosen && !hands.length?'Đưa tay vào khung hình để xem gợi ý.':results[key].message
      if (tip.textContent!==message) tip.textContent=message
    }
    return success ? null : results[key].marks
  }
  reset()
  return {rows,reset,update}
}
