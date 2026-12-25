import { useEffect, useRef, useState } from 'react'
import { Gamepad2, Play, RotateCcw } from 'lucide-react'
import { box, label } from './compareCanvas'

const ink = '#35203f'
const accents = ['#ff5371', '#13d5a1']
const widths = [510, 392, 274]
const floor = i => 747 - i * 136
const round = () => ({ layers: [], moving: null, result: null, phase: 0 })
const newGame = () => ({ turn: 0, rounds: [round(), round()] })

function moveLayer(r, dt, speed, tolerance) {
  const i = r.layers.length
  if (r.result) {
    r.result.age += dt
    return
  }
  if (!r.moving) {
    r.phase += dt * speed
    return
  }
  const piece = r.moving
  piece.v += 4600 * dt
  piece.y += piece.v * dt
  if (piece.y < floor(i)) return
  const delta = piece.x - 540
  const missed = Math.abs(delta) > tolerance
  piece.y = floor(i)
  piece.x = missed ? piece.x : 540
  piece.tilt = missed ? Math.sign(delta) * .24 : 0
  r.layers.push(piece)
  r.moving = null
  r.phase = delta > 0 ? Math.PI : 0
  if (missed || i === 2) r.result = { won: !missed, age: 0 }
}

function layer(c, i, x, y, tilt = 0) {
  const half = widths[i] / 2
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  box(c, -half - 6, -74, half * 2 + 12, 148, 29, ink)
  box(c, -half, -68, half * 2, 136, 24, ['#e48b48','#fa7796','#995031'][i])
  box(c, -half, 7, half * 2, 22, 8, '#ffebc1')
  box(c, -half, -68, half * 2, 55, 23, '#fff8e6')
  for (let j = 0; j < 7; j++) {
    const dx = (j - 3) * (half - 26) / 3
    box(c, dx - 16, -38, 32, j % 2 ? 53 : 33, 16, '#fff8e6')
    box(c, dx - 9, -58, 18, 10, 5, ['#ff4667','#7e51fe','#04b699'][j % 3])
  }
  if (i === 2) {
    for (const dx of [-74,0,74]) {
      box(c, dx - 30, -122, 60, 58, 28, '#e9204e')
      box(c, dx - 17, -111, 15, 14, 7, '#ffb3ba')
      box(c, dx - 15, -133, 30, 16, 8, '#118957')
    }
  }
  c.restore()
}

function paintRound(c, r, index, active, tolerance) {
  const accent = accents[index]
  c.save()
  c.translate(0, index * 960)
  c.beginPath()
  c.rect(0, 0, 1080, 960)
  c.clip()
  const bg = c.createLinearGradient(0, 0, 0, 960)
  bg.addColorStop(0, index ? '#58dcd2' : '#ff96a5')
  bg.addColorStop(1, index ? '#e1fff1' : '#ffebc3')
  box(c, 0, 0, 1080, 960, 0, bg)
  for (let x = 0; x < 1080; x += 120) box(c, x, 0, 60, 960, 0, '#ffffff1c')
  box(c, 0, 767, 1080, 200, 0, '#fff3da')
  for (let x = 0; x < 1080; x += 96) box(c, x, 767, 48, 200, 0, '#ff8a6529')
  box(c, 183, 835, 714, 34, 17, '#55274431')
  box(c, 175, 808, 730, 50, 25, ink)
  box(c, 182, 813, 716, 35, 18, '#ffffff')
  box(c, 36, 59, 166, 70, 35, ink)
  label(c, '0' + (index + 1), 119, 96, 46, '#fff', 134)
  for (let i = 0; i < 3; i++) {
    box(c, 834 + i * 69, 77, 55, 30, 15, ink)
    box(c, 839 + i * 69, 82, 45, 20, 10, i < r.layers.length ? r.result && !r.result.won && i === r.layers.length-1 ? '#ff4361' : '#18efae' : '#ffffff66')
  }
  const i = r.layers.length
  if (!r.result && active) {
    box(c, 540 - tolerance, 290, tolerance * 2, floor(i) - 290, 15, '#ffffff66')
    c.strokeStyle = '#ffffff'
    c.lineWidth = 7
    c.setLineDash([19, 15])
    c.strokeRect(540 - widths[i] / 2, floor(i) - 68, widths[i], 136)
    c.setLineDash([])
    const x = r.moving?.x ?? 540 - 254 * Math.cos(r.phase)
    layer(c, i, x, r.moving?.y ?? 236)
    if (!r.moving) box(c, x - 6, 307, 12, 25, 6, ink)
  }
  r.layers.forEach((p, j) => {
    const t = Math.min(1, (r.result?.age ?? 0) * 4)
    layer(c, j, p.x, p.y + (p.tilt ? 35 * t : 0), p.tilt * t)
  })
  if (r.result) {
    const {won, age} = r.result
    c.save()
    c.translate(540, 192)
    const scale = 1 + .18 * Math.sin(Math.min(1, age * 4) * Math.PI)
    c.scale(scale, scale)
    box(c, -264, -68, 528, 136, 68, ink)
    label(c, won ? 'PERFECT!' : 'OOPS!', 0, 6, 88, won ? accents[1] : accents[0], 445)
    c.restore()
    if (won && age < 2) {
      for (let j = 0; j < 60; j++) {
        box(c, (j * 157 + 40 * Math.sin(age * 7 + j)) % 1080, age * 810 - j * 71 % 560, 15, 31, 5, [accent, '#fc3a88', '#ffd429', '#8351ff'][j % 4])
      }
    }
  } else if (!active) {
    box(c, 0, 0, 1080, 960, 0, '#1f163a91')
    label(c, '?', 540, 480, 300, '#fff', 310)
  }
  c.restore()
}

