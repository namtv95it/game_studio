import {drawGrip,point} from './skeletonPlay'
import {surface} from './skeletonArt'
import correctSoundUrl from '../assets/sound/pivot-correct.mp3'
import incorrectSoundUrl from '../assets/sound/pivot-incorrect.mp3'

const audioCache={}
let audioCtx=null
const decodedBuffers={}

function getAudioCtx() {
  if(!audioCtx && typeof window!=='undefined') {
    const Ctx=window.AudioContext||window.webkitAudioContext
    if(Ctx) audioCtx=new Ctx()
  }
  return audioCtx
}

async function loadDecodedBuffer(url) {
  if(decodedBuffers[url]) return decodedBuffers[url]
  const ctx=getAudioCtx()
  if(!ctx) return null
  const promise=(async()=>{
    const res=await fetch(url)
    const ab=await res.arrayBuffer()
    const buf=await ctx.decodeAudioData(ab)
    // Trim leading silence so the sound hits with zero delay
    const ch=buf.getChannelData(0)
    let firstIdx=0
    for(let i=0;i<ch.length;i++) {
      if(Math.abs(ch[i])>0.015){firstIdx=Math.max(0,i-Math.floor(buf.sampleRate*0.008));break}
    }
    return {buf,offset:firstIdx/buf.sampleRate}
  })().catch(()=>{delete decodedBuffers[url];return null})
  decodedBuffers[url]=promise
  return promise
}

// Preload & decode on module load
if(typeof window!=='undefined') {
  loadDecodedBuffer(correctSoundUrl)
  loadDecodedBuffer(incorrectSoundUrl)
}

const activeSources=new Set()
function playPivotSound(ok) {
  const url=ok?correctSoundUrl:incorrectSoundUrl
  const ctx=getAudioCtx()
  if(ctx) {
    if(ctx.state==='suspended') ctx.resume().catch(()=>{})
    const entry=decodedBuffers[url]
    if(entry && typeof entry.then==='function') {
      entry.then(decoded=>{
        if(!decoded) return
        const src=ctx.createBufferSource()
        const gain=ctx.createGain()
        gain.gain.value=0.85
        src.buffer=decoded.buf
        src.connect(gain).connect(ctx.destination)
        src.onended=()=>activeSources.delete(src)
        activeSources.add(src)
        src.start(0,decoded.offset)
      })
      return
    }
  }
  try {
    if(!audioCache[url]) audioCache[url]=new Audio(url)
    const a=audioCache[url]
    a.pause()
    a.currentTime=0
    a.volume=0.85
    a.play().catch(()=>{})
  } catch {}
}
function stopPivotSounds() {
  activeSources.forEach(src=>{try{src.stop()}catch{}})
  activeSources.clear()
  Object.values(audioCache).forEach(a=>{try{a.pause();a.currentTime=0}catch{}})
}

const rad=a=>a*Math.PI/180
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const smooth=t=>t*t*(3-2*t)
export const slots=['left','middle','right']
export const initial={
  base:{x:540,y:1550,w:1000,angle:0}, body:{x:540,y:1142,w:520,angle:0},
  pin:{x:540,y:1360}, grip:{x:687,y:1222},
  left:{x:215,y:932,w:218,text:'F',angle:-17,bodyAngle:-51},
  middle:{x:540,y:720,w:218,text:'B',angle:7,bodyAngle:0},
  right:{x:865,y:932,w:218,text:'A',angle:17,bodyAngle:51},
  correct:0, auto:true, autoOrderMode:'wrong-first', customOrder:[2,1,0], loop:false, speed:70, swing:51, hand:'real',
  handSize:68,tilt:25, tipX:0, tipY:50, startAngle:0, marker:true, markerOpacity:100, cards:true, linkCardSize:false, showPin:true, desk:false, sound:true, lockBodyPos:false
}
const targetBodyAngle=(s,i)=>s[slots[i]]?.bodyAngle??(i-1)*s.swing

function card(c,p,img) {
  c.save()
  c.translate(p.x,p.y)
  c.rotate(rad(p.angle))
  c.shadowColor='#281f2940'
  c.shadowBlur=10
  c.shadowOffsetX=6
  c.shadowOffsetY=8
  const w=p.w
  if(img) {
    const k=w/Math.max(img.width,img.height)
    c.drawImage(img,-img.width*k/2,-img.height*k/2,img.width*k,img.height*k)
  } else {
    c.scale(w/220,w/220)
    c.fillStyle='#fffdf4'
    c.strokeStyle='#43313a'
    c.lineWidth=4
    c.beginPath()
    c.roundRect(-94,-108,188,216,6)
    c.fill()
    c.shadowColor='transparent'
    c.stroke()
    c.strokeStyle=c.fillStyle='#cc2340'
    c.lineWidth=7
    c.beginPath()
    c.arc(0,-4,72,0,Math.PI*2)
    c.stroke()
    c.font='bold 108px Arial'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillText(p.text,0,1,118)
    c.fillRect(-60,81,120,6)
  }
  c.restore()
}

