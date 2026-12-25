import {box} from './compareCanvas'

export const stages=[
  {name:'Tắm sạch bùn', title:'WASH', tools:['Sơn','Vòi sen','Bùn'],icons:['paint','shower','bucket'],correct:1},
  {name:'Gỡ tóc rối', title:'HAIR', tools:['Lược','Keo','Quạt'],icons:['comb','glue','fan'],correct:0},
  {name:'Cạo râu', title:'SHAVE', tools:['Nhíp','Keo','Tông đơ'],icons:['tweezers','glue','clipper'],correct:2},
  {name:'Đánh bóng giày', title:'SHINE', tools:['Bùn','Bàn chải','Sơn'],icons:['bucket','brush','paint'],correct:1},
  {name:'Hoàn thành', title:'PERFECT!', tools:[],correct:-2},
]
const rnd=n=>Math.random()*n
const spots=(x,y,w,h,n,r)=>Array.from({length:n},()=>({
  x:x+rnd(w)-w/2,y:y+rnd(h)-h/2,r:r*(.5+rnd(.65)),a:rnd(6.28)
}))
export function initCombo(g,combo){
  g.combo=combo
  g.step=combo?0:2
  g.pause=0
  g.fx=[]
  if(!combo)return
  const dirt=[...spots(270,351,98,100,28,20),...spots(270,225,87,23,7,10)]
  const knots=spots(270,228,216,125,24,42)
  const shoes=[]
  for(const sign of [-1,1]){
    dirt.push(...spots(270+sign*34,529,35,175,22,17))
    for(let i=0;i<10;i++) dirt.push(...spots(270+sign*(63+5*i),310+i*17,12,22,2,12))
    knots.push(...spots(270+sign*134,315,37,110,10,46))
    shoes.push(...spots(270+sign*94,510,70,210,34,29))
  }
  g.targets=[dirt,knots,null,shoes]
  g.totals=[dirt.length,knots.length,g.hairs.length,shoes.length]
}
export function finishStep(g){
  g.down=false
  g.tool=g.hover=-1
  g.angry=0
  if(g.combo)g.pause=.68
  else g.step=4
}
export function work(g){
  const list=g.targets[g.step]
  const hit=p=>Math.hypot(p.x-g.x,p.y-g.y)<(g.step===0?56:70)
  if(!list.some(hit))return
  if(g.tool!==stages[g.step].correct){
    if(g.used)return
    g.used=true
    g.angry=1.1
    const origin=list.find(hit)
    const extra=spots(origin.x,origin.y,38,40,Math.min(9,Math.max(0,180-list.length)),g.step===1?55:22)
    for(const p of extra){
      p.x=Math.max(80,Math.min(460,p.x))
      p.y=Math.max(145,Math.min(703,p.y))
      p.paint=stages[g.step].tools[g.tool]==='Sơn'
    }
    list.push(...extra)
    return
  }
  g.angry=0
  g.targets[g.step]=list.filter(p=>{
    if(!hit(p))return true
    g.fx.push({...p,life:.42,v:rnd(120)-60})
    return false
  })
  if(!g.targets[g.step].length)finishStep(g)
}
function mud(c,p){
  c.save()
  c.translate(p.x,p.y)
  c.rotate(p.a)
  c.fillStyle=p.paint?'#df3485':'#673821'
  for(let j=0;j<6;j++){
    c.rotate(1.047)
    c.beginPath()
    c.arc(p.r*.54,0,p.r*(j%2?.5:.68),0,Math.PI*2)
    c.fill()
  }
  c.fillStyle=p.paint?'#ff72c9':'#935230'
  c.beginPath()
  c.ellipse(0,0,p.r*.88,p.r*.72,0,0,Math.PI*2)
  c.fill()
  box(c,-p.r*.6,-p.r*.58,p.r*.7,p.r*.24,4,'#ffffff50')
  c.restore()
}
function tangle(c,p){
  c.save()
  c.translate(p.x,p.y)
  c.rotate(p.a)
  c.beginPath()
  c.moveTo(0,0)
  const r=p.r
  c.bezierCurveTo(-r,-r,r,-r,0,r*.6)
  c.bezierCurveTo(-r,r*.6,r,-r*.75,r,r*.3)
  for(const [width,color] of [[10,'#552373'],[5,'#a251b3'],[1.5,'#d181ea']]){
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke()
  }
  if(p.a<1.35)drawSprite(c,'leaf',0,0,42)
  c.restore()
}
export function paintFull(c,g,body,portrait){
  if(!body)return
  c.save()
  if(g.step===3){
    c.beginPath()
    c.rect(0,108,540,626)
    c.clip()
    c.drawImage(body,0,1110,1024,426,-498,31,1536,639)
    g.targets[3].forEach(p=>mud(c,p))
  }else{
    c.translate(270,g.step===4?142:122)
    const zoom=g.step===4?1.13:.96
    c.scale(zoom,zoom)
    c.translate(-270,-96)
    c.drawImage(body,50,96,440,660)
    if(g.step===0){
      // The portrait and the full figure share the same eye line.
      if(portrait){
        c.save()
        c.beginPath()
        c.ellipse(270,201,46,53,0,0,Math.PI*2)
        c.clip()
        c.drawImage(portrait,160,89,220,220)
        c.restore()
      }
      c.save()
      c.translate(270,199)
      c.scale(.35,.35)
      c.translate(-270,-423)
      g.targets[1].forEach(p=>tangle(c,p))
      c.lineWidth=14
      c.strokeStyle='#45233c'
      for(const h of g.hairs.slice(0,250)){
        c.beginPath()
        c.moveTo(270+h.x*.65,585+h.y*.65)
        c.lineTo(270+(h.x+h.bend)*.65,585+(h.y+h.len)*.65)
        c.stroke()
      }
      c.restore()
      // Keep the interactive marks in stage coordinates.
      c.save()
      c.translate(270,96)
      c.scale(1/zoom,1/zoom)
      c.translate(-270,-122)
      g.targets[0].forEach(p=>mud(c,p))
      c.restore()
      for(const p of g.targets[3])mud(c,{...p,x:270+(p.x-270)*.286,y:694+(p.y-456)*.286,r:p.r*.29})
    }
  }
  c.restore()
}
export function paintEffects(c,g,dt){
  if(g.step===1)g.targets[1].forEach(p=>tangle(c,p))
  c.save()
  g.fx=g.fx.filter(p=>{
    p.life-=dt
    if(p.life<=0)return false
    p.y-=dt*115
    p.x+=p.v*dt
    c.globalAlpha=p.life/.42
    if(g.step===0){
      c.beginPath()
      c.arc(p.x,p.y,p.r*.65,0,Math.PI*2)
      c.fillStyle='#7ee6ffbb'
      c.fill()
      c.strokeStyle='#fff'
      c.lineWidth=2
      c.stroke()
    }else drawSprite(c,'spark',p.x,p.y,32)
    return true
  })
  c.restore()
}
export function paintProgress(c,g){
  const remain=g.step===2?g.hairs.length:g.targets[g.step].length
  const percent=Math.max(0,1-remain/g.totals[g.step])
  for(let i=0;i<4;i++){
    const x=66+104*i
    box(c,x,23,96,11,6,'#312043')
    const w=i<g.step?96:i===g.step?96*percent:0
    if(w)box(c,x,23,w,11,6,'#1ecfb1')
  }
}

