import { useState, useEffect, useRef } from 'react'
import { setUserStorageItem } from '../utils/userStorage';
import { RotateCw, Play, Square, Upload } from 'lucide-react'
import { StageBackgroundOverlay } from '../context/StageBackgroundContext'
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage'
import { surface, loadArt } from './skeletonArt'
import { point } from './skeletonPlay'
import { initial, slots, mountPivot, markPos } from './pivotMotion'
import desk from '../assets/backgrounds/pivot-desk.webp'
import fox from '../assets/pivot-fox.webp'
import './SkeletonPuzzle.css'

const STORAGE_META_KEY = 'paper_pivot_settings_v1'
const IMAGE_KEYS = ['base', 'body', 'left', 'middle', 'right', 'desk', 'custom']
const names = { base: 'Phần cố định', body: 'Phần xoay', pin: 'Chốt xoay', grip: 'Điểm kẹp', left: 'Trái', middle: 'Giữa', right: 'Phải' }
async function imageToCanvas(url) {
  const img = new Image()
  img.src = url
  await img.decode()
  const c = surface(img.naturalWidth || img.width, img.naturalHeight || img.height)
  c.getContext('2d').drawImage(img, 0, 0)
  return c
}
async function image(url) {
  const img = new Image()
  img.src = url
  await img.decode()
  return img
}
async function sample() {
  const [sheet, table] = await Promise.all([image(fox), image(desk)])
  function crop(x, y, w, h) {
    const canvas = surface(w, h)
    canvas.getContext('2d').drawImage(sheet, x, y, w, h, 0, 0, w, h)
    return canvas
  }
  return { base: crop(0, 733, 1254, 521), body: crop(297, 0, 660, 690), desk: table }
}

function Range({ label, value, min, max, onChange }) {
  const props = { min, max, value, 'aria-label': label, onChange: e => onChange(Math.max(min, Math.min(max, +e.target.value))) }
  return <div className="sk-slider">{label}<input type="range" {...props} /><input type="number" {...props} /></div>
}