function paper(c,p,img) {
  if(!img) return
  const h=p.w*img.height/img.width
  c.save()
  c.shadowColor='#291a2659'
  c.shadowBlur=14
  c.shadowOffsetX=11
  c.shadowOffsetY=10
  if(p.angle) {
    c.translate(p.x,p.y)
    c.rotate(rad(p.angle))
    c.translate(-p.x,-p.y)
  }
  c.drawImage(img,p.x-p.w/2,p.y-h/2,p.w,h)
  c.restore()
}

export function markPos(p) {
  return {
    x: p.markX ?? clamp(p.x, 90, 990),
    y: p.markY ?? clamp(p.y - p.w * .58 - 100, 90, 1830)
  }
}

function mark(c,p,ok,opacity=100) {
  c.save()
  c.globalAlpha=Math.max(0,Math.min(100,opacity))/100
  const pos=markPos(p)
  c.translate(pos.x,pos.y)
  if(p.markAngle) c.rotate(rad(p.markAngle))
  const sc=(p.markScale??100)/100
  if(sc!==1) c.scale(sc,sc)
  const path=new Path2D(ok?'M-62 0 L-16 48 L67 -53':'M-55 -55 L55 55 M55 -55 L-55 55')
  c.lineJoin=c.lineCap='round'
  c.strokeStyle='white'
  c.lineWidth=44
  c.stroke(path)
  c.lineWidth=30
  c.strokeStyle=ok?'#08b85e':'#eb141f'
  c.stroke(path)
  c.restore()
}

