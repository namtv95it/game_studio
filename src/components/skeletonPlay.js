import handUrl from '../assets/hand/hand-tweezers.png'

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
    ctx.fillStyle=bp.color||'#0585ce'
    ctx.fillRect(bx,by,bw,bh)
  }
  const {x,y,scale}=layout(bones,settings.frame)
  ctx.globalAlpha=settings.opacity/100
  ctx.drawImage(bones,x,y,bones.width*scale,bones.height*scale)
  ctx.restore()
}

export function drawGrip(ctx,p,settings,custom) {
  ctx.save()
  ctx.translate(p.x,p.y)
  ctx.rotate(radians(settings.tilt))
  ctx.scale(settings.handSize/100,settings.handSize/100)
  if(custom) {
    const w=680,h=w*custom.height/custom.width
    ctx.drawImage(custom,-w*settings.tipX/100,-h*settings.tipY/100,w,h)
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

export function getTraySlots(parts, settings, placed = []) {
  if (settings.tray?.show === false) return []
  const cy = settings.tray?.y ?? 108
  const size = settings.tray?.size ?? 164
  const gap = settings.tray?.gap ?? 22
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

export function drawTopTray(ctx, parts, settings, placed = [], held = null) {
  if (settings.auto || settings.tray?.show === false) return
  const slots = getTraySlots(parts, settings, placed)
  const allowPick = !placed.some(p => !p.locked)
  for (const slot of slots) {
    const isHeld = held?.i === slot.pieceIndex || placed.some(p => p.i === slot.pieceIndex && !p.locked)
    const readySlot = !isHeld && allowPick
    const left = slot.cx - slot.w / 2, top = slot.cy - slot.h / 2
    ctx.save()
    ctx.shadowColor = '#0f172a45'
    ctx.shadowBlur = 16
    ctx.shadowOffsetY = 6
    ctx.fillStyle = readySlot ? 'rgba(255,255,255,0.95)' : 'rgba(241,245,249,0.55)'
    ctx.beginPath()
    ctx.roundRect(left, top, slot.w, slot.h, Math.max(12, Math.round(slot.w * 0.14)))
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.lineWidth = 4
    ctx.strokeStyle = readySlot ? '#38bdf8' : isHeld ? '#94a3b8' : '#f59e0b'
    if (!readySlot) ctx.setLineDash([10, 8])
    ctx.stroke()
    ctx.setLineDash([])
    if (!isHeld) {
      const img = parts[slot.pieceIndex].image
      const pad = Math.max(10, Math.round(slot.w * 0.12))
      const r = Math.min((slot.w - pad * 2) / img.width, (slot.h - pad * 2) / img.height)
      const dw = img.width * r, dh = img.height * r
      ctx.globalAlpha = readySlot ? 1 : 0.45
      ctx.drawImage(img, slot.cx - dw / 2, slot.cy - dh / 2, dw, dh)
      ctx.globalAlpha = 1
    }
    ctx.restore()
  }
}

export function play(canvas,art,bones,parts,settings,custom,exit) {
  const ctx=canvas.getContext('2d')
  const {x,y,scale}=layout(art,settings.art)
  const targets=parts.map(p=>({x:x+(p.x+p.grip.x)*scale,y:y+(p.y+p.grip.y)*scale}))
  const allDone=()=>placed.length===parts.length && placed.every(p=>p.locked)
  let placed=[], held=null, history=[], visible=settings.hand!=='off'
  let cursor={x:540,y:960}, down=null, animation=0, retreat=null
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
    const wrong=Math.floor((i+1)*settings.mistakes/parts.length)>Math.floor(i*settings.mistakes/parts.length)
    pick(i,{x:1650,y:target.y-150})
    const finish=()=>glide(()=>({...target,angle:0}),duration*(wrong ? .48 : 1),()=>{
      drop(true)
      tween(450,()=>{},perform)
    })
    if(!wrong) return finish()
    const other=targets[i%2===1?i-1:i+1]||{x:540,y:960}
    glide(()=>({...other,angle:18}),duration*.52,()=>tween(settings.pause,()=>{},finish))
  }
  let audio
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

  function render(now=performance.now()) {
    cancelAnimationFrame(animation)
    background(ctx,bones,{...settings,opacity:allDone()?0:settings.opacity})
    if(!allDone()) drawTopTray(ctx,parts,settings,placed,held)
    if(allDone()) ctx.drawImage(art,x,y,art.width*scale,art.height*scale)
    else for(const item of held?[...placed,held]:placed) {
      const part=parts[item.i]
      ctx.save()
      ctx.translate(item.x,item.y)
      ctx.rotate(radians(item.angle))
      ctx.scale(scale,scale)
      ctx.drawImage(part.image,-part.grip.x,-part.grip.y)
      ctx.restore()
    }
    if(!visible) return
    if(!settings.auto) {
      drawGrip(ctx,cursor,settings,custom)
    } else if(held) drawGrip(ctx,held,settings,custom)
    else if(retreat) {
      const t=Math.min(1,(now-retreat.start)/300)
      if(t<1) {
        drawGrip(ctx,{x:retreat.x+1450*t*t,y:retreat.y-360*t},settings,custom)
        animation=requestAnimationFrame(render)
      } else retreat=null
    }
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
    retreat=null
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
    placed=[...placed,item]
    retreat={...item,start:performance.now()}
    held=null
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
      held=down=retreat=null
    }
    if(k==='r') {
      stopMotion()
      paused=false
      placed=[]
      history=[]
      held=down=retreat=null
      if(settings.auto) tween(600,()=>{},perform)
    }
    render()
  }
  const controller=new AbortController()
  const listen=(el,name,fn)=>el.addEventListener(name,fn,{signal:controller.signal,passive:false})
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
    cancelAnimationFrame(animation)
    audio?.close()
  }
}
