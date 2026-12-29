import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, FlagTriangleRight, Pause, Play, RotateCcw, SkipBack, Volume2, VolumeX, X } from 'lucide-react'
import { loadLocalRecord, saveLocalRecord } from '../../utils/localImageStorage'
import { approach, clash, restoreProject, initialFrame, planRace, stepRace, resultFor } from './race'
import {
  MARIO_AUDIO_BY_ID,
  MARIO_BGM_TRACKS,
  DEFAULT_MARIO_BGM_ID,
} from '../../utils/superMarioAudio'
import {
  DUONG_DUA_DEFAULTS,
  playDuongDuaClip,
} from '../../utils/duongDuaAudio'
import { resolveArt } from './art'
import RaceEditor from './RaceEditor'
import RaceStage from './RaceStage'
import './runner.css'

// Store the complete project atomically, including the original blobs. Object URLs
// are recreated per session and never written to the project.
function useProject(userId) {
  const key = 'runner-v1-'+(userId || 'local')
  const [project,setProject] = useState(null)
  const [status,setStatus] = useState('')
  const [urls,setUrls] = useState({})
  const activeUrls = useRef({})
  const refreshUrls = useCallback(files=>{
    Object.values(activeUrls.current).forEach(url=>URL.revokeObjectURL(url))
    activeUrls.current = Object.fromEntries(Object.entries(files).map(([k,file])=>[k,URL.createObjectURL(file)]))
    setUrls(activeUrls.current)
  },[])
  const edits = useRef(0)
  const writes = useRef(Promise.resolve())
  useEffect(()=>{
    let active = true
    loadLocalRecord(key).then(data=>{
      if (!active) return
      const saved = restoreProject(data)
      refreshUrls(saved.files)
      setProject(saved)
    }).catch(()=>{
      if (active) setStatus('Không đọc được dữ liệu. Hãy cho phép lưu trữ trong trình duyệt và tải lại.')
    })
    return ()=>{
      active=false
      Object.values(activeUrls.current).forEach(url=>URL.revokeObjectURL(url))
    }
  },[key,refreshUrls])
  const change = useCallback(next=>{
    if (next.files !== project.files) refreshUrls(next.files)
    setProject(next)
    const revision = ++edits.current
    setStatus('Đang lưu…')
    writes.current = writes.current.then(()=>saveLocalRecord(key,next))
      .then(()=>{ if (revision===edits.current) setStatus('Đã lưu trên máy') })
      .catch(()=>{ if (revision===edits.current) setStatus('Chưa lưu được. Kiểm tra dung lượng trình duyệt.') })
  },[key,project,refreshUrls])
  return {project,change,status,urls}
}

