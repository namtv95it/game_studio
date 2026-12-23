import handUrl from '../assets/hand/hand-tweezers.png'
import cartoonUrl from '../assets/hand/tweezers-2d.png'
import finger2dUrl from '../assets/hand/finger-2d.webp'

const cartoon = new Image()
cartoon.src = cartoonUrl
const finger2d = new Image()
finger2d.src = finger2dUrl
const hand = new Image()
hand.src = handUrl
const radians = degrees => degrees*Math.PI/180

export function point(canvas,event,rotated) {
  const r=canvas.getBoundingClientRect()
  const u=(event.clientX-r.left)/r.width
  const v=(event.clientY-r.top)/r.height
  return {x:1080*(rotated?1-v:u), y:1920*(rotated?u:v)}
}

export function layout(image,settings) {
  const scale=Math.min(1010/image.width,1560/image.height)*settings.size/100
  return {x:540-image.width*scale/2+settings.x,y:960-image.height*scale/2+settings.y,scale}
}

export function background(ctx,bones,settings) {
  ctx.clearRect(0,0,1080,1920)
  ctx.save()
  if(settings.paper) {
    ctx.shadowColor='#172a4140'
    ctx.shadowBlur=30
    ctx.shadowOffsetY=12
    ctx.fillStyle='#fffefa'
    ctx.fillRect(0,170,1080,1580)
    ctx.shadowColor='transparent'
  }
  if(settings.enableBluePanel && settings.bluePanel) {
    const bp=settings.bluePanel
    const bw=(bp.width??410)*2, bh=(bp.height??575)*2
    const bx=540-bw/2+(bp.x??0)*2, by=960-bh/2+(bp.y??120)*2
    const rad=Math.min(bw/2,bh/2,(bp.borderRadius??0)*2)
    ctx.save()
    if(bp.shadow){ctx.shadowColor='rgba(0,0,0,0.45)';ctx.shadowBlur=34;ctx.shadowOffsetY=14}
    ctx.beginPath()
    if(rad>0 && ctx.roundRect) ctx.roundRect(bx,by,bw,bh,rad); else ctx.rect(bx,by,bw,bh)
    if(settings.bluePanelImg) {
      ctx.save()
      ctx.clip()
      ctx.shadowColor='transparent'
      ctx.globalAlpha=Math.max(0,Math.min(100,settings.bluePanelOpacity??100))/100
      const iw=settings.bluePanelImg.width||settings.bluePanelImg.naturalWidth||bw
      const ih=settings.bluePanelImg.height||settings.bluePanelImg.naturalHeight||bh
      const k=Math.max(bw/iw,bh/ih)
      ctx.drawImage(settings.bluePanelImg,bx+(bw-iw*k)/2,by+(bh-ih*k)/2,iw*k,ih*k)
      ctx.restore()
    } else {
      ctx.fillStyle=bp.color||'#0585ce'
      ctx.fill()
    }
    const borderW=(bp.borderWidth??0)*2
    if(borderW>0){
      ctx.shadowColor='transparent'
      ctx.lineWidth=borderW
      ctx.strokeStyle=bp.borderColor||'#ffffff'
      if(bp.borderStyle==='dashed') ctx.setLineDash([borderW*2.5,borderW*1.5])
      else if(bp.borderStyle==='dotted') ctx.setLineDash([borderW,borderW*1.2])
      else ctx.setLineDash([])
      ctx.stroke()
    }
    ctx.restore()
  }
  const {x,y,scale}=layout(bones,settings.frame)
  ctx.globalAlpha=settings.opacity/100
  ctx.drawImage(bones,x,y,bones.width*scale,bones.height*scale)
  ctx.restore()
}

