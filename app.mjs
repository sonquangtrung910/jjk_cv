import { Cosmos } from './cosmos.mjs'
import { Portrait } from './portrait.mjs'
import { scorePanel } from './coach.mjs'
import { createStudio, loadHands } from './studio.mjs'
import { drawHands } from './hands.mjs'
import { Effects, durations } from './effects.mjs'
import { Gestures } from './gestures.mjs'
import { PerformanceManager } from './performance.mjs'
import { Camera, cropPoint } from './camera.mjs'
import { Sound } from './audio.mjs'
import { DomainAura } from './aura.mjs'

const spells = [
  {
    id: 'domain', title: 'Triển Khai Lãnh Địa', name: 'Song Cực', cast: 'Lãnh Địa · Song Cực',
    hint: 'Hai tay mở Song Cực. Một tay bắt chéo ngón trỏ và giữa mở Vô Hạn.',
    guide: 'Đan tay, chụm hai ngón trỏ hướng lên trong 0,65 giây. Viền sáng báo hiệu cường hóa. Kết ấn lại hoặc nhấn 1 để đóng.'
  },
  {
    id: 'summon', name: 'Hắc Thiểm', power: 'Xích Lôi', blue: 'Lam Lôi',
    hint: 'Búng tay để tụ cầu. Búng lần nữa về phía camera để bắn.',
    guide: 'Chạm đầu ngón cái và ngón giữa khoảng 0,15 giây rồi búng nhanh. Đợi nửa giây. Chạm lại và búng về phía camera để bắn. Dang hai tay và búng đồng thời để tạo hai cầu. Búng cả hai lần nữa để bắn.'
  },
  {
    id: 'shield', name: 'Kính Trận', power: 'Huyền Giáp', blue: 'Tinh Giáp',
    hint: 'Xòe một bàn tay về phía camera để dựng lá chắn.',
    guide: 'Hướng một lòng bàn tay về camera, xòe rộng năm ngón và giữ 0,6 giây. Dang rộng và xòe cả hai tay để tạo hai lá chắn.'
  },
  {
    id: 'void', name: 'Vô Hạn', cast: 'Lãnh Địa · Vô Hạn',
    hint: 'Một tay bắt chéo ngón trỏ và giữa, gập các ngón còn lại.',
    guide: 'Dựng ngón trỏ và giữa của một tay, bắt chéo hoặc khép sát hai ngón. Gập áp út và út, giữ 0,7 giây. Vũ trụ hiện sau bạn. Lặp lại hoặc nhấn 4 để đóng.'
  },
  {
    id: 'nova', name: 'Nhật Thực', power: 'Hắc Nhật', blue: 'Thiên Quang',
    hint: 'Gom hai tay để tụ cầu, rồi đẩy cả hai về phía camera để bắn.',
    guide: 'Đưa hai lòng bàn tay lại gần như ôm một quả bóng, giữ 0,5 giây. Khi cầu sáng lên, đẩy nhanh cả hai tay về camera hoặc tách tay nhanh. Nhấn 5 hai lần để thử.'
  }
]
const $ = selector => document.querySelector(selector)
const body = document.body
const fx = new Effects($('#fx'))
const aura = new DomainAura($('#aura'))
const cosmos = new Cosmos($('#cosmos'), $('#rim'))
const portrait = new Portrait($('.scene video'),$('#person'),error=>{
  console.warn('Tách nền',error)
  notify('Chưa tách được người. Vũ trụ và các chiêu vẫn hoạt động.')
})
const skeleton = $('#skeleton').getContext('2d')
const budget = new PerformanceManager()
const savedHands = loadHands()
const gestures = new Gestures(savedHands.profile, savedHands.focus)
const audio = new Sound()
const camera = new Camera($('video'), budget, onHands, failCamera)
const preferences = { quality: 'auto', reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
                      showHands: true, showVideo: true, showPerson: true, showCoach: true, sound: false, showStats: false }
try { Object.assign(preferences, JSON.parse(localStorage.getItem('an-gioi-v1'))) } catch {}
// Legacy installations could have audio on and the skeleton off.
if (!preferences.coachVersion) {
  preferences.sound = false
  preferences.showHands = true
  preferences.coachVersion = 1
}
// Restore video for profiles created when the default was joints only.
if (!preferences.videoVersion) {
  preferences.showVideo = preferences.showPerson = true
  preferences.videoVersion = 1
}
const save = () => {
  try { localStorage.setItem('an-gioi-v1', JSON.stringify(preferences)) } catch {}
}

