import {drawGrip,point} from './skeletonPlay'
import {surface} from './skeletonArt'

const rad=a=>a*Math.PI/180
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const smooth=t=>t*t*(3-2*t)
export const slots=['left','middle','right']
export const initial={
  base:{x:540,y:1550,w:1000}, body:{x:540,y:1142,w:520},
  pin:{x:540,y:1360}, grip:{x:687,y:1222},
  left:{x:215,y:932,w:218,text:'F',angle:-17},
  middle:{x:540,y:720,w:218,text:'B',angle:7},
  right:{x:865,y:932,w:218,text:'A',angle:17},
  correct:0, auto:true, loop:false, speed:100, swing:51, hand:'real',
  handSize:68,tilt:25, marker:true, cards:true,showPin:true, desk:true
}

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
  c.drawImage(img,p.x-p.w/2,p.y-h/2,p.w,h)
  c.restore()
}

function mark(c,p,ok) {
  c.save()
  c.translate(clamp(p.x,90,990),clamp(p.y-p.w*.58-100,90,1830))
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

export function mountPivot(canvas,s,images,live,exit) {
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
  let angle=0,answer=-1,reach=0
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
      drawGrip(c,{x:gx+(1170-gx)*reach,y:gy+50*reach,wrist:angle*.12},s,null,true)
    }
    if(answer>=0 && s.marker) mark(c,s[slots[answer]],answer===s.correct)
  }
  if(!live) {draw();return}
  const abort=new AbortController()
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:abort.signal})
  let frame,paused=false,drag=null
  const order=[2,1,0].filter(i=>i!==s.correct).concat(s.correct)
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
    const start=angle, end=(i-1)*s.swing, back=reach
    const move=()=>tween(step===0?1740:960,t=>{
      angle=start+(end-start)*t+Math.sin(Math.PI*t)*(
        step===0?-s.swing*.84*Math.sin(2*Math.PI*t):5*Math.sin(3*Math.PI*t))
    },()=>{
      tween(290,t=>{reach=t},()=>{
        answer=i
        draw()
        if(step<0) return
        tween(i===s.correct?1350:840,()=>{},()=>{
          if(step<2) choose(order[step+1],step+1)
          else if(s.loop) {
            answer=-1
            tween(740,t=>{angle=end*(1-t);reach=1-t},restart)
          }
        })
      })
    })
    if(back) tween(300,t=>{reach=back*(1-t)},move)
    else move()
  }
  function restart() {
    cancelAnimationFrame(frame)
    paused=false
    drag=null
    angle=reach=0
    answer=-1
    draw()
    if(s.auto) choose(order[0],0)
  }
  function pointerAngle(e) {
    const p=point(canvas,e,true)
    return Math.atan2(p.x-x,y-p.y)*180/Math.PI
  }
  if(!s.auto) {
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
      angle=clamp(drag.angle+delta,-s.swing,s.swing)
      draw()
    })
    listen(canvas,'pointerup',e=>{
      if(e.pointerId!==drag?.id) return
      drag=null
      choose(1+Math.round(angle/s.swing))
    })
    listen(canvas,'pointercancel',()=>{drag=null})
  }
  listen(window,'keydown',e=>{
    if(e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    const key=e.key.toLowerCase()
    if(key==='escape') exit()
    if(key==='r') restart()
    if(key===' ' && s.auto) {e.preventDefault();paused=!paused}
    if(!s.auto && /^[123]$/.test(key)) {drag=null;choose(Number(key)-1)}
  })
  restart()
  return ()=>{abort.abort();cancelAnimationFrame(frame)}
}
