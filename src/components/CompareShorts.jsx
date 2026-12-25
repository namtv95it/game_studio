import { useEffect, useRef, useState } from 'react'
import { Download, Play, Upload, X } from 'lucide-react'
import { renderComparison } from './compareCanvas'
import CakeGame from './CakeGame'

function loadMedia(file, url) {
  return new Promise((resolve, reject) => {
    const video = file.type.startsWith('video/')
    const element = document.createElement(video ? 'video' : 'img')
    if (video) {
      element.muted = true
      element.playsInline = true
      element.preload = 'auto'
    }
    element.onerror = reject
    element[video ? 'onloadeddata' : 'onload'] = () => resolve({
      element, video, url, name: file.name,
      width: element.videoWidth || element.naturalWidth,
      height: element.videoHeight || element.naturalHeight,
    })
    element.src = url
  })
}

function createRecording(canvas, onFailure) {
  const stream = canvas.captureStream(30)
  const chunks = []
  try {
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm', videoBitsPerSecond: 10000000 })
    recorder.ondataavailable = e => chunks.push(e.data)
    recorder.onerror = onFailure
    recorder.start()
    return save => {
      if (save) recorder.onstop = () => {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }))
        link.download = 'comparison-shorts.webm'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      }
      if (recorder.state !== 'inactive') recorder.stop()
      stream.getTracks().forEach(track => track.stop())
    }
  } catch (error) {
    stream.getTracks().forEach(track => track.stop())
    throw error
  }
}

const button = 'inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold cursor-pointer disabled:opacity-50 hover:brightness-110'
const field = 'mt-1 block w-full bg-slate-950/60 border border-slate-700 rounded-lg px-3 py-2 text-white'

export default function CompareShorts(props) {
  const [game, setGame] = useState(true)
  return <>
    <div hidden={!game}><CakeGame {...props} active={game} onSwitch={() => setGame(false)} /></div>
    <div hidden={game}>
      <ComparisonEditor {...props} is916Mode={!game && props.is916Mode} active={!game} onSwitch={() => setGame(true)} />
    </div>
  </>
}