export default function EvolutionRunner({userId,is916Mode,setIs916Mode}) {
  const {project,change,status,urls} = useProject(userId)
  const [index,setIndex] = useState(0)
  const [plan,setPlan] = useState(null)
  const [frame,setFrame] = useState(initialFrame)
  const [playing,setRunning] = useState(false)
  const running = playing && !frame.done
  const [sample,setSample] = useState('')
  const [error,setError] = useState('')
  const [loading,setLoading] = useState(false)
  const lane = useRef(0)
  const [wide,setWide] = useState(()=>window.innerWidth>window.innerHeight)
  const rotated = is916Mode && wide
  const [panel,setPanel] = useState(false)
  const [soundEnabled,setSoundEnabled] = useState(true)
  const bgmAudioRef = useRef(null)
  const sfxAudioRef = useRef(null)
  const prevAudioStateRef = useRef({ index: -1, picksCount: 0, phase: '' })
  const stop = useCallback(()=>{
    if (bgmAudioRef.current) bgmAudioRef.current.pause()
    if (sfxAudioRef.current) { sfxAudioRef.current.pause(); sfxAudioRef.current = null }
    prevAudioStateRef.current = { index: -1, picksCount: 0, phase: '' }
    setSample('')
    setRunning(false)
    setFrame(initialFrame())
    setPlan(null)
  },[])
  const play = useCallback((all=false)=>{
    if (!project || loading) return
    if (sfxAudioRef.current) { sfxAudioRef.current.pause(); sfxAudioRef.current = null }
    prevAudioStateRef.current = { index: -1, picksCount: 0, phase: '' }
    setSample('')
    lane.current=0
    setPlan(planRace(project,all ? 0 : index,all))
    setFrame(initialFrame())
    setRunning(true)
    setPanel(false)
  },[index,project,loading])
  const exit = useCallback(()=>{
    stop()
    setIs916Mode(false)
  },[stop,setIs916Mode])
  const toggleScore = useCallback(()=>{
    if (project && !loading) change({...project,showScore:!project.showScore})
  },[project,loading,change])
  const ready = !!project && !loading
  const launch = useEffectEvent(()=>play(true))
  // A scoreboard toggle updates the saved project without restarting the clock.
  const advance = useEffectEvent(delta=>{
    const side = lane.current
    setFrame(f=>f.done ? f : stepRace(project,plan,f,delta,side))
  })

  useEffect(()=>{
    const resize = ()=>setWide(window.innerWidth>window.innerHeight)
    window.addEventListener('resize',resize)
    return ()=>window.removeEventListener('resize',resize)
  },[])
  useEffect(()=>{
    if (!is916Mode || !ready) return
    const request = requestAnimationFrame(()=>launch())
    return ()=>cancelAnimationFrame(request)
  },[is916Mode,ready])
  useEffect(()=>{
    if (!running || !plan) return
    let request
    let last = performance.now()
    const tick = now=>{
      const delta = Math.min(.1,Math.max(0,(now-last)/1000))
      last=now
      advance(delta)
      request=requestAnimationFrame(tick)
    }
    request=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(request)
  },[plan,running])
  useEffect(()=>{
    const bgmOn = project?.bgmEnabled ?? true
    const trackId = project?.bgmTrackId || DEFAULT_MARIO_BGM_ID
    const bgmVol = (project?.bgmVolume ?? 45) / 100
    const bgmUrl = MARIO_AUDIO_BY_ID[trackId] || MARIO_BGM_TRACKS[0]?.url
    const shouldPlay = soundEnabled && bgmOn && running && frame.phase !== 'result' && !!bgmUrl
    if (!shouldPlay) {
      if (bgmAudioRef.current) bgmAudioRef.current.pause()
      return
    }
    let audio = bgmAudioRef.current
    if (!audio || audio.dataset.trackUrl !== bgmUrl) {
      if (audio) audio.pause()
      audio = new Audio(bgmUrl)
      audio.loop = true
      audio.dataset.trackUrl = bgmUrl
      bgmAudioRef.current = audio
    }
    audio.volume = Math.max(0, Math.min(1, bgmVol))
    audio.play().catch(()=>{})
  },[soundEnabled,project?.bgmEnabled,project?.bgmTrackId,project?.bgmVolume,running,frame.phase])
  useEffect(()=>{
    if (!project || !plan || !running) return
    const curRound = plan[frame.index]
    if (!curRound) return
    const sfxOn = soundEnabled && (project.sfxEnabled ?? true)
    const sfxVol = Math.max(0, Math.min(1, (project.sfxVolume ?? 70) / 100))
    const prev = prevAudioStateRef.current
    if (prev.index !== frame.index) {
      if (sfxOn && (project.sfxStart ?? true)) {
        playDuongDuaClip(project.sfxStartTrack || DUONG_DUA_DEFAULTS.start, sfxVol)
      }
      prevAudioStateRef.current = { index: frame.index, picksCount: 0, phase: frame.phase }
    }
    if (sfxOn && frame.picks.length > prevAudioStateRef.current.picksCount) {
      for (let i = prevAudioStateRef.current.picksCount; i < frame.picks.length; i++) {
        const pickedId = frame.picks[i]
        const item = project.items.find(it=>it.id===pickedId)
        if (item && item.points > 0) {
          if (project.sfxPickPos ?? true) {
            playDuongDuaClip(project.sfxPickPosTrack || DUONG_DUA_DEFAULTS.pickPos, sfxVol)
          }
        } else if (project.sfxPickNeg ?? true) {
          playDuongDuaClip(project.sfxPickNegTrack || DUONG_DUA_DEFAULTS.pickNeg, sfxVol)
        }
      }
    }
    if (sfxOn && (project.sfxApproach ?? true) && frame.phase === 'approach' && prevAudioStateRef.current.phase !== 'approach') {
      playDuongDuaClip(project.sfxApproachTrack || DUONG_DUA_DEFAULTS.approach, sfxVol)
    }
    if (sfxOn && (project.sfxFight ?? true) && frame.phase === 'fight' && prevAudioStateRef.current.phase !== 'fight') {
      sfxAudioRef.current = playDuongDuaClip(project.sfxFightTrack || DUONG_DUA_DEFAULTS.fight, sfxVol)
    }
    if (sfxOn && frame.phase === 'result' && prevAudioStateRef.current.phase !== 'result') {
      if (bgmAudioRef.current) bgmAudioRef.current.pause()
      if (sfxAudioRef.current) sfxAudioRef.current.pause()
      const { won } = resultFor(project, curRound, frame.picks)
      if (won && (project.sfxWin ?? true)) {
        sfxAudioRef.current = playDuongDuaClip(project.sfxWinTrack || DUONG_DUA_DEFAULTS.win, sfxVol)
      } else if (!won && (project.sfxLose ?? true)) {
        sfxAudioRef.current = playDuongDuaClip(project.sfxLoseTrack || DUONG_DUA_DEFAULTS.lose, sfxVol)
      }
    }
    prevAudioStateRef.current = { index: frame.index, picksCount: frame.picks.length, phase: frame.phase }
  },[project,plan,running,frame.index,frame.picks,frame.phase,soundEnabled])
  useEffect(()=>()=>{
    if (bgmAudioRef.current) { bgmAudioRef.current.pause(); bgmAudioRef.current = null }
    if (sfxAudioRef.current) { sfxAudioRef.current.pause(); sfxAudioRef.current = null }
  },[])
  useEffect(()=>{
    const keydown = e=>{
      if (e.ctrlKey || e.altKey || e.metaKey || e.target.closest('input,select,textarea,[contenteditable]')) return
      if (e.key==='Escape') return is916Mode ? exit() : stop()
      if (is916Mode && e.code==='KeyH' && !e.repeat) toggleScore()
      if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
        lane.current = e.key==='ArrowLeft'?0:1
        e.preventDefault()
      }
      if (e.code==='KeyR') play(is916Mode || plan?.length>1)
      if (e.code==='Space' && (is916Mode || !e.target.closest('button'))) {
        e.preventDefault()
        if (plan && !frame.done) setRunning(v=>!v)
        else play(is916Mode)
      }
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[exit,stop,plan,is916Mode,play,frame.done,toggleScore])

  const active = plan?.length>1 ? frame.index : index
  const patch = useCallback(data=>{
    stop()
    setIndex(active)
    change({...project,...data})
  },[project,stop,change,active])
  const upload = useCallback(async (id,file)=>{
    setError('')
    const files={...project.files}
    if (file) {
      const img=new Image()
      img.src=URL.createObjectURL(file)
      setLoading(true)
      try {
        await img.decode()
        files[id]=file
      } catch {
        setError('Ảnh không đọc được. Hãy thử PNG, WebP hoặc JPG.')
        return
      } finally {
        URL.revokeObjectURL(img.src)
        setLoading(false)
      }
    } else delete files[id]
    patch({files})
  },[project,patch])
  const items=project?.items
  const art=useMemo(()=>resolveArt(urls,items ?? []),[urls,items])
  // The editor includes file inputs and lane menus. Keep it out of the animation loop.
  const editor=useMemo(()=>project && <RaceEditor project={{...project,art}} patch={patch}
    index={active} upload={upload} toggleScore={toggleScore} setIndex={i=>{stop();setIndex(i)}}
    preview={key=>{stop();setIndex(active);setSample(key);setPanel(false)}}/>,
    [project,art,patch,active,upload,stop,toggleScore])
  if (!project && is916Mode) return <div className="p-6">
    {status ? 'Unable to load the race. Check browser storage and reload.' : 'Loading race…'}
    <button onClick={exit}>Exit</button></div>
  if (!project) return <div className="p-6">{status || 'Đang tải đường đua…'}</div>

  const round=plan?.[frame.index] ?? project.rounds[index]
  const current = active+1
  const sampleFrame = sample && {
    ...initialFrame(), phase:'result', picks:round.rows.map(row=>row.lanes[row.pick]),
    time: round.rows.length*project.interval + approach + clash + 1,
  }
  const control = () => plan && !frame.done ? setRunning(!running) : play()
  return <div className={'er '+(is916Mode?'er-full':panel?'er-edit':'')}>
    <section className="er-preview">
      {!is916Mode && <div className="er-top">
        <span><i className={running?'live':''}/> {frame.done?'Finished':running?'Running':plan?'Paused':'Preview'}</span>
        <button className="er-score" aria-pressed={project.showScore} disabled={loading}
          title="Ẩn hoặc hiện bảng tên và điểm. Khi quay 9:16, nhấn H." onClick={toggleScore}>
          {project.showScore ? <Eye/> : <EyeOff/>} Tên &amp; điểm
        </button>
        <button className="er-score" aria-pressed={soundEnabled}
          title="Bật hoặc tắt âm thanh" onClick={()=>setSoundEnabled(v=>!v)}>
          {soundEnabled ? <Volume2/> : <VolumeX/>} Âm thanh
        </button>
        <span>Round {current} / {project.rounds.length}</span>
        <button className="er-mobile" onClick={()=>{setRunning(false);setPanel(true)}}>Cài đặt</button>
      </div>}
      <div className="er-fit">
        <div className={'er-stage'+(rotated?' er-rotate':'')}>
          <RaceStage frame={sampleFrame || frame} round={sample ? {...round,result:sample} : round} {...{project,art,rotated}} onLane={side=>{lane.current=side}}/>
        </div>
      </div>
      {!is916Mode ? <div className="er-controls">
        <button onClick={stop} title="Về đầu"><SkipBack/></button>
        <button className="er-primary" onClick={control}>{running?<Pause/>:<Play/>}{running?'Tạm dừng':plan&&!frame.done?'Tiếp tục':'Chạy thử'}</button>
        <button onClick={()=>play(true)}><RotateCcw/> Chạy tất cả</button>
      </div> : <>
        <button className="er-exit" onClick={exit} title="Exit (Esc)" aria-label="Exit"><X/></button>
        {frame.done && <button className="er-replay" onClick={()=>play(true)}><RotateCcw/>Replay</button>}
      </>}
    </section>
    {!is916Mode && <aside>
      <header>
        <div className="er-logo"><FlagTriangleRight/></div>
        <div><h2>Đường đua tiến hóa</h2><small role="status">{status || 'Lưu tự động trên máy'}</small></div>
        <button className="er-mobile" onClick={()=>setPanel(false)}>Xem thử</button>
      </header>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={loading}>
        {editor}
      </fieldset>
    </aside>}
  </div>
}
