// End-to-end V2 checks with a simulated camera. Only the hand worker is
// stubbed here. The portrait, UI, gesture logic and graphics are real.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const base='http://127.0.0.1:'+(process.env.PORT || 8765)
const worker = `
const joints=[[0,0],[.17,.3],[.18,.52],[.1,.7],[-.14,.68],
 [.28,.95],[.32,1.3],[.21,1.54],[-.04,1.75],[0,1],[0,1.35],[.09,1.56],[.3,1.88],
 [-.25,.95],[-.29,1.3],[-.25,1.05],[-.25,.75],[-.5,.8],[-.58,1.15],[-.5,.9],[-.5,.6]]
const hand=joints.map(([x,y])=>({x:.34+x*.09,y:.65-y*.16,z:0}))
function duo(pose) {
 const pair=[.26,.74].map(x=>hand.map(p=>({...p,x:p.x+x-.34})))
 for (const h of pair) {
   if(pose==='open') {
     for (const i of [8,12,16,20]) {
       h[i]={...h[i-3],y:h[i-3].y-.135}
       h[i-1]={...h[i-3],y:h[i-3].y-.10}
     }
     h[20].x-=.025
   }
   if(pose==='pinch') {
     h[12]={...h[9],y:h[9].y-.03}
     h[4]={...h[12],x:h[12].x+.008}
   }
   if(pose==='release') {
     h[4]={...h[9],x:h[9].x+.07}
     h[12]={...h[9],y:h[9].y+.03}
   }
 }
 return pair
}
let visible=true
const channel=new BroadcastChannel('pose-test')
channel.onmessage=e=>visible=e.data
self.onmessage=({data})=>{
 if (data.init) return self.postMessage({ready:true})
 data.bitmap.close()
 self.postMessage({time:data.time,hands:typeof visible==='string'?duo(visible):visible?[hand]:[],seal:null})
}`
async function test(){
 const b=await chromium.launch({channel:'chrome',headless:true})
 try {
  const p=await b.newPage({viewport:{width:1366,height:768}})
  const shot=async name=>{if(process.env.VOID_SHOTS)await p.screenshot({path:process.env.VOID_SHOTS+name+'.png'})}
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{if(!req.url().startsWith(base+'/'))errors.push(req.url())})
  p.setDefaultTimeout(8000)
  const key=k=>p.keyboard.press(k), wait=ms=>p.waitForTimeout(ms)
  await p.route('**/tracker.worker.mjs',r=>r.fulfill({contentType:'text/javascript',body:worker}))
  if(process.env.PORTRAIT)await p.route('**/fixture.jpg',r=>r.fulfill({path:process.env.PORTRAIT,contentType:'image/jpeg'}))
  await p.goto(base)
  await p.waitForSelector('.spell')
  await wait(500)
  await shot('home')
  await p.click('#tryBtn')
  await p.waitForSelector('body.blue')
  await wait(530)
  await shot('opening')
  await wait(2990)
  await shot('demo')
  await key('h')
  await wait(250)
  await shot('space')
  for (const [k,label] of [['2','Lam Lôi'],['3','Tinh Giáp'],['5','Thiên Quang']]) {
    await key(k)
    assert.ok((await p.locator('#castTitle').textContent()).endsWith(label))
    await wait(1000)
    await shot(k)
    if(k!=='3') {
      await key('Space')
      await wait(350)
      assert.ok(await p.locator(k==='2'?'body.flare.blue':'body.beam.blue').count())
      await shot(k+'fire')
    }
  }
  await key('h')
  await key('1')
  assert.equal(await p.locator('body.powered:not(.blue)').count(),1)
  await key('4')
  await p.click('#powerBtn')
  await p.waitForSelector('body[data-mode=home]:not(.powered)')
  await p.evaluate(async fixture=>{
    const canvas=document.createElement('canvas')
    canvas.width=960;canvas.height=540
    const ctx=canvas.getContext('2d')
    const img=new Image()
    if(fixture){img.src='/fixture.jpg';await img.decode()}
    function draw(){
      ctx.fillStyle='#222'
      ctx.fillRect(0,0,960,540)
      if(fixture)ctx.drawImage(img,180,0,600,750)
    }
    draw()
    window.tick=setInterval(draw,33)
    navigator.mediaDevices.getUserMedia=async()=>window.stream=canvas.captureStream(30)
  },!!process.env.PORTRAIT)
  await p.click('#startBtn')
  await p.waitForSelector('body[data-mode=live].blue').catch(async err=>{
    console.error(await p.locator('body').innerText(),errors)
    throw err
  })
  await p.waitForFunction(()=>document.querySelector('#person').width===960)
  await wait(3200)
  assert.ok(parseInt(await p.locator('#liveScores [data-kind=void] b').innerText())>74)
  if(process.env.PORTRAIT) {
    const alpha=await p.locator('#person').evaluate(c=>[480,15].map(x=>c.getContext('2d').getImageData(x,260,1,1).data[3]))
    assert.ok(alpha[0]>210 && alpha[1]<25,JSON.stringify(alpha))
  }
  await shot('live')
  await key('h')
  await wait(100)
  assert.ok(await p.locator('#person').isVisible())
  assert.ok(await p.locator('#skeleton').isVisible())
  await key('h')
  await key('t')
  await p.click('#samples [data-kind=void]')
  const show=visible=>p.evaluate(visible=>{
    window.channel ??= new BroadcastChannel('pose-test')
    window.channel.postMessage(visible)
  },visible)
  await p.click('#record')
  await p.waitForFunction(()=>document.querySelector('#readout').textContent.includes('Hạ tay'))
  await show(false)
  await wait(600)
  await show(true)
  await p.waitForFunction(()=>document.querySelector('#readout').textContent.includes('Đủ mẫu'))
  await show(false)
  await wait(600)
  await show(true)
  await p.waitForFunction(()=>document.querySelector('#readout').textContent.includes('Đã nhận · Ấn V2'))
  await shot('tune')
  await show(false)
  await p.click('#applyProfile')
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('an-gioi-hand-profile-v1')).profile.void.length),6)
  await p.click('#settingsBtn')
  await p.click('label:has(#showPerson)')
  await key('Escape')
  await p.waitForFunction(()=>document.querySelector('#person').getContext('2d').getImageData(480,260,1,1).data[3]===0)
  await key('1')
  await wait(1700)
  assert.ok(await p.locator('.scene video').isVisible())
  await shot('twins')
  await p.waitForSelector('body:not(.twins).powered')
  assert.ok(await p.locator('.scene video').isVisible())
  await show('open')
  await p.waitForFunction(()=>document.querySelector('#castTitle').textContent.includes('Kính Trận · Huyền Giáp ×2'))
  await wait(800)
  await shot('dual-shield')
  await show('pinch')
  await wait(400)
  await show('release')
  await p.waitForFunction(()=>document.querySelector('#castTitle').textContent.includes('Hắc Thiểm · Xích Lôi ×2'))
  await wait(850)
  await shot('dual-snap')
  await show('pinch')
  await wait(400)
  await show('release')
  await p.waitForSelector('body.flare')
  await p.click('#exitBtn')
  assert.equal(await p.evaluate(()=>{ clearInterval(window.tick);return window.stream.active }),false)
  await p.reload()
  await key('t')
  await p.click('#samples [data-kind=void]')
  assert.equal(await p.locator('#record').innerText(),'Lấy lại mẫu')
  await p.click('#erase')
  await p.click('#applyProfile')

  assert.deepEqual(errors,[])
  console.log('V2 gesture, powers, V1 switching, portrait, calibration and teardown passed')
 } finally {await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