function ComparisonEditor({ is916Mode, setIs916Mode, active, onSwitch }) {
  const canvas = useRef(null)
  const urls = useRef(new Set())
  const [panels, setPanels] = useState([{ caption: 'WRONG', seconds: 4 }, { caption: 'RIGHT', seconds: 4 }])
  const [parallel, setParallel] = useState(false)
  const [mode, setMode] = useState('edit')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const total = parallel ? Math.max(...panels.map(p => p.seconds)) : panels[0].seconds + panels[1].seconds
  const playing = mode !== 'edit' || is916Mode

  useEffect(() => {
    const files = urls.current
    return () => {
      files.forEach(url => URL.revokeObjectURL(url))
      files.clear()
    }
  }, [])

  function update(index, changes) {
    setPanels(old => old.map((p, i) => i === index ? { ...p, ...changes } : p))
  }

  async function upload(index, file) {
    if (!file) return
    setLoading(true)
    setError('')
    const url = URL.createObjectURL(file)
    urls.current.add(url)
    try {
      const media = await loadMedia(file, url)
      if (!urls.current.has(url)) return
      const duration = media.element.duration
      replace(index, { media, ...(Number.isFinite(duration) && { seconds: Math.max(1, Math.min(60, Math.ceil(duration))) }) })
    } catch {
      URL.revokeObjectURL(url)
      urls.current.delete(url)
      setError('Không đọc được tệp. Hãy thử ảnh JPG, PNG hoặc video MP4, WebM khác.')
    } finally {
      setLoading(false)
    }
  }

  function replace(index, changes) {
    const previous = panels[index].media
    if (previous) {
      URL.revokeObjectURL(previous.url)
      urls.current.delete(previous.url)
    }
    update(index, changes)
  }

  useEffect(() => {
    function launch(event) {
      if (loading || mode === 'record') event.preventDefault()
      else {
        setError('')
        setMode('edit')
      }
    }
    if (!active) return
    window.addEventListener('app:launch-916', launch)
    return () => window.removeEventListener('app:launch-916', launch)
  }, [loading, mode, active])

  useEffect(() => {
    const ctx = canvas.current.getContext('2d')
    const draw = t => renderComparison(ctx, panels, t, parallel, total, !playing)
    draw(0)
    if (!playing) {
      const refresh = () => draw(0)
      const videos = panels.filter(p => p.media?.video).map(p => p.media.element)
      videos.forEach(video => video.addEventListener('seeked', refresh))
      return () => videos.forEach(video => video.removeEventListener('seeked', refresh))
    }
    let frame, start, recording, stopped = false
    const started = new Set()
    function exit() {
      setMode('edit')
      setIs916Mode(false)
    }
    function fail() {
      if (stopped) return
      setError('Không thể phát hoặc ghi video. Hãy kiểm tra định dạng tệp và thử lại trên Chrome.')
      exit()
    }
    function keydown(e) {
      if (e.key === 'Escape') exit()
    }
    function tick(now) {
      start ??= now
      const elapsed = Math.min(total, (now - start) / 1000)
      panels.forEach(({ media, seconds }, i) => {
        if (!media?.video) return
        const local = elapsed - (i && !parallel ? panels[0].seconds : 0)
        if (local < 0) return
        if (local >= seconds) media.element.pause()
        else if (!started.has(i)) {
          started.add(i)
          media.element.play().catch(fail)
        }
      })
      draw(elapsed)
      if (elapsed < total) frame = requestAnimationFrame(tick)
      else {
        recording?.(true)
        recording = null
        if (!is916Mode) exit()
      }
    }
    try {
      if (mode === 'record') recording = createRecording(canvas.current, fail)
      frame = requestAnimationFrame(tick)
    } catch { fail() }
    window.addEventListener('keydown', keydown)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      recording?.(false)
      window.removeEventListener('keydown', keydown)
      panels.forEach(({ media }) => {
        if (media?.video) {
          media.element.pause()
          media.element.currentTime = 0
        }
      })
    }
  }, [panels, parallel, total, mode, playing, is916Mode, setIs916Mode])

  return (
    <div className={is916Mode ? 'fixed inset-0 z-50 grid place-items-center bg-black' : 'absolute inset-0 overflow-auto bg-slate-950'}>
      <div className={is916Mode ? 'contents' : 'mx-auto max-w-5xl flex flex-col md:flex-row items-center md:items-start justify-center gap-6 p-4 md:p-7'}>
        <canvas ref={canvas} width={1080} height={1920}
          onClick={() => { if (is916Mode) setIs916Mode(false) }}
          className={is916Mode ? 'max-h-dvh max-w-full cursor-pointer' : 'rounded-2xl max-w-full max-h-[48dvh] md:max-h-[calc(100dvh-120px)] md:sticky md:top-5 ring-1 ring-slate-700 shadow-2xl'} />
        {!is916Mode && <section className="w-full max-w-lg space-y-4 text-sm pb-5">
          <div className="flex items-center justify-between gap-3">
            <button disabled={playing || loading} onClick={onSwitch} className="text-teal-300 cursor-pointer">← Về game xếp bánh</button>
            <h2 className="font-black">Ghép video</h2>
            <span className="text-teal-300 font-bold">9:16 · {total}s</span>
          </div>
          <fieldset disabled={playing || loading} className="space-y-3 disabled:opacity-60">
            {panels.map((p, i) => (
              <div key={i} className="rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className={i ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>{i ? '02 · Đúng chuẩn' : '01 · Làm ẩu, hỏng, ghê sợ'}</h3>
                  {p.media && <button onClick={() => replace(i, { media: null })} className="flex gap-1 text-xs items-center cursor-pointer"><X size={14}/> Về mẫu</button>}
                </div>
                <label className="flex gap-2 items-center justify-center border border-dashed border-slate-600 hover:border-sky-300 rounded-xl p-3 cursor-pointer">
                  <Upload size={16}/><span className="truncate">{p.media?.name || 'Chọn ảnh hoặc video'}</span>
                  <input className="sr-only" type="file" accept="image/*,video/*" onChange={e => { upload(i, e.target.files[0]); e.target.value = '' }} />
                </label>
                <div className="grid grid-cols-2 gap-4 text-slate-300">
                  <label>Nhãn hiển thị<input className={field} value={p.caption} placeholder="Ẩn nhãn" maxLength={32} onChange={e => update(i, { caption: e.target.value })}/></label>
                  <label>Thời lượng · {p.seconds}s<input type="range" min="1" max="60" value={p.seconds} className="block mt-4 w-full accent-teal-400" onChange={e => update(i, { seconds: Number(e.target.value) })}/></label>
                </div>
                {p.media && <label className="flex gap-2 items-center"><input type="checkbox" checked={!!p.fit} onChange={e => update(i, { fit: e.target.checked })}/>Hiện toàn bộ khung hình</label>}
              </div>
            ))}
            <div className="flex rounded-xl bg-slate-800 p-1">
              {['Hé lộ lần lượt', 'Phát song song'].map((text, i) => <button key={text} aria-pressed={parallel === !!i} className="flex-1 py-2 cursor-pointer rounded-lg aria-pressed:bg-slate-600 font-semibold" onClick={() => setParallel(!!i)}>{text}</button>)}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-rose-300">{error}</p>}
          <div className="flex gap-3">
            {playing ? <button className={button + ' bg-rose-700 flex-1'} onClick={() => setMode('edit')}>{mode === 'record' ? 'Hủy ghi' : 'Dừng xem thử'}</button> :
              ['preview', 'record'].map(action => <button key={action} disabled={loading} onClick={() => { setError(''); setMode(action) }} className={button + (action === 'record' ? ' flex-1 bg-teal-400 text-slate-950' : ' bg-slate-700')}>
                {action === 'record' ? <><Download size={16}/> Ghi và tải WebM</> : <><Play size={16}/> Xem thử</>}
              </button>)}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">{loading ? 'Đang đọc tệp…' : 'Video 1080 × 1920 không tiếng. Giữ tab mở khi ghi. Bấm Khởi Chạy để ẩn giao diện, chạm vào hình hoặc nhấn Esc để thoát.'}</p>
        </section>}
      </div>
    </div>
  )
}
