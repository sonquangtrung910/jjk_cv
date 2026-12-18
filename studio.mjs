import { names, scorePanel } from './coach.mjs'
import { Gestures } from './gestures.mjs'
import { Capture, readProfile } from './personal.mjs'
import { drawHands } from './hands.mjs'

const storageKey = 'an-gioi-hand-profile-v1'
const $ = selector => document.querySelector(selector)
const instructions = {
  void:'Dựng ngón trỏ và giữa sát nhau hoặc bắt chéo. Gập áp út và út. Giữ một tay 0,7 giây. Dùng Thử nhận diện để kiểm tra ấn V2.',
  snap:'Dùng một tay. Chạm ngón cái và giữa tới khi thấy “Búng ngay!”, rồi búng nhanh. Lặp lại 3 lần.',
  domain:'Tách nhẹ hai cổ tay, gập các ngón khác và chụm hai đầu ngón trỏ hướng lên. Giữ đến khi có báo hiệu, hạ tay rồi lặp lại. Cần thấy cả hai bộ khớp.',
  nova:'Khum hai bàn tay gần nhau như ôm bóng, giữ các ngón hơi mở. Giữ đến khi có báo hiệu, hạ tay rồi lặp lại. Chưa đẩy tay lúc lấy mẫu.'
}
const labels = {summon:'Búng tay · Tụ cầu',fire:'Búng tay · Bắn cầu',domain:'Kết ấn',nova:'Tụ Nhật Thực',
  beam:'Bắn Nhật Thực',shield:'Kính Trận',void:'Ấn V2 · Vô Hạn'}

export function loadHands() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    return { profile:readProfile(data?.profile), focus:data?.focus===true }
  } catch { return {profile:{}, focus:false} }
}