let mode = 'home', selected = 0, active = null, ends = 0, loading = false
let second=null, point = null, feedback = null, lastStat = 0, frameId, quality, lastHandCount = 0
let noticeTimer, revealTimer, powered = false, openedAt = -Infinity
const releases = { summon: 'fire', nova: 'beam' }
const isOpen = () => !!$('dialog[open]')
const actionIndex = event => spells.findIndex(s => s.id === event || releases[s.id] === event)
const buttons = spells.map((spell, i) => {
  const key = '<kbd>' + (i + 1) + '</kbd>'
  const button = document.createElement('button')
  button.className = 'spell'
  button.dataset.spell = spell.id
  button.setAttribute('aria-keyshortcuts', i + 1)
  button.innerHTML = key + '<span class="name">' + (i===0?'V1 · ':i===3?'V2 · ':'') + spell.name + '</span>'
  button.title = spell.hint
  button.onclick = () => manual(i)
  $('nav').append(button)
  const move = document.createElement('button')
  move.className = 'move'
  move.innerHTML = key + '<span><strong>' + (spell.cast || spell.name) +
    '</strong><small>' + spell.guide + '</small></span>'
  move.onclick = () => {
    $('#guide').close()
    manual(i)
  }
  $('#moves').append(move)
  return button
})

function choose(i) {
  selected = i
  const spell = spells[i]
  buttons.forEach((button, index) => button.setAttribute('aria-current', String(index === i)))
}

function changeMode(next) {
  mode = body.dataset.mode = next
  if (next==='home') choose(0)
  $('#exitBtn span').textContent = next === 'live' ? 'Tắt camera' : 'Thoát xem thử'
  budget.reset()
  schedule()
}

function updatePortrait() {
  if (mode==='live' && powered==='void' && preferences.showPerson && !document.hidden) portrait.start()
  else portrait.stop()
}
function skillName(spell) {
  return spell.name + ' · ' + (powered==='void' ? spell.blue : spell.power)
}
function setDomain(next, now) {
  if (powered==='void') cosmos.reset()
  powered = next
  const blue = next==='void'
  body.classList.toggle('powered', Boolean(next))
  body.classList.toggle('blue', blue)
  $('#powerBtn').hidden = !next
  $('#powerBtn span').textContent = blue ? 'V2 · Vô Hạn' : 'V1 · Song Cực'
  $('#powerBtn').title = $('#powerBtn').ariaLabel = 'Đóng lãnh địa (' + (blue?'4':'1') + ')'
  if (next) openedAt = now
  if (blue) cosmos.activate(now)
  updatePortrait()
  buttons.forEach((button, i) => {
    const spell = spells[i]
    button.title = powered===spell.id ? 'Đóng lãnh địa' :
      powered && spell.power ? skillName(spell) : spell.hint
    button.classList.toggle('on', powered===spell.id)
  })
}

function refreshSettings() {
  const modes = {
    auto: 'Tự điều chỉnh theo tốc độ thực tế. Khuyên dùng trên MacBook Air.',
    high: 'Tối đa 1920 × 1080, mục tiêu 60 FPS. Tiêu thụ nhiều pin hơn.',
    eco: 'Tối đa 960 × 540, mục tiêu 30 FPS để tiết kiệm pin.'
  }
  if (!Object.hasOwn(modes, preferences.quality)) preferences.quality = 'auto'
  if (budget.mode !== preferences.quality) budget.setMode(preferences.quality)
  $('#profile').textContent = modes[preferences.quality]
  for (const input of document.querySelectorAll('[name="quality"]')) {
    input.checked = input.value === preferences.quality
  }
  for (const key of ['showHands', 'showVideo', 'showPerson', 'showCoach', 'showStats', 'reduced', 'sound']) $('#' + key).checked = preferences[key]
  body.classList.toggle('quiet', preferences.reduced)
  $('#jointsBtn span').textContent = preferences.showHands ? 'Ẩn khớp tay' : 'Hiện khớp tay'
  $('#jointsBtn').setAttribute('aria-pressed', String(preferences.showHands))
  if (!preferences.showHands) clearJoints()
  if (!preferences.showStats) $('#stats').textContent = ''
  body.classList.toggle('videoOn', preferences.showVideo)
  $('#liveCoach').hidden = !preferences.showCoach
  if (quality !== budget.quality) resize()
}

function toggleAudio(enabled) {
  preferences.sound = enabled
  audio.enable(enabled)
  refreshSettings()
  save()
}
$('#settings').onchange = ({ target }) => {
  if (target.id === 'sound') return toggleAudio(target.checked)
  if (target.name === 'quality') preferences.quality = target.value
  else preferences[target.id] = target.checked
  if (target.id==='showPerson') updatePortrait()
  refreshSettings()
  save()
}