export function drawGrip(ctx,p,settings,custom,closed=false) {
  ctx.save()
  ctx.translate(p.x,p.y)
  ctx.rotate(radians(settings.tilt+(p.wrist??0)))
  ctx.scale(settings.handSize/100,settings.handSize/100)
  if(custom) {
    const w=680,h=w*custom.height/custom.width
    ctx.drawImage(custom,-w*settings.tipX/100,-h*settings.tipY/100,w,h)
  } else if(settings.hand==='cartoon' && cartoon.naturalWidth) {
    // Align the midpoint of the open jaws and the closed tip at the grip.
    const row=closed?627:0, tipY=closed?348:408
    ctx.drawImage(cartoon,0,row,1254,627,-46,-tipY,1254,627)
    // Continue the forearm beyond the frame even when reaching to the left.
    ctx.drawImage(cartoon,1250,row,4,627,1208,-tipY,3000,627)
  } else if(settings.hand==='finger' && finger2d.naturalWidth) {
    // Align the fingertip (row 0 = open/hover, row 1 = pressing) at the grip point.
    const row=closed?512:0, tipX=closed?162:144, tipY=closed?339:299, scale=0.85
    ctx.drawImage(finger2d,0,row,1024,512,-tipX*scale,-tipY*scale,1024*scale,512*scale)
    ctx.drawImage(finger2d,1020,row,4,512,(1024-tipX)*scale-2,-tipY*scale,3000,512*scale)
  } else if(settings.hand==='real' && hand.naturalWidth) {
    const w=1050,h=w*hand.naturalHeight/hand.naturalWidth
    ctx.drawImage(hand,-w*0.0255,-h*0.97,w,h)
  } else {
    const metal=ctx.createLinearGradient(0,-14,0,18)
    ;['#435469','#fafafa','#a9bac6','#536375'].forEach((c,i)=>metal.addColorStop(i/3,c))
    ctx.fillStyle=metal
    ctx.strokeStyle='#435469'
    ctx.lineWidth=2
    const tool=new Path2D('M0 -3 L120 -16 L338 -19 Q360 0 338 19 L120 16 L0 3 L0 1 L130 5 L191 0 L130 -5 L0 -1Z')
    ctx.fill(tool)
    ctx.stroke(tool)
  }
  ctx.restore()
}

export const defaultTray = { show:true, y:168, size:256, gap:44 }

export function getTraySlots(parts, settings, placed = []) {
  if (settings.tray?.show === false) return []
  const {y:cy,size,gap} = {...defaultTray,...settings.tray}
  const remaining = parts.map((_, j) => j).filter(j => !placed.some(p => p.i === j && p.locked)).slice(0, 3)
  const count = remaining.length
  const step = size + gap
  return remaining.map((pieceIndex, idx) => ({
    pieceIndex,
    cx: 540 + (idx - (count - 1) / 2) * step,
    cy,
    w: size,
    h: size
  }))
}

function trayGeometry(slot,part) {
  const {image,grip}=part
  const scale=Math.min(slot.w/image.width,slot.h/image.height)
  const left=slot.cx-image.width*scale/2, top=slot.cy-image.height*scale/2
  return {left,top,scale,x:left+grip.x*scale,y:top+grip.y*scale}
}

export function drawTopTray(ctx, parts, settings, placed = [], held = null) {
  for (const slot of getTraySlots(parts, settings, placed)) {
    if (held?.i === slot.pieceIndex || placed.some(p => p.i === slot.pieceIndex)) continue
    const part=parts[slot.pieceIndex]
    const {left,top,scale}=trayGeometry(slot,part)
    ctx.drawImage(part.image,left,top,part.image.width*scale,part.image.height*scale)
  }
}