export default function PaperPivot({ is916Mode: live, setIs916Mode }) {
  const [s, set] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_META_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        return {
          ...initial,
          ...parsed,
          base: { ...initial.base, ...(parsed.base || {}) },
          body: { ...initial.body, ...(parsed.body || {}) },
          pin: { ...initial.pin, ...(parsed.pin || {}) },
          grip: { ...initial.grip, ...(parsed.grip || {}) },
          left: { ...initial.left, ...(parsed.left || {}) },
          middle: { ...initial.middle, ...(parsed.middle || {}) },
          right: { ...initial.right, ...(parsed.right || {}) },
        }
      }
    } catch { }
    return initial
  })
  const [images, update] = useState({})
  const [selected, selectRaw] = useState('body')
  const [selectedKeys, setSelectedKeys] = useState(['body'])
  const [arrangingAll, setArrangingAll] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, tell] = useState('')
  const canvas = useRef(null)
  const drag = useRef(null)
  const playing = live || previewing
  const layer = s[selected] || s.body
  const isSlotTab = slots.includes(selected)
  const isAngleTab = isSlotTab || selected === 'start'
  const select = (key, multi = false) => {
    if (!multi) {
      selectRaw(key)
      setSelectedKeys([key])
      return
    }
    setSelectedKeys(prev => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev
        const next = prev.filter(k => k !== key)
        if (selected === key) selectRaw(next[next.length - 1])
        return next
      }
      selectRaw(key)
      return [...prev, key]
    })
  }
  const patch = p => set(old => ({ ...old, ...p }))
  const change = p => set(old => {
    if (old.linkCardSize && slots.includes(selected) && p.w !== undefined) {
      const next = { ...old, [selected]: { ...old[selected], ...p } }
      for (const k of slots) next[k] = { ...next[k], w: p.w }
      return next
    }
    return { ...old, [selected]: { ...old[selected], ...p } }
  })
  useEffect(() => {
    if (live) setPreviewing(false)
    if (live || previewing) setArrangingAll(false)
  }, [live, previewing])
  useEffect(() => {
    try { setUserStorageItem(STORAGE_META_KEY, JSON.stringify(s)) } catch { }
  }, [s])
  useEffect(() => {
    let active = true
    Promise.all([
      sample().catch(() => ({})),
      Promise.all(IMAGE_KEYS.map(async key => {
        const url = await loadLocalImage('paper_pivot_img_' + key)
        if (!url) return [key, null]
        try { return [key, await imageToCanvas(url)] } catch { return [key, null] }
      }))
    ]).then(([sampleData, savedEntries]) => {
      if (!active) return
      const savedMap = Object.fromEntries(savedEntries.filter(([, val]) => val))
      update(old => ({ ...sampleData, ...savedMap, ...old }))
    }).catch(() => {
      if (active) tell('Không tải được ảnh mẫu. Hãy chọn ảnh của bạn.')
    })
    return () => { active = false }
  }, [])
  const previewAngle = !playing && isAngleTab ? (selected === 'start' ? (s.startAngle ?? 0) : (layer.bodyAngle ?? (slots.indexOf(selected) - 1) * s.swing)) : 0
  useEffect(() => mountPivot(canvas.current, s, images, playing, () => { setPreviewing(false); if (live) setIs916Mode(false) }, live, previewAngle, live), [s, images, playing, live, setIs916Mode, previewAngle])
  useEffect(() => {
    if (playing) return
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.isContentEditable) return
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return
      const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
      const d = dirs[e.key]
      if (!d) return
      e.preventDefault()
      const step = e.shiftKey ? 10 : 2
      const keysToMove = (arrangingAll && selectedKeys.length ? selectedKeys : [selected]).filter(k => !(s.lockBodyPos && k === 'body'))
      if (!keysToMove.length) return
      set(old => {
        const next = { ...old }
        for (const k of keysToMove) {
          if (k.startsWith('mark_')) {
            const slotKey = k.slice(5)
            const curSlot = old[slotKey]
            if (!curSlot) continue
            const mp = markPos(curSlot)
            next[slotKey] = {
              ...curSlot,
              markX: Math.max(50, Math.min(1030, mp.x + d[0] * step)),
              markY: Math.max(50, Math.min(1870, mp.y + d[1] * step))
            }
            continue
          }
          const cur = old[k]
          if (!cur) continue
          next[k] = {
            ...cur,
            x: Math.max(0, Math.min(1080, cur.x + d[0] * step)),
            y: Math.max(0, Math.min(1920, cur.y + d[1] * step))
          }
        }
        return next
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [playing, selected, selectedKeys, arrangingAll, s.lockBodyPos])
  function upload(key, label) {
    return <label className="sk-upload"><Upload size={14} />{label}
      <input hidden type="file" accept="image/*" onChange={async e => {
        const file = e.target.files[0]
        e.target.value = ''
        if (!file) return
        try {
          const img = await loadArt(file)
          await saveLocalImage('paper_pivot_img_' + key, file)
          update(old => ({ ...old, [key]: img }))
          if (key === 'desk') patch({ desk: true })
          else if (key === 'custom') patch({ hand: 'custom' })
          else select(key)
          tell('')
        } catch { tell('Không đọc được ảnh. Hãy thử PNG hoặc WebP.') }
      }} />
    </label>
  }
  function startCardDrag(e, key, mode = 'move') {
    if (playing || e.button !== 0) return
    if (s.lockBodyPos && key === 'body') return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const isMulti = e.ctrlKey || e.metaKey
    const wasSelected = selectedKeys.includes(key)
    let activeGroup = selectedKeys
    let toggleOffOnUp = false
    if (mode !== 'move') {
      select(key, false)
      activeGroup = [key]
    } else if (isMulti) {
      if (wasSelected) {
        toggleOffOnUp = true
      } else {
        activeGroup = [...selectedKeys, key]
        select(key, true)
      }
    } else if (!wasSelected) {
      select(key, false)
      activeGroup = [key]
    } else {
      selectRaw(key)
    }
    const p = point(canvas.current, e, false)
    const cur = s[key]
    const items = {}
    for (const k of activeGroup) {
      if (k.startsWith('mark_')) {
        const slotKey = k.slice(5)
        if (s[slotKey]) items[k] = markPos(s[slotKey])
      } else if (s[k]) {
        items[k] = { x: s[k].x, y: s[k].y }
      }
    }
    const baseCenter = (key === 'body' && previewAngle !== 0) ? (() => {
      const rad = previewAngle * Math.PI / 180
      const dx = cur.x - s.pin.x, dy = cur.y - s.pin.y
      return { x: s.pin.x + dx * Math.cos(rad) - dy * Math.sin(rad), y: s.pin.y + dx * Math.sin(rad) + dy * Math.cos(rad) }
    })() : (key.startsWith('mark_') ? markPos(s[key.slice(5)]) : { x: cur.x, y: cur.y })
    drag.current = {
      id: e.pointerId,
      key,
      mode,
      moved: false,
      toggleOffOnUp,
      collapseOnUp: !isMulti && wasSelected && activeGroup.length > 1,
      items,
      startX: p.x,
      startY: p.y,
      startW: key.startsWith('mark_') ? (s[key.slice(5)]?.markScale ?? 100) : cur?.w,
      centerX: baseCenter.x,
      centerY: baseCenter.y,
      startPointerAngle: Math.atan2(p.y - baseCenter.y, p.x - baseCenter.x) * 180 / Math.PI,
      startCardAngle: key.startsWith('mark_') ? (s[key.slice(5)]?.markAngle ?? 0) : (cur?.angle ?? 0)
    }
  }
  function moveCardDrag(e) {
    if (playing || drag.current?.id !== e.pointerId) return
    const p = point(canvas.current, e, false)
    const { key, mode } = drag.current
    if (Math.hypot(p.x - drag.current.startX, p.y - drag.current.startY) > 3) {
      drag.current.moved = true
    }
    if (mode === 'resize') {
      const delta = Math.max(p.x - drag.current.startX, p.y - drag.current.startY)
      if (key.startsWith('mark_')) {
        const slotKey = key.slice(5)
        const markScale = Math.round(Math.max(30, Math.min(250, drag.current.startW + delta * 0.8)))
        set(old => {
          if (old.linkCardSize) {
            const next = { ...old }
            for (const k of slots) next[k] = { ...old[k], markScale }
            return next
          }
          return { ...old, [slotKey]: { ...old[slotKey], markScale } }
        })
        return
      }
      const w = Math.round(Math.max(40, Math.min(1800, drag.current.startW + delta * 2)))
      set(old => {
        if (old.linkCardSize && slots.includes(key)) {
          const next = { ...old }
          for (const k of slots) next[k] = { ...old[k], w }
          return next
        }
        return { ...old, [key]: { ...old[key], w } }
      })
    } else if (mode === 'rotate') {
      const a = Math.atan2(p.y - drag.current.centerY, p.x - drag.current.centerX) * 180 / Math.PI
      const delta = ((a - drag.current.startPointerAngle + 540) % 360) - 180
      const angle = Math.round(((drag.current.startCardAngle + delta + 540) % 360) - 180)
      if (key.startsWith('mark_')) {
        const slotKey = key.slice(5)
        set(old => ({ ...old, [slotKey]: { ...old[slotKey], markAngle: angle } }))
      } else {
        set(old => ({ ...old, [key]: { ...old[key], angle } }))
      }
    } else {
      const dx = p.x - drag.current.startX
      const dy = p.y - drag.current.startY
      const items = drag.current.items
      set(old => {
        const next = { ...old }
        for (const [k, initPos] of Object.entries(items)) {
          if (k.startsWith('mark_')) {
            const slotKey = k.slice(5)
            if (!old[slotKey]) continue
            next[slotKey] = {
              ...old[slotKey],
              markX: Math.round(Math.max(50, Math.min(1030, initPos.x + dx))),
              markY: Math.round(Math.max(50, Math.min(1870, initPos.y + dy)))
            }
            continue
          }
          if (!old[k]) continue
          next[k] = {
            ...old[k],
            x: Math.round(Math.max(0, Math.min(1080, initPos.x + dx))),
            y: Math.round(Math.max(0, Math.min(1920, initPos.y + dy)))
          }
        }
        return next
      })
    }
  }
  function endCardDrag(e) {
    if (drag.current?.id !== e.pointerId) return
    const { key, moved, toggleOffOnUp, collapseOnUp } = drag.current
    drag.current = null
    if (!moved) {
      if (toggleOffOnUp) select(key, true)
      else if (collapseOnUp) select(key, false)
    }
  }
  function startBodyAngleDrag(e) {
    if (playing || e.button !== 0) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = point(canvas.current, e, false)
    const startPointerAngle = Math.atan2(p.x - s.pin.x, s.pin.y - p.y) * 180 / Math.PI
    drag.current = {
      id: e.pointerId,
      mode: 'bodyAngle',
      startPointerAngle,
      startBodyAngle: previewAngle
    }
  }
  function moveBodyAngleDrag(e) {
    if (playing || drag.current?.id !== e.pointerId || drag.current.mode !== 'bodyAngle') return
    const p = point(canvas.current, e, false)
    const a = Math.atan2(p.x - s.pin.x, s.pin.y - p.y) * 180 / Math.PI
    const delta = ((a - drag.current.startPointerAngle + 540) % 360) - 180
    const bodyAngle = Math.round(Math.max(-180, Math.min(180, drag.current.startBodyAngle + delta)))
    if (selected === 'start') patch({ startAngle: bodyAngle })
    else change({ bodyAngle })
  }
  function press(e) {
    if (playing || e.button !== 0) return
    if (s.lockBodyPos && selected === 'body') return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    canvas.current.setPointerCapture(e.pointerId)
    const p = point(canvas.current, e, false)
    const direct = selected === 'pin' || selected === 'grip'
    drag.current = { id: e.pointerId, x: direct ? 0 : layer.x - p.x, y: direct ? 0 : layer.y - p.y }
    move(e)
  }
  function move(e) {
    if (playing || drag.current?.id !== e.pointerId) return
    const p = point(canvas.current, e, false)
    change({ x: Math.round(Math.max(0, Math.min(1080, p.x + drag.current.x))), y: Math.round(Math.max(0, Math.min(1920, p.y + drag.current.y))) })
  }
  const check = (key, label) => <label className="sk-check"><input type="checkbox" checked={s[key]} onChange={() => patch({ [key]: !s[key] })} />{label}</label>
  const choices = keys => keys.map(key => <button key={key} aria-pressed={selectedKeys.includes(key)} onClick={e => select(key, arrangingAll && (e.ctrlKey || e.metaKey))}>{names[key]}</button>)
  const control = (label, key, min, max) => <Range label={label} min={min} max={max} value={layer[key]} onChange={v => change({ [key]: v })} />
  return <div className={'sk-root ' + (live ? 'sk-live' : '')}>
    {!live && <aside>
      <div className="sk-header"><div className="sk-header-icon"><RotateCw size={18} /></div>
        <div className="sk-header-text"><h2>Xoay giấy chọn đáp án</h2><p>Nhân vật giấy · Khung dọc 9:16</p></div>
      </div>
      <section>
        <h3>01 / Nhân vật</h3>
        <div className="sk-row">{upload('base', 'Ảnh cố định')}{upload('body', 'Ảnh xoay')}</div>
        <p>Dùng hai PNG trong suốt. Chọn lớp rồi kéo trên ảnh để căn vị trí. Bấm vào eo để đặt chốt, vào tay áo để đặt nhíp sau khi chọn công cụ tương ứng.</p>
        <div className="sk-row">{choices(['base', 'body'])}</div>
        <div className="sk-row">{choices(['pin', 'grip'])}</div>
        {check('lockBodyPos', '🔒 Chốt vị trí ảnh xoay (chỉ xoay)')}
        <button
          type="button"
          aria-pressed={arrangingAll}
          onClick={() => setArrangingAll(v => !v)}
        >
          {arrangingAll ? '✓ Xong kéo thả tất cả' : '✋ Kéo thả tất cả thành phần'}
        </button>
      </section>
      <section>
        <h3>02 / Ba lựa chọn</h3>
        <button type="button" aria-pressed={selected === 'start'} onClick={() => select('start')}>
          Khởi đầu ({s.startAngle ?? 0}°)
        </button>
        <nav>
          {slots.map((key, i) => (
            <button key={key} aria-pressed={selectedKeys.includes(key)} onClick={e => select(key, arrangingAll && (e.ctrlKey || e.metaKey))}>
              {names[key]}{s.correct === i ? ' ✓' : ''}
            </button>
          ))}
        </nav>
        <button
          type="button"
          aria-pressed={arrangingAll}
          onClick={() => setArrangingAll(v => !v)}
        >
          {arrangingAll ? '✓ Xong kéo thả tất cả' : '✋ Kéo thả tất cả thành phần'}
        </button>
        {check('cards', 'Hiện ba thẻ phía sau nhân vật')}
        {check('linkCardSize', '🔗 Liên kết kích thước 3 đáp án')}
        {selected === 'start' && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-slate-300">Góc xoay ban đầu của ảnh xoay khi bắt đầu Chạy thử hoặc Khởi chạy. Kéo nút ↻ trên sân khấu hoặc chỉnh thanh dưới đây.</p>
            <Range label="Góc khởi đầu (°)" min={-180} max={180} value={s.startAngle ?? 0} onChange={startAngle => patch({ startAngle })} />
            <button type="button" onClick={() => patch({ startAngle: 0 })}>Đặt góc khởi đầu về 0°</button>
          </div>
        )}
        {slots.includes(selected) && <>
          <label className="sk-check">
            <input
              type="radio"
              name="pivot-correct-choice"
              checked={s.correct === slots.indexOf(selected)}
              onChange={() => patch({ correct: slots.indexOf(selected) })}
            />
            Chọn {names[selected].toLowerCase()} làm đáp án đúng (1/3)
          </label>
          {upload(selected, 'Tải ảnh thay thẻ ' + names[selected].toLowerCase())}
          {images[selected] ? <button onClick={() => { removeLocalImage('paper_pivot_img_' + selected); update({ ...images, [selected]: null }) }}>Dùng lại thẻ chữ</button> :
            <label className="sk-row">Chữ trên thẻ<input className="bg-slate-800 rounded-lg text-center py-2 w-16" maxLength={5} value={layer.text} onChange={e => change({ text: e.target.value })} /></label>}
          {control('Góc thẻ (°)', 'angle', -180, 180)}
          {control('Góc ảnh xoay (°)', 'bodyAngle', -180, 180)}
          {control('Tọa độ X', 'x', 0, 1080)}
          {control('Tọa độ Y', 'y', 0, 1920)}
          {control('Kích thước', 'w', 40, 1800)}
          <button type="button" onClick={() => change({ x: initial[selected].x, y: initial[selected].y, w: initial[selected].w, angle: initial[selected].angle, bodyAngle: initial[selected].bodyAngle, markX: undefined, markY: undefined, markAngle: undefined, markScale: undefined })}>
            Đặt lại vị trí {names[selected].toLowerCase()}
          </button>
        </>}
      </section>
      {!isAngleTab && <section>
        <h3>03 / {names[selected]}<button disabled={s.lockBodyPos && selected === 'body'} onClick={() => change({ x: initial[selected].x, y: initial[selected].y, ...(layer.w ? { w: initial[selected].w } : {}), ...(initial[selected].angle !== undefined ? { angle: initial[selected].angle } : {}) })}>Đặt lại vị trí</button></h3>
        {s.lockBodyPos && selected === 'body' ? (
          <p className="text-amber-300 text-xs">Ảnh xoay đã chốt vị trí — chỉ dùng để xoay theo các lựa chọn. Bỏ chọn "🔒 Chốt vị trí ảnh xoay" nếu muốn di chuyển lại.</p>
        ) : (
          <>
            {control('Tọa độ X', 'x', 0, 1080)}
            {control('Tọa độ Y', 'y', 0, 1920)}
            {layer.w && control('Kích thước', 'w', 40, 1800)}
            {(selected === 'base' || selected === 'body') && <Range label="Góc nghiêng (°)" min={-180} max={180} value={layer.angle ?? 0} onChange={angle => change({ angle })} />}
          </>
        )}
      </section>}
      <section>
        <h3>04 / Mặt bàn</h3>
        {upload('desk', 'Tải ảnh nền')}
        {check('desk', 'Dùng mặt bàn thay nền sân khấu')}
        {error && <p role="alert">{error}</p>}
      </section>
    </aside>}
    <div className="sk-view" style={live ? undefined : { containerType: 'size', display: 'grid', placeItems: 'center' }}>
      <div className="sk-board" style={live ? undefined : { width: 'min(100cqw, 56.25cqh)' }}>
        {!s.desk && <StageBackgroundOverlay />}
        <canvas ref={canvas} width="1080" height="1920" aria-label="Sân khấu xoay giấy"
          onPointerDown={press} onPointerMove={move} onLostPointerCapture={() => { drag.current = null }} />
        {!playing && arrangingAll && ['base', 'body', ...slots, 'pin', 'grip'].map((key) => {
          const item = s[key]
          if (!item) return null
          if (slots.includes(key) && !s.cards) return null
          if (key === 'pin' && !s.showPin) return null
          const isSel = selectedKeys.includes(key)
          const isPrimary = selected === key
          const isPoint = key === 'pin' || key === 'grip'
          if (isPoint) {
            let px = item.x, py = item.y
            if (key === 'grip' && previewAngle !== 0) {
              const rad = previewAngle * Math.PI / 180
              const dx = item.x - s.pin.x, dy = item.y - s.pin.y
              px = s.pin.x + dx * Math.cos(rad) - dy * Math.sin(rad)
              py = s.pin.y + dx * Math.sin(rad) + dy * Math.cos(rad)
            }
            return (
              <div
                key={key}
                onPointerDown={e => startCardDrag(e, key, 'move')}
                onPointerMove={moveCardDrag}
                onPointerUp={endCardDrag}
                onLostPointerCapture={() => { drag.current = null }}
                className={`absolute z-40 w-9 h-9 rounded-full border-2 border-dashed cursor-move touch-none select-none flex items-center justify-center transition-colors ${isSel ? 'border-amber-400 bg-amber-400/30' : 'border-emerald-400/90 bg-emerald-500/20 hover:border-amber-300'
                  }`}
                style={{
                  left: px / 10.8 + '%',
                  top: py / 19.2 + '%',
                  transform: 'translate(-50%,-50%)'
                }}
                title={names[key]}
              />
            )
          }
          const img = images[key]
          const isSlot = slots.includes(key)
          const slotIdx = slots.indexOf(key)
          let drawW = item.w
          let boxH = item.w
          if (isSlot) {
            const ratio = img ? img.height / img.width : 1
            boxH = img ? Math.round(drawW * (ratio > 1 ? 1 : ratio)) : Math.round(drawW * 216 / 220)
            drawW = img && ratio > 1 ? Math.round(drawW / ratio) : drawW
          } else if (img) {
            boxH = Math.round(drawW * img.height / img.width)
          } else {
            boxH = Math.round(drawW * 0.7)
          }
          let boxX = item.x, boxY = item.y, boxRot = item.angle || 0
          if (key === 'body' && previewAngle !== 0) {
            const rad = previewAngle * Math.PI / 180
            const dx = item.x - s.pin.x, dy = item.y - s.pin.y
            boxX = s.pin.x + dx * Math.cos(rad) - dy * Math.sin(rad)
            boxY = s.pin.y + dx * Math.sin(rad) + dy * Math.cos(rad)
            boxRot = (item.angle || 0) + previewAngle
          }
          const bodyLocked = key === 'body' && s.lockBodyPos
          return (
            <div
              key={key}
              onPointerDown={bodyLocked ? undefined : e => startCardDrag(e, key, 'move')}
              onPointerMove={bodyLocked ? undefined : moveCardDrag}
              onPointerUp={bodyLocked ? undefined : endCardDrag}
              onLostPointerCapture={bodyLocked ? undefined : () => { drag.current = null }}
              className={`absolute ${isSlot ? 'z-30' : 'z-20'} ${bodyLocked ? 'pointer-events-none opacity-65' : 'cursor-move'} touch-none select-none rounded-lg border-2 border-dashed transition-colors ${isSel && !bodyLocked ? 'border-amber-400 bg-amber-400/15' : 'border-sky-400/75 bg-sky-400/10 hover:border-amber-300'
                }`}
              style={{
                left: boxX / 10.8 + '%',
                top: boxY / 19.2 + '%',
                width: drawW / 10.8 + '%',
                height: boxH / 19.2 + '%',
                transform: `translate(-50%,-50%) rotate(${boxRot}deg)`
              }}
              title={`${bodyLocked ? '🔒 ' : ''}${names[key]}${isSlot && s.correct === slotIdx ? ' ✓' : ''}`}
            >
              {isPrimary && selectedKeys.length === 1 && !bodyLocked && (
                <>
                  <span
                    onPointerDown={e => startCardDrag(e, key, 'rotate')}
                    onPointerMove={moveCardDrag}
                    onPointerUp={endCardDrag}
                    onLostPointerCapture={() => { drag.current = null }}
                    title={`Kéo để xoay góc ${names[key].toLowerCase()}`}
                    className="absolute left-0 bottom-0 -translate-x-1/2 translate-y-1/2 w-5 h-5 rounded-full bg-sky-400 text-slate-950 border border-white text-[11px] font-bold grid place-items-center cursor-grab active:cursor-grabbing"
                  >
                    ↻
                  </span>
                  <span
                    onPointerDown={e => startCardDrag(e, key, 'resize')}
                    onPointerMove={moveCardDrag}
                    onPointerUp={endCardDrag}
                    onLostPointerCapture={() => { drag.current = null }}
                    title="Kéo để đổi kích thước"
                    className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-5 h-5 rounded bg-amber-400 text-slate-950 border border-white text-[10px] font-bold grid place-items-center cursor-nwse-resize"
                  >
                    ↘
                  </span>
                </>
              )}
            </div>
          )
        })}
        {!playing && !arrangingAll && !isAngleTab && <div className="absolute z-30 pointer-events-none rounded-full border-2 border-dashed border-sky-500 shadow-sm"
          style={{ left: layer.x / 10.8 + '%', top: layer.y / 19.2 + '%', width: 22, height: 22, transform: 'translate(-50%,-50%)' }} />}
        {!playing && isAngleTab && (() => {
          const rad = previewAngle * Math.PI / 180
          const dx = s.body.x - s.pin.x
          const dy = (s.body.y + 20) - s.pin.y
          const hx = Math.max(40, Math.min(1040, s.pin.x + dx * Math.cos(rad) - dy * Math.sin(rad)))
          const hy = Math.max(40, Math.min(1880, s.pin.y + dx * Math.sin(rad) + dy * Math.cos(rad)))
          return (
            <button
              type="button"
              onPointerDown={startBodyAngleDrag}
              onPointerMove={moveBodyAngleDrag}
              onPointerUp={() => { drag.current = null }}
              onLostPointerCapture={() => { drag.current = null }}
              title={selected === 'start' ? 'Kéo để xoay góc khởi đầu' : 'Kéo để xoay góc ảnh cho lựa chọn này'}
              className="absolute z-40 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-sky-400 hover:bg-sky-300 text-slate-950 border-2 border-white text-sm font-bold shadow-lg cursor-grab active:cursor-grabbing touch-none select-none grid place-items-center"
              style={{ left: hx / 10.8 + '%', top: hy / 19.2 + '%' }}
            >
              ↻
            </button>
          )
        })()}
        {!playing && arrangingAll && s.marker && slots.map((slotKey, idx) => {
          const mPos = markPos(s[slotKey])
          const markKey = 'mark_' + slotKey
          const isSel = selectedKeys.includes(markKey)
          const isOk = s.correct === idx
          const mSize = Math.round(136 * ((s[slotKey]?.markScale ?? 100) / 100))
          return (
            <div
              key={markKey}
              onPointerDown={e => startCardDrag(e, markKey, 'move')}
              onPointerMove={moveCardDrag}
              onPointerUp={endCardDrag}
              onLostPointerCapture={() => { drag.current = null }}
              title={`Kéo để chỉnh vị trí dấu ${isOk ? '✓' : '✕'} của đáp án ${names[slotKey].toLowerCase()}`}
              className={`absolute z-40 rounded-full border-2 border-dashed cursor-move touch-none select-none flex items-center justify-center transition-colors ${isSel
                ? 'border-amber-400 bg-amber-400/25'
                : isOk
                  ? 'border-emerald-400/90 bg-emerald-500/15 hover:border-amber-300'
                  : 'border-rose-400/90 bg-rose-500/15 hover:border-amber-300'
                }`}
              style={{
                left: mPos.x / 10.8 + '%',
                top: mPos.y / 19.2 + '%',
                width: mSize / 10.8 + '%',
                height: mSize / 19.2 + '%',
                transform: `translate(-50%,-50%) rotate(${s[slotKey]?.markAngle || 0}deg)`
              }}
            >
              {isSel && selectedKeys.length === 1 && (
                <>
                  <span
                    onPointerDown={e => startCardDrag(e, markKey, 'rotate')}
                    onPointerMove={moveCardDrag}
                    onPointerUp={endCardDrag}
                    onLostPointerCapture={() => { drag.current = null }}
                    title="Kéo để xoay góc dấu"
                    className="absolute left-0 bottom-0 -translate-x-1/2 translate-y-1/2 w-5 h-5 rounded-full bg-sky-400 text-slate-950 border border-white text-[11px] font-bold grid place-items-center cursor-grab active:cursor-grabbing"
                  >
                    ↻
                  </span>
                  <span
                    onPointerDown={e => startCardDrag(e, markKey, 'resize')}
                    onPointerMove={moveCardDrag}
                    onPointerUp={endCardDrag}
                    onLostPointerCapture={() => { drag.current = null }}
                    title="Kéo để đổi kích thước dấu"
                    className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-5 h-5 rounded bg-amber-400 text-slate-950 border border-white text-[10px] font-bold grid place-items-center cursor-nwse-resize"
                  >
                    ↘
                  </span>
                </>
              )}
            </div>
          )
        })}
        {!playing && arrangingAll && (
          <div
            onPointerDown={e => e.stopPropagation()}
            className="absolute top-2 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 whitespace-nowrap px-2.5 py-1 rounded-full bg-slate-900/85 backdrop-blur-md border border-white/15 text-white text-[11px] shadow-lg"
          >
            <span className="opacity-90">
              {selectedKeys.length > 1
                ? `Đã chọn ${selectedKeys.length} mục`
                : 'Ctrl+Click chọn nhiều'}
            </span>
            <button
              type="button"
              onClick={() => setArrangingAll(false)}
              className="px-2.5 py-0.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold cursor-pointer"
            >
              Xong
            </button>
          </div>
        )}
      </div>
    </div>
    {!live && <aside className="sk-list">
      <button className="sk-start" onClick={() => setPreviewing(v => !v)}>
        {previewing ? <><Square size={15} />Dừng chạy thử</> : <><Play size={16} />Chạy thử</>}
      </button>
      <section>
        <h3>Đáp án đúng (chọn 1 trong 3)</h3>
        <div className="sk-row">
          {slots.map((key, i) => (
            <button key={key} aria-pressed={s.correct === i} onClick={() => patch({ correct: i })} className="flex items-center justify-center gap-1.5">
              {images[key] && <img src={images[key].toDataURL()} alt={names[key]} className="w-5 h-5 object-contain rounded bg-white/90" />}
              <span>{names[key]} {s.cards && !images[key] ? s[key].text : ''}</span>
              <span className="text-xs opacity-80">{s.correct === i ? '✓' : '✕'}</span>
            </button>
          ))}
        </div>
        {check('marker', 'Hiện dấu ✕ và ✓')}
        {s.marker && <Range label="Độ mờ dấu (%)" min={0} max={100} value={s.markerOpacity ?? 100} onChange={markerOpacity => patch({ markerOpacity })} />}
        {check('sound', 'Âm thanh đúng / sai')}
      </section>
      <section>
        <h3>Chuyển động</h3>
        <div className="sk-row">{['Thủ công', 'Tự diễn'].map((label, i) => <button key={label} aria-pressed={s.auto === !!i} onClick={() => patch({ auto: !!i })}>{label}</button>)}</div>
        <Range label="Góc xoay (°)" min={10} max={90} value={s.swing} onChange={swing => patch({ swing, left: { ...s.left, bodyAngle: -swing }, middle: { ...s.middle, bodyAngle: 0 }, right: { ...s.right, bodyAngle: swing } })} />
        <Range label="Tốc độ (%)" min={20} max={220} value={s.speed} onChange={speed => patch({ speed })} />
        {s.auto && <>
          <label className="flex flex-col gap-1 text-xs text-slate-300">
            <span>Thứ tự tự diễn</span>
            <select
              aria-label="Thứ tự tự diễn"
              value={s.autoOrderMode || 'wrong-first'}
              onChange={e => patch({ autoOrderMode: e.target.value })}
            >
              <option value="wrong-first">Sai trước → Đúng cuối</option>
              <option value="random">Xáo trộn ngẫu nhiên</option>
              <option value="direct">Đúng trước → Sai sau</option>
              <option value="custom">Tự đặt thứ tự xoay</option>
            </select>
          </label>
          {s.autoOrderMode === 'custom' && (
            <div className="grid grid-cols-3 gap-1.5">
              {[0, 1, 2].map(stepIdx => {
                const curOrder = s.customOrder || [2, 1, 0]
                const val = curOrder[stepIdx] ?? -1
                return (
                  <label key={stepIdx} className="flex flex-col gap-1 text-[11px] text-slate-300">
                    <span>Lần {stepIdx + 1}</span>
                    <select
                      value={val}
                      onChange={e => {
                        const next = [...(s.customOrder || [2, 1, 0])]
                        next[stepIdx] = Number(e.target.value)
                        patch({ customOrder: next })
                      }}
                    >
                      {slots.map((k, si) => <option key={k} value={si}>{names[k]}</option>)}
                    </select>
                  </label>
                )
              })}
            </div>
          )}
          {check('loop', 'Lặp lại sau khi chọn đúng')}
        </>}
        <p>{s.auto ? 'Nhíp thử hai lựa chọn sai trước khi xoay tới đáp án đúng.' : 'Kéo theo vòng cung quanh chốt và thả để chọn đáp án gần nhất.'}</p>
      </section>
      <section>
        <h3>Nhíp và chốt xoay</h3>
        <select aria-label="Loại nhíp" value={s.hand} onChange={e => patch({ hand: e.target.value })}>
          <option value="real">Tay thật và nhíp</option><option value="cartoon">Tay 2D và nhíp</option>
          <option value="finger">Ngón trỏ 2D đẩy</option>
          <option value="tool">Chỉ nhíp</option>{images.custom && <option value="custom">Ảnh tay riêng</option>}<option value="off">Ẩn nhíp</option>
        </select>
        {upload('custom', 'Tải ảnh tay riêng')}
        <Range label="Cỡ tay (%)" min={30} max={250} value={s.handSize} onChange={handSize => patch({ handSize })} />
        <Range label="Góc tay (°)" min={-180} max={180} value={s.tilt} onChange={tilt => patch({ tilt })} />
        {s.hand === 'custom' && <>
          <Range label="Đầu nhíp X (%)" min={0} max={100} value={s.tipX ?? 0} onChange={tipX => patch({ tipX })} />
          <Range label="Đầu nhíp Y (%)" min={0} max={100} value={s.tipY ?? 50} onChange={tipY => patch({ tipY })} />
        </>}
        {check('showPin', 'Hiện chốt tròn')}
      </section>
      <section>
        <h3>Điều khiển khi quay</h3>
        <div className="sk-key"><kbd>{s.auto ? 'Space' : '1 / 2 / 3'}</kbd>{s.auto ? 'Dừng / tiếp tục' : 'Trái / giữa / phải'}</div>
        <div className="sk-key"><kbd>R</kbd>Chạy lại</div>
        <div className="sk-key"><kbd>Esc</kbd>Trở về chỉnh sửa</div>
      </section>
    </aside>}
  </div>
}
