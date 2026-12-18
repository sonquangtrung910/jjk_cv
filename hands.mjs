// Mirror coordinates are already provided by the worker. The calibration
// monitor letterboxes the frame, while the main stage crops it to fill.
const paths = [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]
export function drawHands(ctx, hands, aspect, contain = false, marks = null) {
  const {width:w,height:h} = ctx.canvas
  ctx.clearRect(0,0,w,h)
  const fit = contain ? Math.min : Math.max
  const height = fit(h,w/aspect), width = height*aspect
  const unit = Math.max(.7, Math.min(w,h)/650)
  ctx.save()
  ctx.lineCap='round'
  ctx.lineJoin='round'
  for (const hand of hands) {
    const pts = hand.map(p=>[w/2 + (p.x-.5)*width,h/2 + (p.y-.5)*height])
    const color = hand[0].x < .5 ? '#78e9ff' : '#a0ffcc'
    ctx.beginPath()
    for (const [start,...rest] of paths) {
      ctx.moveTo(...pts[start])
      for (const i of rest) ctx.lineTo(...pts[i])
    }
    ctx.lineWidth=4.8*unit
    ctx.strokeStyle='#06081999'
    ctx.stroke()
    ctx.strokeStyle=color
    ctx.lineWidth=2.3*unit
    ctx.stroke()
    const wrong=marks?.get(hand)
    if (wrong) for (const tip of wrong) {
      ctx.strokeStyle='#ff586b'
      ctx.lineWidth=4*unit
      ctx.beginPath()
      ctx.moveTo(...pts[tip-3])
      for (let i=tip-2;i<=tip;i++) ctx.lineTo(...pts[i])
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(...pts[tip],10*unit,0,Math.PI*2)
      ctx.lineWidth=2*unit
      ctx.stroke()
    }
    pts.forEach((p,i)=>{
      const tip=i===4 || i===12
      ctx.beginPath()
      ctx.arc(...p,unit*(tip?6.2:i%4===0?4.3:3),0,Math.PI*2)
      ctx.fillStyle=wrong?.has(i)?'#ff586b':tip?'#ff9e53':i%4===0?color:'#fff'
      ctx.fill()
      ctx.strokeStyle=tip?'#fff':'#10101d'
      ctx.lineWidth=unit*1.25
      ctx.stroke()
    })
  }
  ctx.restore()
}