export function mountPivot(canvas,s,images,live,exit,rotated=live,previewAngle=0,waitForSpace=false) {
  const c=canvas.getContext('2d')
  const still=surface(1080,1920)
  const bg=still.getContext('2d')
  if(s.desk && images.desk) {
    const img=images.desk,k=Math.max(1080/img.width,1920/img.height)
    bg.drawImage(img,(1080-img.width*k)/2,(1920-img.height*k)/2,img.width*k,img.height*k)
  }
  paper(bg,s.base,images.base)
  const {x,y}=s.pin
  const dx=s.grip.x-x,dy=s.grip.y-y
  const initialAngle=s.startAngle??0
  let angle=live?initialAngle:previewAngle,answer=-1,reach=0
  function draw(){
    c.clearRect(0,0,1080,1920)
    c.drawImage(still,0,0)
    const a=rad(angle)
    c.save()
    c.translate(x,y)
    c.rotate(a)
    c.translate(-x,-y)
    paper(c,s.body,images.body)
    c.restore()
    if(s.showPin) {
      const shine=c.createRadialGradient(x-9,y-11,1,x,y,29)
      shine.addColorStop(0,'#ecffff')
      shine.addColorStop(.38,'#18c6bd')
      shine.addColorStop(1,'#004849')
      c.fillStyle=shine
      c.beginPath()
      c.arc(x,y,26,0,Math.PI*2)
      c.fill()
    }
    if(s.cards) for(const key of slots) card(c,s[key],images[key])
    if(s.hand!=='off' && reach<1) {
      const gx=x+dx*Math.cos(a)-dy*Math.sin(a)
      const gy=y+dx*Math.sin(a)+dy*Math.cos(a)
      drawGrip(c,{x:gx+(1170-gx)*reach,y:gy+50*reach,wrist:angle*.12},s,s.hand==='custom'?images.custom:null,reach<0.15)
    }
    if(answer>=0 && s.marker) mark(c,s[slots[answer]],answer===s.correct,s.markerOpacity??100)
    else if(!live && s.marker) slots.forEach((key,i)=>mark(c,s[key],i===s.correct,s.markerOpacity??100))
  }
  if(!live) {draw();return}
  const abort=new AbortController()
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:abort.signal})
  let frame,paused=false,drag=null,started=!waitForSpace
  const buildAutoOrder=()=>{
    const mode=s.autoOrderMode||'wrong-first'
    if(mode==='direct') return [s.correct,...[2,1,0].filter(i=>i!==s.correct)]
    if(mode==='random') {
      const arr=[0,1,2]
      for(let i=arr.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1))
        ;[arr[i],arr[j]]=[arr[j],arr[i]]
      }
      return arr
    }
    if(mode==='custom') {
      const seq=(s.customOrder||[2,1,0]).filter(v=>v>=0&&v<=2)
      const rest=[2,1,0].filter(i=>!seq.includes(i))
      return [...seq,...rest]
    }
    return [2,1,0].filter(i=>i!==s.correct).concat(s.correct)
  }
  let order=buildAutoOrder()
  function tween(ms,update,done) {
    cancelAnimationFrame(frame)
    let elapsed=0,last=performance.now()
    function tick(now) {
      if(!paused) elapsed+=Math.max(0,now-last)*s.speed/100
      last=now
      const t=Math.min(1,elapsed/ms)
      if(!paused) {update(smooth(t));draw()}
      if(t<1) frame=requestAnimationFrame(tick)
      else done?.()
    }
    frame=requestAnimationFrame(tick)
  }
  function choose(i,step=-1) {
    answer=-1
    const start=angle, end=targetBodyAngle(s,i), back=reach
    const move=()=>tween(step===0?1950:1150,t=>{
      angle=start+(end-start)*t+Math.sin(Math.PI*t)*(
        step===0?-s.swing*.84*Math.sin(2*Math.PI*t):5*Math.sin(3*Math.PI*t))
    },()=>{
      tween(320,t=>{reach=t},()=>{
        answer=i
        draw()
        if(s.sound) playPivotSound(i===s.correct)
        const showMs=650
        if(step<0) {
          tween(showMs,()=>{},()=>{answer=-1;draw()})
          return
        }
        tween(showMs,()=>{},()=>{
          answer=-1
          draw()
          tween(i===s.correct?700:350,()=>{},()=>{
            if(step<order.length-1) choose(order[step+1],step+1)
            else if(s.loop) {
              tween(740,t=>{angle=end+(initialAngle-end)*t;reach=1-t},restart)
            }
          })
        })
      })
    })
    if(back) tween(300,t=>{reach=back*(1-t)},move)
    else move()
  }
  function restart(immediate=true) {
    cancelAnimationFrame(frame)
    stopPivotSounds()
    order=buildAutoOrder()
    paused=false
    drag=null
    angle=initialAngle
    reach=0
    answer=-1
    draw()
    if(s.auto && order.length && immediate) {
      started=true
      choose(order[0],0)
    } else {
      started=false
    }
  }
  function pointerAngle(e) {
    const p=point(canvas,e,rotated)
    return Math.atan2(p.x-x,y-p.y)*180/Math.PI
  }
  if(!s.auto) {
    const slotAngles=slots.map((_,i)=>targetBodyAngle(s,i))
    const minAngle=Math.min(...slotAngles,-s.swing)
    const maxAngle=Math.max(...slotAngles,s.swing)
    listen(canvas,'pointerdown',e=>{
      if(e.button!==0 || drag) return
      cancelAnimationFrame(frame)
      canvas.setPointerCapture(e.pointerId)
      drag={id:e.pointerId,from:pointerAngle(e),angle}
      answer=-1
      reach=0
      draw()
    })
    listen(canvas,'pointermove',e=>{
      if(e.pointerId!==drag?.id) return
      const delta=(pointerAngle(e)-drag.from+540)%360-180
      angle=clamp(drag.angle+delta,minAngle,maxAngle)
      draw()
    })
    listen(canvas,'pointerup',e=>{
      if(e.pointerId!==drag?.id) return
      drag=null
      let best=0,bestDist=Infinity
      slotAngles.forEach((a,i)=>{const d=Math.abs(a-angle);if(d<bestDist){bestDist=d;best=i}})
      choose(best)
    })
    listen(canvas,'pointercancel',()=>{drag=null})
  }
  listen(window,'keydown',e=>{
    if(e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)) return
    const key=e.key.toLowerCase()
    if(key==='escape') exit()
    if(key==='r') restart(true)
    if(key===' ' && s.auto) {
      e.preventDefault()
      if(!started) {
        started=true
        paused=false
        if(order.length) choose(order[0],0)
      } else {
        paused=!paused
      }
    }
    if(!s.auto && /^[123]$/.test(key)) {drag=null;choose(Number(key)-1)}
  })
  restart(!waitForSpace)
  return ()=>{abort.abort();cancelAnimationFrame(frame);stopPivotSounds()}
}