const files=import.meta.glob('../assets/makeover/*.png',{eager:true,import:'default'})
export const spriteUrls=Object.fromEntries(Object.entries(files).map(([path,url])=>[
  path.split('/').pop().slice(0,-4),url
]))
const sprites={}
export async function loadSprites(){
  await Promise.all(Object.entries(spriteUrls).map(async ([name,url])=>{
    if(!sprites[name]){
      const image=new Image()
      image.src=url
      sprites[name]=image
    }
    await sprites[name].decode()
  }))
}

// Fractional contact points in each transparent PNG, measured from top left.
const tips={
  paint:[.23,.25], shower:[.21,.65], bucket:[.35,.25],
  comb:[.27,.48], glue:[.12,.11], fan:[.42,.41],
  tweezers:[.09,.13], clipper:[.22,.15], brush:[.49,.37]
}
export function drawSprite(c,name,x,y,size,held=false){
  const image=sprites[name]
  if(!image?.complete || !image.naturalWidth)return
  const [u,v]=held?tips[name]:[.5,.5]
  const scale=size/Math.max(image.naturalWidth,image.naturalHeight)
  const w=image.naturalWidth*scale,h=image.naturalHeight*scale
  if(name==='brush'){
    // Turn the bristles down around the contact point, keeping it under the pointer.
    c.save()
    c.translate(x,y)
    c.rotate(Math.PI)
    c.drawImage(image,-u*w,-v*h,w,h)
    c.restore()
  }else c.drawImage(image,x-u*w,y-v*h,w,h)
}