function notify(message) {
  clearTimeout(noticeTimer)
  $('#notice').hidden = false
  $('#notice').textContent = message
  noticeTimer = setTimeout(() => { $('#notice').hidden = true }, 3300)
}

function resize() {
  quality = budget.quality
  const { width, height } = budget.layout(innerWidth, innerHeight, devicePixelRatio)
  if ($('#fx').width !== width || $('#fx').height !== height) {
    fx.resize(width, height)
    aura.resize(width, height)
    cosmos.resize(width,height)
    skeleton.canvas.width = width
    skeleton.canvas.height = height
  }
}

function clearJoints() {
  skeleton.clearRect(0, 0, skeleton.canvas.width, skeleton.canvas.height)
}
const instructions = {
  summon: 'Đã chạm ngón · Búng nhanh để tụ cầu', fire: 'Búng về phía camera để bắn',
  void: 'Giữ ấn một tay', domain: 'Giữ ấn hai tay', nova: 'Giữ hai tay để tụ cầu',
  beam: 'Đẩy nhanh cả hai tay về camera', shield: 'Giữ lòng bàn tay mở'
}
function hint() {
  if (mode === 'home') return
  const candidate = feedback?.candidate
  const progress = candidate && !feedback.event
  let text = ''
  if (progress) text = instructions[candidate] + (feedback.points?' · Hai tay':'')
  else if (active==='summon' && second) text='Búng đồng thời hai tay để bắn cả hai cầu'
  else if (active === 'summon') text = mode === 'live' ? 'Búng lần nữa về phía camera để bắn' : 'Di chuyển chuột để dẫn cầu'
  else if (active === 'nova') text = mode === 'live' ? 'Đẩy nhanh hai tay về camera hoặc tách tay để bắn' : 'Di chuyển chuột để dẫn cầu · Nhấn 5 để bắn'
  else if (powered && (active === powered || !active)) text = mode === 'demo' ? 'Nhấn 2, 3 hoặc 5 để thử chiêu' : ''
  else if (!active) text = lastHandCount ? (preferences.showCoach ? '' : spells[selected].hint) : 'Đưa bàn tay vào khung hình'
  if ($('#hint span').textContent !== text) $('#hint span').textContent = text
  $('.track').hidden = !progress
  if (progress) $('.track div').style.transform = 'scaleX(' + feedback.progress + ')'
}

function cast(event, now, byHand = false) {
  const ultimate = event==='domain' || event==='void'
  if (ultimate && powered===event) {
    // A momentary loss of the seal must not undo the opening animation.
    if (byHand && now - openedAt < 1800) return
    setDomain(false)
    clearCast(true)
    gestures.sync(event, now)
    if (mode === 'demo') changeMode('home')
    return
  }
  if (ultimate) {
    fx.reset()
    setDomain(event, now)
  }
  if (powered==='domain') aura.pulse(now)
  if (powered==='void' && !ultimate) cosmos.pulse(now)
  choose(actionIndex(event))
  if (!byHand) {
    if (event!=='fire') second=null
    feedback = null
    gestures.sync(event, now)
  }
  active = event
  body.classList.toggle('twins',event==='domain')
  ends = now + (event==='void' ? 3200 : durations[event])
  body.classList.toggle('charged', Boolean(releases[event]))
  body.classList.toggle('flare', event === 'fire')
  body.classList.toggle('beam', event === 'beam')
  $('#fireBtn span').textContent = event === 'nova' ? 'Bắn Nhật Thực' : 'Bắn cầu'
  $('#fireBtn kbd').textContent = event === 'nova' ? '5' : '2'
  const boosted = Boolean(powered) && !ultimate
  if (event!=='void') fx.cast(event, point, now, boosted, powered==='void',second)
  audio.play(event, boosted)
  const spell = spells[selected]
  $('#castTitle').textContent = (event === 'fire' || event === 'beam') ? '' :
    boosted ? skillName(spell) : (spell.cast || spell.name)
  if (second && ['summon','shield'].includes(event)) $('#castTitle').textContent+=' ×2'
  hint()
  schedule()
}
function clearCast(reset = false) {
  active = feedback = second = null
  if (reset) {
    audio.stop()
    gestures.reset()
    point = null
  }
  fx.reset()
  body.classList.remove('charged', 'flare', 'beam','twins')
  $('#castTitle').textContent = ''
  hint()
}

function manual(index) {
  if (loading) cancelStart()
  const id = spells[index].id
  const event = id === active && releases[id] ? releases[id] : id
  if (mode === 'home') changeMode('demo')
  if (mode === 'demo' && event === id) point = { x: .5, y: .51 }
  audio.enable(preferences.sound)
  cast(event, performance.now())
}

