import { Images, RotateCcw, Scissors, Sliders, Upload } from 'lucide-react'
import { StageBackgroundOverlay } from '../context/StageBackgroundContext'
import { useCallback, useEffect, useRef, useState } from 'react'
import { box, label } from './compareCanvas'
import { createMakeoverAudio } from './makeoverAudio'

import { stages, initCombo, work, finishStep, paintFull, paintProgress, paintEffects, drawSprite, spriteUrls, loadSprites } from './makeover'
import body from '../assets/rumi/full.png'
import neutral from '../assets/rumi/neutral.png'
import worried from '../assets/rumi/worried.png'
import angry from '../assets/rumi/angry.png'
import happy from '../assets/rumi/happy.png'

const rumiSettings = {top:585,scale:0.65}
const customSettings = {top:468,scale:1}
const loadPortraits = () => Promise.all([neutral,worried,angry,happy,body].map(async src => {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}))

const moods = ['Bình thường', 'Lo lắng', 'Tức giận', 'Vui mừng']

const ink = '#301e42'
const random = limit => Math.random() * limit
function grow(game, count) {
  for (let i = 0; i < count; i++) {
    const x = random(2) - 1
    const y = Math.sqrt(1 - x*x) * random(1) - Math.abs(x)*.3
    game.hairs.push({ x: x*169, y: game.rumi ? 42*y - 123*Math.pow(Math.abs(x),3.5) : y*108, len: 54 + random(58), bend: 36*x+random(24)-12, shade: Math.floor(random(4)) })
  }
}
function fresh(rumi,combo) {
  const g = { rumi, hairs: [], debris: [], tool: -1, hover: -1, down: false, sticky: false, angry: 0 }
  grow(g, 750)
  initCombo(g,combo)
  return g
}
function oval(c,x,y,w,h,color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x,y,w,h,0,0,Math.PI*2)
  c.fill()
}
function applyTool(g, settings) {
  if (!g.down || g.tool<0 || g.pause || g.step===4) return
  if(g.step!==2) return work(g)
  const x = (g.x-270)/settings.scale
  const y = (g.y-settings.top)/settings.scale
  const hits = h => Math.hypot(h.x-x,h.y-y) < 51/settings.scale
  if (g.tool===2) {
    const remaining = []
    for (const h of g.hairs) {
      if (hits(h)) {
        g.debris.push({...h,vx:random(330)-165,vy:-random(270)})
      } else remaining.push(h)
    }
    g.hairs = remaining.length<16 ? [] : remaining
    g.angry = 0
    if (!g.hairs.length) finishStep(g)
  } else if (!g.used && g.hairs.some(hits)) {
    g.used = true
    g.angry = 1.2
    if (g.tool===0) grow(g,Math.min(190,1600-g.hairs.length))
    else g.sticky = true
  }
}