export default function CakeGame({ active, is916Mode, setIs916Mode, onSwitch }) {
  const canvas = useRef(null)
  const game = useRef(newGame())
  const [speed, setSpeed] = useState(2.2)
  const [tolerance, setTolerance] = useState(80)
  const reset = () => { game.current = newGame() }

  function drop() {
    const state = game.current
    const r = state.rounds[state.turn]
    if (r.result) {
      if (r.result.age < .4) return
      if (state.turn === 0) state.turn++
      else reset()
    } else if (!r.moving) {
      r.moving = { x: 540 - 254 * Math.cos(r.phase), y: 236, v: 0 }
    }
  }

  useEffect(() => {
    if (!active) return
    reset()
    function key(e) {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'Escape') setIs916Mode(false)
      if (!is916Mode && e.target.closest('input, button, [role="dialog"]')) return
      if (e.code === 'Space') {
        e.preventDefault()
        drop()
      }
      if (e.code === 'KeyR') reset()
      if (e.code === 'KeyT') game.current.rounds[game.current.turn] = round()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [active, is916Mode, setIs916Mode])

  useEffect(() => {
    if (!active) return
    const c = canvas.current.getContext('2d')
    let frame, last
    function draw(now) {
      const dt = Math.min(.05, (now - (last ?? now)) / 1000)
      last = now
      const { rounds, turn } = game.current
      rounds.forEach((r, i) => {
        if (i === turn || r.result) moveLayer(r, dt, speed, tolerance)
        paintRound(c, r, i, i === turn, tolerance)
      })
      box(c, 0, 950, 1080, 20, 0, ink)
      box(c, 466, 909, 148, 102, 51, ink)
      label(c, 'VS', 540, 963, 59, '#fff', 110)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [active, speed, tolerance])

  return <div className={is916Mode ? 'fixed inset-0 z-50 bg-black grid place-items-center' : 'absolute inset-0 overflow-auto bg-slate-950'}>
    <div className={is916Mode ? 'contents' : 'mx-auto flex max-w-5xl flex-col items-center justify-center gap-6 p-5 md:flex-row md:items-start'}>
      <canvas ref={canvas} width={1080} height={1920} aria-label="Chạm để thả bánh"
        onPointerDown={e => { if (e.isPrimary && e.button === 0) { e.currentTarget.focus(); drop() } }}
        onContextMenu={e => e.preventDefault()} tabIndex={0}
        style={{ width: is916Mode ? 'min(100vw, 56.25dvh)' : 'min(100%, 40dvh)', height: 'auto', minWidth: 0 }}
        className={'touch-none select-none cursor-pointer outline-none ' + (is916Mode ? '' : 'rounded-2xl shadow-xl')} />
      {is916Mode ? <button aria-label="Thoát game" onClick={() => setIs916Mode(false)} className="absolute right-0 top-0 w-12 h-12 opacity-0" /> :
        <section className="w-full max-w-md space-y-5 text-sm">
          <div className="flex items-center gap-2 font-bold text-teal-300"><Gamepad2/> MINI GAME · 9:16</div>
          <h2 className="text-3xl font-black">Thử thách xếp bánh</h2>
          <p className="text-slate-300 leading-relaxed">Chạm vào khung chơi hoặc nhấn <b>Space</b> để thả bánh. Canh vạch giữa tầng bánh vào vùng sáng. Xếp đủ 3 tầng là thắng, thả lệch là hỏng.</p>
          <div className="bg-slate-900 p-5 rounded-2xl space-y-3 border border-slate-700">
            <p><b className="text-rose-300">01 · Làm ẩu</b> — Thả lệch để tạo cảnh bánh đổ.</p>
            <p><b className="text-teal-300">02 · Đúng chuẩn</b> — Canh giữa cả 3 lần thả.</p>
            <p className="text-slate-400">Chạm sau khi có kết quả để sang lượt tiếp theo. Chạm sau lượt 2 để chơi lại.</p>
          </div>
          <label className="block">Tốc độ di chuyển · {speed.toFixed(1)}<input className="block mt-2 w-full accent-teal-400" type="range" min=".8" max="5" step=".1" value={speed} onChange={e => setSpeed(+e.target.value)}/></label>
          <label className="block">Độ rộng vùng chuẩn · {tolerance*2}px<input className="block mt-2 w-full accent-teal-400" type="range" min="25" max="155" step="5" value={tolerance} onChange={e => setTolerance(+e.target.value)}/></label>
          <div className="flex gap-2">
            <button onClick={() => setIs916Mode(true)} className="rounded-xl p-3 font-bold flex flex-1 items-center justify-center gap-2 cursor-pointer bg-teal-400 text-slate-950"><Play size={18}/>Chơi để quay màn hình</button>
            <button onClick={reset} className="flex items-center gap-2 p-3 rounded-xl bg-slate-700 cursor-pointer"><RotateCcw size={16}/>Chơi lại</button>
          </div>
          <p className="text-slate-400">T · Chơi lại lượt này　 R · Chơi lại cả hai<br/>Esc hoặc chạm góc trên bên phải màn hình để thoát. Dùng trình quay màn hình của máy để ghi hình.</p>
          <button onClick={onSwitch} className="cursor-pointer text-sky-300">Mở công cụ ghép ảnh và video →</button>
        </section>}
    </div>
  </div>
}