export function play(canvas,art,bones,parts,settings,custom,exit) {
  const ctx=canvas.getContext('2d')
  const {x,y,scale}=layout(art,settings.art)
  const targets=parts.map(p=>({x:x+(p.x+p.grip.x)*scale,y:y+(p.y+p.grip.y)*scale}))
  const allDone=()=>placed.length===parts.length && placed.every(p=>p.locked)
  let placed=[], held=null, history=[], visible=settings.hand!=='off'
  let cursor={x:540,y:960}, down=null, freeHand=null, reveal=1
  let motion=0, paused=false, resume, offset=null
  function stopMotion() {
    cancelAnimationFrame(motion)
    resume=null
  }
  function tween(ms,update,done) {
    stopMotion()
    let elapsed=0, last=performance.now()
    function tick(now) {
      if(paused) {
        resume=()=>{last=performance.now(); motion=requestAnimationFrame(tick)}
        return
      }
      elapsed+=Math.max(0,now-last)
      last=now
      const t=Math.min(1,elapsed/Math.max(1,ms))
      update(t*t*(3-2*t))
      if(t<1) motion=requestAnimationFrame(tick)
      else done?.()
    }
    motion=requestAnimationFrame(tick)
  }
  function glide(to,ms,done) {
    const start={...held}
    tween(ms,t=>{
      const target=to()
      held.x=start.x+(target.x-start.x)*t
      held.y=start.y+(target.y-start.y)*t-65*Math.sin(Math.PI*t)
      held.angle=start.angle+((target.angle??start.angle)-start.angle)*t
      render()
    },done)
  }
  function perform() {
    const i=placed.length
    if(i>=parts.length) return
    const target=targets[i]
    const duration=settings.seconds*1000
    const mistakes=Math.min(parts.length,settings.mistakes)
    const wrong=Math.floor((i+1)*mistakes/parts.length)>Math.floor(i*mistakes/parts.length)
    const part=parts[i]
    const side=target.x<540 ? 1 : -1
    const reach=Math.hypot(part.image.width,part.image.height)*scale
    const slot=getTraySlots(parts,settings,placed)[0]
    const startX=1120+reach
    function carry() {
      freeHand=null
      if(!wrong) return align(duration*.86)
      const other=targets[i%2===1?i-1:i+1] || {x:target.x+side*180,y:target.y}
      approach({x:other.x,y:other.y-12,angle:side*6},duration*.48,false)
    }
    if(slot) {
      const from=trayGeometry(slot,part)
      tween(330,t=>{
        freeHand={x:1160+(from.x-1160)*t,y:from.y+95*(1-t),wrist:6*(1-t)}
        render()
      },()=>{
        pick(i,{x:from.x,y:from.y,angle:0,zoom:from.scale,lift:0})
        tween(180,t=>{
          held.zoom=from.scale+(scale-from.scale)*t
          held.lift=t
          held.y=from.y+Math.max(60,part.grip.y*scale-from.y+35)*t
          held.angle=settings.angle*t
          render()
        },carry)
      })
    } else {
      pick(i,{x:startX,y:Math.max(320,target.y-220),lift:1})
      carry()
    }
    function approach(end,ms,land) {
      const start={...held}
      tween(ms,t=>{
        const arc=Math.sin(Math.PI*t)
        held.wrist=side*5*arc
        held.x=start.x+(end.x-start.x)*t+side*12*Math.sin(2*Math.PI*t)*arc
        held.y=start.y+(end.y-start.y)*t-42*arc
        held.angle=start.angle+(end.angle-start.angle)*t+side*4*arc
        held.lift=land ? start.lift*(1-t) : 1
        render()
      },land ? releasePaper : finishTrial)
    }
    function releasePaper() {
      drop(true)
      tween(370,t=>{
        freeHand={x:target.x+(1200-target.x)*t*t,y:target.y-95*t,wrist:-7*t}
        render()
      },()=>{
        freeHand=null
        if(!allDone() || !settings.loop) return perform()
        tween(1100,()=>{},()=>tween(380,t=>{
          reveal=1-t
          render()
        },restart))
      })
    }
    function finishTrial() {
      const {x,angle}=held
      tween(settings.pause,t=>{
        const shake=Math.sin(4*Math.PI*t)*Math.sin(Math.PI*t)
        held.x=x+14*shake
        held.angle=angle+4*shake
        held.wrist=3*shake
        render()
      },()=>align(duration*.38))
    }
    function align(ms) {
      const near={x:target.x+side*16,y:target.y-22,angle:side*2}
      const start={...held}
      tween(ms,t=>{
        const arc=Math.sin(Math.PI*t)
        held.x=start.x+(near.x-start.x)*t
        held.y=start.y+(near.y-start.y)*t-35*arc
        held.angle=start.angle+(near.angle-start.angle)*t+side*5*arc
        held.wrist=side*(5+i%3)*arc
        held.lift=1-.55*t
        render()
      },()=>approach({...target,angle:0},duration*.14,true))
    }
  }
  let audio
  function paperSound(pickup) {
    if(!settings.paperSound || !window.AudioContext) return
    audio ??= new AudioContext()
    const duration=pickup ? .095 : .145
    const buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*duration),audio.sampleRate)
    const samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++) {
      const t=i/samples.length
      const rustle=(Math.random()*2-1)*(.5+.5*Math.cos(17*t))
      samples[i]=rustle*Math.min(1,t*60)*Math.exp(-4*t)
    }
    const noise=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain()
    noise.buffer=buffer
    filter.type='bandpass'
    filter.frequency.value=pickup?3900:1500
    gain.gain.value=.38
    noise.connect(filter).connect(gain).connect(audio.destination)
    noise.start()
  }
  function click(win) {
    if(!settings.sound || !window.AudioContext) return
    audio ??= new AudioContext()
    const tone=audio.createOscillator(), gain=audio.createGain()
    tone.frequency.value=win?880:480
    gain.gain.value=.09
    gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.14)
    tone.connect(gain).connect(audio.destination)
    tone.start()
    tone.stop(audio.currentTime+.15)
  }
  const canPickNext=()=>!placed.some(p=>!p.locked)
  const hitTraySlot=p=>getTraySlots(parts,settings,placed).find(slot=>Math.abs(p.x-slot.cx)<=slot.w/2 && Math.abs(p.y-slot.cy)<=slot.h/2)

  function render() {
    background(ctx,bones,{...settings,opacity:allDone()?(1-reveal)*settings.opacity:settings.opacity})
    if(!allDone()) drawTopTray(ctx,parts,settings,placed,held)
    if(allDone()) {
      ctx.save()
      ctx.globalAlpha=reveal
      ctx.drawImage(art,x,y,art.width*scale,art.height*scale)
      ctx.restore()
    }
    else for(const item of held?[...placed,held]:placed) {
      const part=parts[item.i]
      ctx.save()
      ctx.translate(item.x,item.y)
      ctx.rotate(radians(item.angle))
      const lift=item.lift??0
      if(lift>0) {
        ctx.shadowColor='rgba(26,18,10,0.31)'
        ctx.shadowBlur=5+20*lift
        ctx.shadowOffsetX=6*lift
        ctx.shadowOffsetY=16*lift
      }
      const zoom=(item.zoom??scale)*(1+.065*lift)
      ctx.scale(zoom,zoom)
      ctx.drawImage(part.image,-part.grip.x,-part.grip.y)
      ctx.restore()
    }
    if(!visible) return
    const grip=held || (settings.auto?freeHand:cursor)
    if(grip) drawGrip(ctx,grip,settings,custom,!!held)
  }
  function pick(i,at) {
    if(i<0 || i>=parts.length || held) return
    const old=placed.find(p=>p.i===i)
    if(old?.sealed) return
    if(!old && !canPickNext()) return
    history.push(placed)
    offset=null
    placed=old?placed.filter(p=>p.i!==i):placed.map(p=>({...p,sealed:true}))
    held={i,angle:old?.angle??settings.angle,...(old||at||cursor),locked:false,sealed:false}
    if(!settings.auto) held.lift=1
    paperSound(true)
    render()
  }
  function next() {
    if(held || !canPickNext()) return
    const i=parts.findIndex((_,j)=>!placed.some(p=>p.i===j))
    pick(i,settings.edge?{x:1650,y:cursor.y}:cursor)
    if(held && settings.edge) glide(()=>cursor,350)
  }
  function drop(force=false,loose=false) {
    if(!held) return
    stopMotion()
    const target=targets[held.i]
    const distance=Math.hypot(held.x-target.x,held.y-target.y)
    const locked=force || (!loose && settings.snap>0 && distance<=settings.snap && Math.abs(held.angle)<=settings.tolerance)
    const item=locked?{i:held.i,...target,angle:0,locked,sealed:false}:{...held,sealed:false}
    placed=[...placed,{...item,lift:0}]
    if(settings.auto) freeHand=item
    held=null
    paperSound(false)
    render()
    if(locked) click(allDone())
  }
  function hit(p) {
    return placed.findLast(item=>{
      if(item.sealed) return false
      const part=parts[item.i], a=radians(-item.angle)
      const dx=(p.x-item.x)/scale,dy=(p.y-item.y)/scale
      const u=Math.floor(part.grip.x+dx*Math.cos(a)-dy*Math.sin(a))
      const v=Math.floor(part.grip.y+dx*Math.sin(a)+dy*Math.cos(a))
      return u>=0 && v>=0 && u<part.image.width && v<part.image.height &&
        part.image.getContext('2d').getImageData(u,v,1,1).data[3]>10
    })
  }
  function move(e) {
    cursor=point(canvas,e,true)
    if(held) {
      stopMotion()
      held.x=cursor.x+(offset?.dx||0)
      held.y=cursor.y+(offset?.dy||0)
    }
    render()
  }
  function press(e) {
    if(e.button!==0 && e.button!==2) return
    move(e)
    if(held) return drop(false,e.button===2)
    if(e.button===2) return
    const found=hit(cursor)
    if(found) {
      pick(found.i)
    } else {
      const slot=hitTraySlot(cursor)
      if(slot && canPickNext()) pick(slot.pieceIndex,cursor)
    }
    if(held) {
      canvas.setPointerCapture(e.pointerId)
      offset={dx:held.x-cursor.x,dy:held.y-cursor.y}
      down={...cursor}
    }
  }
  function release(e) {
    if(!down) return
    move(e)
    if(Math.hypot(cursor.x-down.x,cursor.y-down.y)>6) drop()
    down=null
  }
  function rotate(delta) {
    if(!held) return
    stopMotion()
    held.angle=((held.angle+delta+540)%360)-180
    render()
  }
  function restart() {
    stopMotion()
    paused=false
    placed=[]
    history=[]
    held=down=freeHand=null
    reveal=1
    if(settings.auto) tween(600,()=>{},perform)
    render()
  }
  function key(e) {
    if(e.ctrlKey||e.metaKey||e.altKey) return
    const k=e.key.toLowerCase()
    if(k===' ') e.preventDefault()
    if(e.repeat && !['q','e'].includes(k)) return
    if(k==='escape') return exit()
    if(settings.auto && k===' ') {
      paused=!paused
      if(!paused) resume?.()
      return
    }
    if(settings.auto && k!=='r' && k!=='h') return
    if(k===' ') next()
    if(/^[1-9]$/.test(k)) pick(Number(k)-1)
    if(k==='enter') drop(true)
    if(k==='q'||k==='e') rotate(k==='q'?-5:5)
    if(k==='0' && held) {stopMotion();held.angle=0}
    if(k==='h') visible=!visible
    if(k==='z' && history.length) {
      stopMotion()
      placed=history.pop()
      held=down=freeHand=null
    }
    if(k==='r') return restart()
    render()
  }
  const controller=new AbortController()
  const listen=(el,name,fn)=>el.addEventListener(name,fn,{signal:controller.signal,passive:false})
  if(settings.hand==='cartoon' && !cartoon.complete) listen(cartoon,'load',render)
  listen(window,'keydown',key)
  if(!settings.auto) {
    listen(canvas,'pointermove',move)
    listen(canvas,'pointerdown',press)
    listen(canvas,'pointerup',release)
  }
  listen(canvas,'pointercancel',()=>{down=null})
  listen(canvas,'contextmenu',e=>e.preventDefault())
  listen(canvas,'wheel',e=>{
    e.preventDefault()
    if(!settings.auto) rotate(Math.sign(e.deltaY)*(e.shiftKey?1:5))
  })
  render()
  if(settings.auto) tween(600,()=>{},perform)
  return ()=>{
    stopMotion()
    controller.abort()
    audio?.close()
  }
}