function paint(c,g,settings,images,dt,useStage) {
  const win = g.step===4
  const stage=stages[g.step]
  g.angry = Math.max(0,g.angry-dt)
  const hover = g.hover>=0 ? g.hover : g.tool
  const mood = win || g.pause ? 3 : g.angry ? 2 : hover===stage.correct ? 3 : hover>=0 || g.step===0 ? 1 : 0
  c.clearRect(0,0,540,960)
  if (!useStage) {
  const bg = c.createLinearGradient(0,0,0,960)
  bg.addColorStop(0,'#68e0f3')
  bg.addColorStop(1,'#d2b5ff')
  box(c,0,0,540,960,0,bg)
  for(let i=0;i<28;i++) oval(c,i*127%540,i*73%960,8+i%4*6,8+i%4*6,'#ffffff35')
  }
  box(c,107,45,326,66,33,ink)
  if(g.combo && !win)paintProgress(c,g)
  const title=win?'PERFECT!':g.pause?'GREAT!':g.angry?'OOPS!':hover>=0?(hover===stage.correct?'YES!':'OH NO!'):g.combo?stage.title:'HELP ME!'
  label(c,title,270,80,35,win?'#85fbd1':'white',282)
  c.save()
  const img = images[mood] || images[0]
  if(g.combo && ![1,2].includes(g.step)){
    paintFull(c,g,images[4],img)
  } else if (img) {
    const k = g.rumi ? 630/img.width : Math.min(506/img.width,550/img.height)
    c.drawImage(img,270-img.width*k/2,423-img.height*k/2,img.width*k,img.height*k)
    if (!images[mood] && mood) label(c,['','😰','😡','😍'][mood],460,153,58,ink,80)
  }
  if(g.step===1 || g.step===2 || !g.combo){
  c.translate(270,settings.top)
  c.scale(settings.scale,settings.scale)
  c.lineCap='round'
  c.lineWidth=10
  for(const h of g.hairs) {
    c.strokeStyle = (g.sticky?['#742e8c','#a03bc1','#dc72ee','#7339be']:['#24142e','#462240','#5d3346','#382035'])[h.shade]
    c.beginPath()
    c.moveTo(h.x,h.y)
    c.quadraticCurveTo(h.x+h.bend+18,h.y+24,h.x+h.bend,h.y+h.len*(g.sticky?1.65:1))
    c.stroke()
  }
  g.debris = g.debris.filter(h=>{
    h.x+=h.vx*dt
    h.vy+=1400*dt
    h.y+=h.vy*dt
    box(c,h.x,h.y,6,16,3,ink)
    return h.y<800
  })
  }
  c.restore()
  paintEffects(c,g,dt)
  if(win) {
    for(let i=0;i<44;i++) box(c,i*137%540,(performance.now()*.17+i*173)%960,8,15,3,['#ff4875','#fff97e','#12ce9c'][i%3])
    return
  }
  for(let i=0;i<3;i++) {
    const x=110+160*i
    box(c,x-67,758,134,155,24,ink)
    box(c,x-62,763,124,142,20,g.tool===i?'#ffdc53':g.hover===i?'#fff4bb':'#ffffff')
    if(g.tool!==i) drawSprite(c,stage.icons[i],x,838,108)
    else drawSprite(c,'check',x,836,76)
    label(c,String(i+1),x-44,786,16,ink,20)
  }
  if(g.tool>=0) drawSprite(c,stage.icons[g.tool],g.x??270,g.y??662,146,true)
}