let pinned = null
const coach = scorePanel($('#liveScores'), $('#liveTip'),key=>pin(key===pinned?null:key))
function pin(key) {
  pinned=key
  $('#autoCoach').textContent=key?'Bỏ ghim':'Tự động'
  $('#autoCoach').setAttribute('aria-pressed',String(!key))
  coach.reset()
}
$('#autoCoach').onclick=()=>pin(null)
function onHands(hands, time, aspect, latency, seal) {
  if (mode !== 'live') return
  if (studio.active()) return studio.frame(hands,time,aspect,seal)
  if (isOpen()) return
  const count = seal && !gestures.profile.domain && !gestures.charged && !gestures.novaCharged ? 'Kết ấn' : hands.length
  if (lastHandCount !== count || !$('#handCount').textContent) {
    lastHandCount = count
    $('#handCount').textContent = typeof count === 'string' ? count : count ? count + ' tay' : 'Đang tìm tay'
    $('#status').classList.toggle('seen', Boolean(count))
  }
  if (preferences.showStats && time - lastStat > 400) {
    lastStat = time
    $('#stats').textContent = (budget.fps || '…') + ' FPS · ' + Math.round(latency) + ' ms'
  }
  feedback = gestures.update(hands, time, aspect, seal)
  if (preferences.showHands || preferences.showCoach) {
    const marks = preferences.showCoach && !body.classList.contains('clean') ? coach.update(hands,aspect,gestures.profile,time,pinned,feedback.event) : null
    const dual=feedback.points && !pinned
    if (dual && preferences.showCoach) $('#liveTip').textContent=feedback.charged ?
      'Búng cả hai tay để bắn.' : 'Búng hai tay để tụ cầu hoặc xòe hai tay để dựng khiên.'
    if (preferences.showHands) drawHands(skeleton,hands,aspect,false,dual?null:marks)
  }
  point = cropPoint(feedback.points?.[0] ?? feedback.point, aspect, innerWidth / innerHeight)
  second = cropPoint(feedback.points?.[1],aspect,innerWidth/innerHeight)
  if (feedback.event) return cast(feedback.event, performance.now(), true)
  if (active === 'nova' && !feedback.novaCharged) {
    clearCast()
    notify('Mất dấu hai tay. Đưa tay lại gần nhau để tụ cầu.')
  } else if (active === 'summon' && !feedback.charged) {
    clearCast()
    notify('Mất dấu tay. Búng lại để tụ cầu.')
  }
  hint()
}

function leave() {
  pin(null)
  cancelStart()
  setDomain(false)
  body.classList.remove('clean')
  clearCast(true)
  clearJoints()
  lastHandCount = 0
  $('#handCount').textContent = $('#stats').textContent = ''
  $('#status').classList.remove('seen')
  changeMode('home')
}
function cancelStart() {
  loading = false
  camera.stop()
  $('#startBtn span').textContent = 'Bật camera'
}
async function start() {
  if (mode === 'live') return leave()
  if (loading) return cancelStart()
  if (mode === 'demo') leave()
  loading = true
  $('#startBtn span').textContent = 'Hủy mở camera'
  audio.enable(preferences.sound)
  if (await camera.start()) {
    loading = false
    $('#startBtn span').textContent = 'Bật camera'
    gestures.reset()
    changeMode('live')
    hint()
  }
}
function failCamera(message) {
  leave()
  $('#failure p').textContent = message
  $('dialog[open]')?.close()
  $('#failure').showModal()
}

function schedule() {
  if (!frameId && !document.hidden && mode !== 'home') frameId = requestAnimationFrame(loop)
}
function loop(time) {
  frameId = null
  if (mode === 'home' || document.hidden) return
  const render = budget.frame(time)
  if (mode === 'live' && (!isOpen() || studio.active())) camera.sample(time)
  if (powered==='void' && !isOpen()) portrait.sample(time,budget.quality)
  if (render && (active || powered)) {
    if (quality !== budget.quality) resize()
    if (powered==='domain') aura.draw(time, quality, preferences.reduced)
    if (powered==='void') {
      cosmos.draw(time, quality, preferences.reduced)
    }
    if (active && time >= ends) {
      clearCast()
      if (mode === 'demo' && !powered) changeMode('home')
    } else if (active && active!=='void') {
      fx.draw(time, point, quality, preferences.reduced,second)
    }
  }
  schedule()
}

