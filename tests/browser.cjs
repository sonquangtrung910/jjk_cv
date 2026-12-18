// Optional integration tests. Run with Node + Playwright and the server up.
// The camera is replaced *before* any user action. MediaPipe itself is real.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const base = 'http://127.0.0.1:' + (process.env.PORT || 8765)
async function check() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage({ viewport: {width:1280, height:720} })
    const errors = []
    page.setDefaultTimeout(5000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', req => { if (new URL(req.url()).origin !== base) errors.push(req.url()) })
    page.on('response', res => { if (!res.ok() && res.status() !== 304) errors.push(res.url()) })
    await page.goto(base)
    const state = cls => page.evaluate(key => document.body.classList.contains(key),cls)
    const title = () => page.locator('#castTitle').textContent()
    await page.click('#hideBtn')
    assert.equal(await page.locator('header').isVisible(), false)
    await page.mouse.click(620,310)
    assert.equal(await state('clean'), false)
    assert.equal(await page.locator('#audioBtn, img, .thumb, .pose').count(),0)
    assert.equal(await page.locator('#sound').isChecked(),false)
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('test', 'NotAllowedError') }
    })
    await page.click('#startBtn')
    await page.waitForSelector('#failure[open]')
    await page.click('#fallback')
    await page.waitForSelector('body[data-mode="demo"]')
    assert.equal(await state('powered'),true)
    await page.click('#hideBtn')
    assert.equal(await state('clean'),true)
    await page.waitForFunction(()=>document.querySelector('#castTitle').textContent === '',null,{timeout:9000})
    // Power outlives the opening animation and remains visible in clean view.
    assert.equal(await state('powered'),true)
    assert.equal(await page.locator('#aura').evaluate(c=>getComputedStyle(c).opacity), '1')
    assert.equal(await page.locator('#showBtn span').evaluate(c=>getComputedStyle(c).opacity), '0')
    for (const [key, name] of [['2','Xích Lôi'], ['3','Huyền Giáp'], ['5','Hắc Nhật']]) {
      await page.keyboard.press(key)
      assert.ok((await title()).endsWith(name))
    }
    await page.keyboard.press('Space')
    assert.equal(await state('beam'),true)
    await page.keyboard.press('h')
    await page.keyboard.press('x')
    assert.equal(await state('powered'),true)
    await page.click('#powerBtn')
    assert.equal(await state('powered'),false)
    for (const n of [2,2,3,4,5]) {
      await page.keyboard.press(String(n))
      assert.equal(await page.locator('.spell[aria-current="true"] kbd').innerText(),String(n))
    }
    assert.equal(await title(),'Nhật Thực · Thiên Quang')
    await page.click('#fireBtn')
    assert.equal(await state('beam'),true)
    await page.click('#exitBtn')
    await page.click('#settingsBtn')
    await page.click('label:has(#showHands)')
    await page.click('label:has(#showStats)')
    await page.keyboard.press('Escape')
    await page.evaluate(async () => {
      const img = new Image()
      img.src = '/assets/hands.png'
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 768
      canvas.height = 432
      const ctx = canvas.getContext('2d')
      const w = img.width / 2, h = img.height / 3
      const pose = { tile: -1, scale:.6, dx:0 }
      window.pose = (tile, scale=.6, dx=0) => Object.assign(pose, { tile, scale, dx })
      function draw() {
        const { tile, scale, dx } = pose
        ctx.fillStyle = '#202020'
        ctx.fillRect(0,0,768,432)
        if (tile >= 0) ctx.drawImage(img, tile%2*w, Math.floor(tile/2)*h, w,h,
          (768-w*scale)/2 + dx, (432-h*scale)/2, w*scale, h*scale)
      }
      draw()
      window.timer = setInterval(draw, 32)
      navigator.mediaDevices.getUserMedia = async constraints => {
        if (constraints.audio) throw new Error('microphone requested')
        return window.stream = canvas.captureStream(30)
      }
    })
    const pose = (tile, scale=.6, dx=0) => page.evaluate(args=>window.pose(...args), [tile,scale,dx])
    const waitTitle = async name => {
      await page.waitForFunction(s=>document.querySelector('#castTitle').textContent === s, name)
      console.log('Camera simulation:', name, await page.locator('#status').textContent())
    }
    const clear = async () => {
      await pose(-1)
      await page.waitForTimeout(350)
      await page.keyboard.press('x')
    }
    await page.click('#startBtn')
    await page.waitForSelector('body[data-mode="live"]')
    for (const tile of [0,5]) {
      await pose(tile)
      await waitTitle('Lãnh Địa · Song Cực')
      await clear()
      await pose(2)
      await waitTitle('Kính Trận · Huyền Giáp')
      await clear()
      if (tile === 0) {
        await pose(0)
        await page.waitForSelector('body:not(.powered)')
        await clear()
      } else {
        await page.keyboard.press('1')
        assert.equal(await state('powered'),false)
      }
    }
    await pose(2)
    await waitTitle('Kính Trận')
    await clear()
    await pose(4)
    await waitTitle('Nhật Thực')
    await page.waitForTimeout(450)
    assert.equal(await state('charged'),true)
    for (const scale of [.68,.76,.84]) {
      await pose(4,scale)
      await page.waitForTimeout(70)
    }
    await page.waitForSelector('body.beam')
    console.log('Camera simulation: beam')
    await clear()
    // The same live gestures still work when the aura is the only visible HUD.
    await page.keyboard.press('1')
    await page.keyboard.press('h')
    await pose(4)
    await waitTitle('Nhật Thực · Hắc Nhật')
    await page.waitForTimeout(440)
    for (const scale of [.68,.76,.84]) {
      await pose(4,scale)
      await page.waitForTimeout(70)
    }
    await page.waitForSelector('body.beam.powered.clean')
    await pose(-1)
    await page.waitForFunction(()=>!document.body.classList.contains('beam'))
    assert.equal(await state('powered'),true)
    await page.keyboard.press('h')
    await page.click('#powerBtn')
    await clear()
    // Open the pinch with a rapid change from the contact to the open hand.
    await pose(1)
    await page.waitForFunction(()=>document.querySelector('#hint').innerText.includes('tụ cầu'))
    await page.waitForTimeout(230)
    await pose(2)
    await waitTitle('Hắc Thiểm')
    await page.waitForTimeout(500)
    await pose(1)
    await page.waitForTimeout(300)
    await pose(2,.7)
    await page.waitForSelector('body.flare')
    console.log('Camera simulation: fire')
    await clear()
    await pose(3,.45,-95)
    await page.waitForTimeout(370)
    for (let x=-65; x<=115; x+=30) {
      await pose(3,.45,x)
      await page.waitForTimeout(42)
    }
    assert.equal(await title(),'')
    await pose(-1)
    await page.keyboard.press('4')
    await page.waitForSelector('body.powered.blue')
    assert.equal(await page.locator('#aura').isVisible(),false)
    await page.waitForFunction(()=>document.querySelector('#person').width>300)
    await page.keyboard.press('1')
    await page.waitForSelector('body.powered:not(.blue)')
    assert.equal(await page.locator('#person').isVisible(),false)
    await page.keyboard.press('1')
    await page.waitForSelector('body:not(.powered)')
    await page.keyboard.press('h')
    await page.click('#showBtn')
    await page.click('#exitBtn')
    assert.equal(await page.evaluate(()=>{ clearInterval(window.timer); return window.stream.active }),false)
    assert.deepEqual(errors,[])
    console.log('All browser checks passed.')
  } finally {
    await browser.close()
  }
}
check().catch(error=>{ console.error(error); process.exitCode=1 })