export default function ToolChallenge({is916Mode,setIs916Mode}) {
  const stage=useRef(null)
  const [mobileTab,setMobileTab]=useState(1)
  const [rotatePreview,setRotatePreview]=useState(false)
  const [useStage,setUseStage]=useState(true)
  const [size,setSize]=useState({w:0,h:0})
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{
      const {width:w,height:h}=entry.contentRect
      if(w && h) setSize({w,h})
    })
    observer.observe(stage.current)
    return ()=>observer.disconnect()
  },[])
  const rotated=is916Mode ? size.w>=size.h : rotatePreview && window.innerWidth>=768
  const pad=is916Mode?0:32
  const width=Math.max(0,Math.min((rotated?size.h:size.w)-pad,((rotated?size.w:size.h)-pad)*9/16))
  const height=width*16/9
  const canvas=useRef(null)
  const game=useRef(null)
  const audio=useRef(null)
  const [volume,setVolume]=useState(()=>Number(localStorage.getItem('makeover.volume') ?? 55))
  const [muted,setMuted]=useState(()=>localStorage.getItem('makeover.mute')==='true')
  useEffect(()=>{
    const sound=createMakeoverAudio()
    audio.current=sound
    const stop=()=>{sound.stop();if(game.current)game.current.down=false}
    window.addEventListener('blur',stop)
    document.addEventListener('visibilitychange',stop)
    return ()=>{
      window.removeEventListener('blur',stop)
      document.removeEventListener('visibilitychange',stop)
      sound.dispose()
    }
  },[])
  useEffect(()=>{
    audio.current.setVolume(muted?0:volume/100)
    localStorage.setItem('makeover.volume',String(volume))
    localStorage.setItem('makeover.mute',String(muted))
  },[muted,volume])
  const [combo,setCombo]=useState(true)
  const [step,setStep]=useState(0)
  const tools=stages[step].tools
  const [images,setImages]=useState({})
  const [defaults,setDefaults]=useState([])
  const [settings,setSettings]=useState(rumiSettings)
  const [error,setError]=useState('')
  const isRumi=!images[0]
  useEffect(()=>{
    loadSprites().catch(()=>setError('PNG load failed'))
    loadPortraits().then(setDefaults).catch(()=>setError('Rumi PNG load failed'))
  },[])
  const reset=useCallback(()=>{
    audio.current.stop()
    game.current=fresh(isRumi,combo)
    setStep(game.current.step)
  },[isRumi,combo])
  useEffect(()=>{
    reset()
    function key(e) {
      if(e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if(e.key==='Escape') setIs916Mode(false)
      if(e.code==='KeyR') reset()
      if(!game.current.pause && game.current.step!==4 && ['1','2','3'].includes(e.key)) {
        const g=game.current
        audio.current.select()
        g.tool=Number(e.key)-1
        g.hover=-1
        g.down=false
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[is916Mode,setIs916Mode,reset])
  useEffect(()=>{
    const ctx=canvas.current.getContext('2d')
    ctx.setTransform(2,0,0,2,0,0)
    const frames = isRumi ? {...defaults,...images} : images
    let frame,last
    function draw(now){
      const g=game.current
      const dt=Math.min(.05,(now-(last??now))/1000)
      if(g.pause){
        g.pause=Math.max(0,g.pause-dt)
        if(!g.pause){
          g.step++
          g.fx=[]
          g.hover=g.tool=-1
          g.x=g.y=undefined
        }
      }
      if(g.reported!==g.step){
        g.reported=g.step
        setStep(g.step)
      }
      paint(ctx,g,settings,frames,dt,useStage)
      last=now
      frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return ()=>cancelAnimationFrame(frame)
  },[settings,images,defaults,isRumi,useStage])
  function point(e) {
    const b=canvas.current.getBoundingClientRect()
    const g=game.current
    const u=(e.clientX-b.left)/b.width
    const v=(e.clientY-b.top)/b.height
    g.x=540*(rotated?1-v:u)
    g.y=960*(rotated?u:v)
    g.hover=[0,1,2].find(i=>Math.abs(g.x-110-i*160)<67 && g.y>=758 && g.y<=913)??-1
    return g
  }
  function interact(g){
    if(!g.down || g.tool<0 || g.pause || g.step===4)return
    const {step,tool,used}=g
    const count=()=>step===2?g.hairs.length:g.targets[step].length
    const before=count()
    applyTool(g,settings)
    if(before!==count() || (!used && g.used)){
      audio.current.stroke(stages[step].icons[tool],tool!==stages[step].correct)
    }
    if(g.pause || g.step===4)audio.current.success(step===3 || !g.combo)
  }
  function press(e) {
    if(!e.isPrimary || e.button!==0) return
    const g=point(e)
    if (g.step===4 || g.pause) return
    e.currentTarget.setPointerCapture(e.pointerId)
    if(g.hover>=0){
      g.tool=g.hover
      audio.current.select()
    }
    if(g.tool<0)return
    audio.current.begin(stages[g.step].icons[g.tool])
    g.down=true
    g.used=false
    interact(g)
  }
  function release(){game.current.down=false;audio.current.release()}
  function move(e){
    if(!e.isPrimary)return
    const {x,y,down}=game.current
    const g=point(e)
    if(!down)return
    const endX=g.x,endY=g.y
    const steps=Math.max(1,Math.ceil(Math.hypot(endX-x,endY-y)/18))
    for(let n=1;n<=steps && g.down;n++){
      g.x=x+(endX-x)*n/steps
      g.y=y+(endY-y)*n/steps
      interact(g)
    }
  }
  async function upload(file,i) {
    if(!file) return

    try {
      const image=new Image()
      image.src=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.onerror=reject
        reader.readAsDataURL(file)
      })
      await image.decode()
      if(i===0 && isRumi) {
        setSettings(customSettings)
        setCombo(false)
      }
      setImages(old=>({...old,[i]:image}))
      setError('')
      reset()
    } catch {setError('Không đọc được ảnh. Hãy thử PNG hoặc JPG.')}

  }
  const side = 'w-full md:w-[clamp(230px,25vw,355px)] flex-1 md:flex-none min-h-0 bg-slate-900/95 border-slate-800 flex-col overflow-y-auto p-3.5 gap-3 shrink-0 custom-scrollbar text-xs'
  const card = 'bg-slate-900/60 border border-slate-700/80 rounded-2xl p-3.5 space-y-3 shrink-0'
  const button = 'rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 cursor-pointer px-2 py-2 font-semibold text-slate-200'
  const visible = tab => mobileTab===tab ? 'flex' : 'hidden md:flex'
  return <div className="absolute inset-0 flex flex-col md:flex-row bg-slate-950 overflow-hidden">
    {!is916Mode && <nav className="flex md:hidden bg-slate-900 border-b border-slate-700 text-xs">
      {['Nhân vật','Sân khấu','Tùy chỉnh'].map((item,i)=>
        <button key={item} onClick={()=>setMobileTab(i)} className="flex-1 p-3 aria-pressed:text-sky-300 aria-pressed:bg-slate-800" aria-pressed={mobileTab===i}>{item}</button>)}
    </nav>}
    {!is916Mode && <aside className={side+' border-r '+visible(0)}>
      <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
        <Scissors size={32} className="bg-sky-500 p-2 rounded-xl shrink-0"/>
        <div className="flex-1"><h2 className="font-bold text-sm">Chọn sai dụng cụ</h2><p className="text-slate-400">Combo làm đẹp · 9:16</p></div>
        <button className={button} onClick={()=>{setCombo(true);setImages({});setSettings(rumiSettings);setError('');reset()}}>Về Rumi</button>
      </div>
      <div className="grid grid-cols-2 gap-1 bg-slate-800 p-1 rounded-xl">
        {['Combo Rumi','Chỉ cạo râu'].map((title,i)=><button className="cursor-pointer rounded-lg py-2 aria-pressed:bg-sky-600 font-bold" key={title} aria-pressed={combo===(i===0)} onClick={()=>{
          if(i===0 && !isRumi){setImages({});setSettings(rumiSettings)}
          setCombo(i===0)
        }}>{title}</button>)}
      </div>
      <section className={card}>
        <h3 className="flex items-center gap-2 font-bold uppercase tracking-wider"><Images size={16} className="text-sky-400"/>1. Ảnh nhân vật</h3>
        <div className="grid grid-cols-2 gap-2">{moods.map((name,i)=>{
          const img=images[i] || (isRumi && defaults[i])
          return <label key={name} className="cursor-pointer rounded-xl overflow-hidden border border-slate-700 hover:border-sky-400 focus-within:border-sky-400 bg-slate-800 text-center">
            <div className="grid place-items-center bg-slate-950/60 h-24 xl:h-32">
              {img ? <img alt="" className="w-full h-24 xl:h-32 object-contain" src={img.src}/> : <Upload size={20}/>}
            </div>
            <span className="flex items-center justify-center gap-1 py-2 text-[11px]"><Upload size={12}/>{name}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e=>{upload(e.target.files[0],i);e.target.value=''}}/>
          </label>
        })}</div>
        <p className="text-slate-400 leading-relaxed">Combo dùng ảnh toàn thân Rumi. Thay ảnh bình thường sẽ chuyển sang chế độ chỉ cạo râu. Ảnh tải lên chỉ giữ trong phiên này.</p>
        {error && <p className="text-rose-300" role="alert">{error}</p>}
      </section>
      <button className={button+' hidden md:flex items-center justify-center gap-2'} onClick={()=>setRotatePreview(v=>!v)}>
        <RotateCcw size={14}/>Xem trước · {rotatePreview?'Ngang (−90°)':'Đứng (0°)'}
      </button>
    </aside>}
    <div ref={stage} className={is916Mode?'fixed inset-0 z-50 flex items-center justify-center bg-black':'flex-1 min-w-0 min-h-0 items-center justify-center '+visible(1)}>
      <div onDoubleClick={is916Mode?()=>setIs916Mode(false):undefined}
        className={'relative flex items-center justify-center overflow-hidden touch-none shrink-0 '+(is916Mode?'w-full h-full':'rounded-2xl ring-1 ring-slate-700 shadow-2xl')}
        style={is916Mode?{}:{width:rotated?height:width,height:rotated?width:height}}>
        <StageBackgroundOverlay/>
        <canvas ref={canvas} width={1080} height={1920} aria-label={stages[step].name}
          className="relative z-10 shrink-0 touch-none select-none cursor-crosshair"
          style={{width,height,transform:rotated?'rotate(-90deg)':'none'}}
          onPointerDown={press} onPointerMove={move}
          onPointerLeave={()=>{game.current.hover=-1}} onLostPointerCapture={release} onPointerUp={release} onPointerCancel={release}
          onContextMenu={e=>{e.preventDefault();game.current.tool=-1;release()}}/>
      </div>
    </div>
    {!is916Mode && <aside className={side+' border-l '+visible(2)}>
      {combo && <section className={card}>
        <h3 className="font-bold uppercase tracking-wider">Combo làm đẹp</h3>
        {stages.slice(0,4).map((item,i)=><div key={item.name} className={'rounded-lg px-3 py-2 '+(i===step?'bg-sky-500/20 text-sky-200':i<step?'text-teal-300':'text-slate-400')}>
          {i<step?'✓':i+1}　{item.name}
        </div>)}
      </section>}
      {(!combo || step===2) && <section className={card}>
        <h3 className="flex gap-2 items-center font-bold uppercase tracking-wider"><Sliders size={16} className="text-amber-400"/>2. Tùy chỉnh râu</h3>
        <label className="block">Vị trí theo chiều dọc <span className="float-right text-sky-300">{settings.top}</span>
          <input type="range" className="block mt-2 w-full accent-sky-400" min="200" max="590" value={settings.top} onChange={e=>setSettings({...settings,top:+e.target.value})}/></label>
        <label className="block">Kích thước <span className="float-right text-sky-300">{Math.round(settings.scale*100)}%</span>
          <input type="range" className="block mt-2 w-full accent-sky-400" min=".35" max="1.25" step=".01" value={settings.scale} onChange={e=>setSettings({...settings,scale:+e.target.value})}/></label>
        <button className={button+' w-full'} onClick={()=>setSettings(isRumi?rumiSettings:customSettings)}>Đặt lại vị trí và kích thước</button>
      </section>}
      <section className={card}>
        <h3 className="flex gap-2 font-bold uppercase tracking-wider"><Scissors size={16} className="text-teal-400"/>{stages[step].name}</h3>
        <div className="grid gap-2">{tools.map((tool,i)=><button key={tool} onClick={()=>{audio.current.select();game.current.tool=i;game.current.hover=-1;setMobileTab(1)}} className={button+' flex gap-3 items-center'}><kbd className="bg-slate-950 rounded px-2 py-1 text-sky-300">{i+1}</kbd><img alt="" src={spriteUrls[stages[step].icons[i]]} className={'size-8 object-contain '+(stages[step].icons[i]==='brush'?'rotate-180':'')}/>{tool}</button>)}</div>
        <p className="text-slate-400 leading-relaxed">{step===4?'Đã hoàn thành! Nhấn R để chơi lại.':'Kéo dụng cụ qua từng vùng cần xử lý. Bấm chuột phải để trả dụng cụ.'}</p>
        <button className={button+' w-full'} onClick={reset}>Chơi lại (R)</button>
      </section>
      <section className={card}>
        <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={!muted} onChange={e=>setMuted(!e.target.checked)}/>Hiệu ứng âm thanh</label>
        <label className="block">Âm lượng <span className="float-right text-sky-300">{volume}%</span>
          <input type="range" className="block mt-2 w-full accent-sky-400" min="0" max="100" value={volume} disabled={muted} onChange={e=>setVolume(+e.target.value)}/>
        </label>
        <button className={button+' w-full'} disabled={muted || !volume} onClick={()=>{audio.current.unlock();audio.current.success(false)}}>Nghe thử</button>
      </section>
      <label className="flex items-center gap-2"><input type="checkbox" checked={useStage} onChange={e=>setUseStage(e.target.checked)}/>Dùng nền sân khấu</label>
      <p className="text-slate-400 leading-relaxed">Khi khởi chạy, khung tự xoay ngang trên PC. Nhấn Esc hoặc nhấp đúp để thoát.</p>
    </aside>}
  </div>
}