export function createStudio({ cameraVideo, cameraReady, startCamera, finish, gestures }) {
  const dialog=$('#tune'), mirror=$('#mirror'), ctx=$('#model').getContext('2d')
  const output=$('#readout'), meter=$('#measure')
  let draft, kind, capture, trial, startedHere, loading, saved, holdUntil, waitForRest, currentRun=0
  const coach=scorePanel($('#samples'),$('#fingerTip'),choose)
  const buttons=coach.rows
  function status(text, fraction=0) {
    if (output.textContent!==text) output.textContent=text
    meter.value=fraction
  }
  function refresh() {
    for (const [key,b] of Object.entries(buttons)) {
      const label=b.querySelector('small')
      b.setAttribute('aria-pressed',String(kind===key))
      label.textContent=key==='void'?'Một tay':draft[key] ? (draft[key]===gestures.profile[key]?'Đã lưu':'Mẫu mới') : 'Mặc định'
      label.classList.toggle('saved',!!draft[key])
    }
    $('#record').hidden=kind==='void'
    $('#erase').hidden=!draft[kind] || !!capture
    $('#record').textContent=capture?'Dừng lấy mẫu': draft[kind]?'Lấy lại mẫu':'Lấy mẫu'
    $('#testPose').textContent=trial?'Thử lại':'Thử nhận diện'
    $('#lesson').textContent=trial?
      'Thử từng cử chỉ. Chọn mục muốn sửa và nhìn các ngón được khoanh đỏ. Trái và phải tính theo màn hình.':instructions[kind]
    for (const id of ['record','testPose','previewHands']) $('#'+id).disabled=loading
    $('#applyProfile').disabled=loading || !!capture
  }
  function choose(key) {
    kind=key
    capture=trial=null
    status(key==='void'?'Chọn “Thử nhận diện” để luyện ấn V2.':draft[key]?'Có mẫu cá nhân. Bạn có thể thử hoặc lấy lại mẫu.':'Chọn “Lấy mẫu” khi đã sẵn sàng.')
    refresh()
  }
  function attach() {
    if (!cameraReady()) return
    mirror.srcObject=cameraVideo.srcObject
    mirror.play().catch(()=>{})
    $('#standby').hidden=true
    $('#signal').textContent='Đang tìm tay'
  }
  function open(preferred) {
    coach.reset()
    startedHere=!cameraReady()
    saved=loading=false
    draft={...gestures.profile}
    $('#focusOnly').checked=gestures.focus
    $('#signal').textContent='Camera tắt'
    $('#standby').hidden=true
    if (startedHere) $('#standby').hidden=false
    choose(preferred || 'snap')
    dialog.showModal()
    attach()
  }
  function tryDraft() {
    trial=new Gestures(draft,$('#focusOnly').checked)
    waitForRest=false
    capture=null
    holdUntil=0
    status('Thả lỏng tay, sau đó thử một cử chỉ.')
    refresh()
  }
  async function begin(test) {
    const run=++currentRun
    if (!cameraReady()) {
      loading=true
      status('Đang mở camera… Hãy cho phép Chrome sử dụng camera.')
      refresh()
      await startCamera()
      if (!dialog.open || run!==currentRun) return
      loading=false
      if (!cameraReady()) return dialog.close()
      attach()
    }
    if (test) return tryDraft()
    trial=null
    capture=new Capture(kind)
    status('Đưa tay vào khung hình.')
    refresh()
  }
  $('#record').onclick=()=>capture ? choose(kind) : begin(false)
  $('#testPose').onclick=()=>begin(true)
  $('#previewHands').onclick=()=>begin(true)
  $('#focusOnly').onchange=()=>{ if(trial) tryDraft() }
  $('#erase').onclick=()=>{
    delete draft[kind]
    choose(kind)
    status('Đã chọn mẫu mặc định. Nhấn “Lưu và đóng” để xác nhận.')
  }
  $('#applyProfile').onclick=()=>{
    const data={profile:draft,focus:$('#focusOnly').checked}
    try {
      if (Object.keys(draft).length || data.focus) localStorage.setItem(storageKey,JSON.stringify(data))
      else localStorage.removeItem(storageKey)
    } catch {
      status('Trình duyệt không cho phép lưu. Hãy cho phép lưu dữ liệu trang rồi thử lại.')
      return
    }
    gestures.profile=draft
    gestures.focus=data.focus
    saved=true
    dialog.close()
  }
  dialog.addEventListener('close',()=>{
    currentRun++
    mirror.srcObject=null
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
    capture=trial=draft=null
    finish(startedHere,saved)
  })
  function frame(hands,time,aspect,seal) {
    const w=Math.round(ctx.canvas.clientWidth*Math.min(2,devicePixelRatio))
    const h=Math.round(ctx.canvas.clientHeight*Math.min(2,devicePixelRatio))
    if (ctx.canvas.width!==w || ctx.canvas.height!==h) {
      ctx.canvas.width=w
      ctx.canvas.height=h
    }
    const testing=trial && !(waitForRest && (hands.length || seal))
    const result=testing ? trial.update(hands,time,aspect,seal) : null
    const count=capture?.records.length
    const state=capture?.update(hands,time,aspect,seal)
    const recorded=kind==='snap' && state?.count>count
    const marks=coach.update(hands,aspect,draft,time,kind,recorded?'summon':result?.event)
    drawHands(ctx,hands,aspect,true,marks)
    const signal=hands.length?hands.length+' tay · '+hands.length*21+' khớp':'Đang tìm tay'
    if ($('#signal').textContent!==signal) $('#signal').textContent=signal
    if (capture) {
      status(state.count+'/'+capture.total+' · '+state.message,state.fraction)
      if (capture.result) {
        draft[kind]=capture.result
        tryDraft()
        waitForRest=true
        holdUntil=time+1350
        status('Đủ mẫu '+names[kind]+'. Hạ tay rồi thử lại hoặc chọn mục tiếp theo.',1)
      }
    } else if (result) {
      waitForRest=false
      if (time<holdUntil && !result.event) return
      if (result.event) {
        status('Đã nhận · '+labels[result.event],1)
        holdUntil=time+1200
      } else if (result.candidate) {
        status('Đang nhận · '+labels[result.candidate],result.progress)
      } else {
        status(result.charged?'Thử búng lần hai':result.novaCharged?'Thử đẩy hai tay':'Chưa kích hoạt chiêu nào')
      }
    }
  }
  return {open,frame,active:()=>dialog.open}
}