function hide() {
  clearTimeout(revealTimer)
  $('#showBtn').classList.remove('reveal')
  body.classList.toggle('clean')
  document.activeElement?.blur()
}
async function fullScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { notify('Trình duyệt chưa hỗ trợ toàn màn hình.') }
}
document.onfullscreenchange = () => {
  const full = Boolean(document.fullscreenElement)
  $('#fullBtn use').setAttribute('href', full ? '#i-shrink' : '#i-expand')
  $('#fullBtn').ariaLabel = $('#fullBtn').title = full ? 'Thoát toàn màn hình' : 'Toàn màn hình (F)'
}
const studio = createStudio({
  cameraVideo:$('video'), cameraReady:()=>mode==='live', startCamera:start, gestures,
  finish(startedHere,saved) {
    if (startedHere && (!saved || loading)) leave()
    gestures.reset()
    gestures.readyAt = performance.now()+700
    clearJoints()
    if (saved) notify(gestures.focus ? 'Đã khóa Kính Trận qua camera · Vẫn dùng được phím 3' : 'Đã áp dụng hiệu chỉnh tay')
  }
})
function tune() {
  if (loading) cancelStart()
  if (mode==='demo') leave()
  clearCast(true)
  clearJoints()
  coach.reset()
  studio.open(pinned)
}
function toggleHands() {
  preferences.showHands=!preferences.showHands
  refreshSettings()
  save()
}
$('#tuneBtn').onclick=tune
$('#settingsTune').onclick=()=>{ $('#settings').close(); tune() }
$('#jointsBtn').onclick=toggleHands
$('#startBtn').onclick = start
$('#tryBtn').onclick = () => manual(3)
$('#exitBtn').onclick = leave
$('#fireBtn').onclick = () => { if (releases[active]) manual(selected) }
$('#powerBtn').onclick = () => { if (powered) manual(actionIndex(powered)) }
$('#guideBtn').onclick = () => $('#guide').showModal()
$('#settingsBtn').onclick = () => $('#settings').showModal()
$('#fullBtn').onclick = fullScreen
$('#hideBtn').onclick = $('#showBtn').onclick = hide
$('#retry').onclick = () => { $('#failure').close(); start() }
$('#fallback').onclick = () => { $('#failure').close(); manual(selected) }
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.onclick = e => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close()
  }
}
document.onpointermove = e => {
  const clean = body.classList.contains('clean')
  if (clean && e.clientX > innerWidth - 210 && e.clientY < 95) {
    clearTimeout(revealTimer)
    $('#showBtn').classList.add('reveal')
    revealTimer = setTimeout(() => $('#showBtn').classList.remove('reveal'), 1300)
  }
  if (mode === 'demo' && (releases[active] || active === 'shield') && (clean || !e.target.closest('button,dialog,nav'))) {
    point = { x: e.clientX / innerWidth, y: e.clientY / innerHeight }
  }
}
document.onkeydown = e => {
  if (isOpen() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const key = e.key.toLowerCase()
  if (/^[1-5]$/.test(key)) manual(+key - 1)
  else if (key === 't') tune()
  else if (key === 'j') toggleHands()
  else if (key === 'v' && mode==='live') {
    const field=powered==='void'?'showPerson':'showVideo'
    preferences[field]=!preferences[field]
    refreshSettings()
    updatePortrait()
    save()
  }
  else if (key === 'g') $('#guide').showModal()
  else if (key === 'c') start()
  else if (key === 'h') hide()
  else if (key === 'f') fullScreen()
  else if (key === 'escape') {
    if (body.classList.contains('clean')) hide()
    else leave()
  } else if (key === 'x') {
    if (mode === 'demo' && !powered) leave()
    else clearCast(true)
  } else if (key === ' ' && releases[active]) {
    e.preventDefault()
    manual(selected)
  }
}
document.onvisibilitychange = () => {
  updatePortrait()
  if (document.hidden) {
    cancelAnimationFrame(frameId)
    frameId = null
    clearJoints()
    if (mode === 'demo' && !powered) leave()
    else clearCast(true)
  } else {
    budget.reset()
    schedule()
  }
}
window.onpagehide = leave
window.onresize = resize

for (let i = 0; i < 48; i++) {
  const a = document.createElement('span')
  const x = Math.random() * 43
  a.style.cssText = 'left:' + (i % 2 ? x : 100 - x) + '%;top:' + (20 + Math.random() * 50) +
    '%;--t:' + (4 + Math.random() * 6) + 's;--delay:-' + Math.random() * 12 +
    's;--x:' + (Math.random() * 20 - 10) + 'vw;color:' + (i % 2 ? '#ff5646' : '#70cfff')
  $('.embers').append(a)
}
choose(0)
refreshSettings()
if (location.hash === '#hieu-chinh') tune()
