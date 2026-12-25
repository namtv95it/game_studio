import { useEffect, useMemo, useRef, useState } from 'react'
import { Images, Trash2, Play, Upload, Download, ChevronUp, ChevronDown, GripVertical, ListOrdered, ArrowUpDown } from 'lucide-react'
import { StageBackgroundOverlay } from '../context/StageBackgroundContext'
import { PanelBgPresetGrid } from './PanelBgPresetGrid'
import { BluePanelFrameSettings } from './BluePanelFrameSettings'
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage'
import { demo, demoCuts, initialParts, loadArt, surface } from './skeletonArt'
import { background, defaultTray, drawGrip, drawTopTray, getTraySlots, layout, play, point } from './skeletonPlay'
import './SkeletonPuzzle.css'

const DEFAULT_BLUE = '#0585ce'
const PANEL_COLORS = [
  ['Xanh gốc', DEFAULT_BLUE],
  ['Xanh trời', '#65c8ff'],
  ['Xanh ngọc', '#32d6cb'],
  ['Xanh lá', '#86df78'],
  ['Vàng', '#ffdb57'],
  ['Cam đào', '#ffab73'],
  ['Hồng', '#ff91bd'],
  ['Tím nhạt', '#bc9cff'],
]
const defaultBluePanel = { color: DEFAULT_BLUE, width: 410, height: 575, x: 0, y: 120 }
const origin={x:0,y:0,size:100}
const defaults={
  frame:origin,art:origin,opacity:100,hand:'cartoon',handSize:76,tilt:18,
  tipX:0,tipY:50,angle:0,snap:100,tolerance:30,edge:true,paper:false,
  enableBluePanel:true,bluePanel:defaultBluePanel,bluePanelOpacity:100,tray:defaultTray,sound:false,paperSound:false,
  auto:false,seconds:2,mistakes:2,pause:650,loop:false
}
import {groupFiles,loadPiece,checkSize,checkCoverage,playOrder} from './skeletonUploads'
const blank=surface(1,1)
function example() {
  const art=demo(false)
  const prepared=initialParts(art,demoCuts).map((p,i)=>({...p,w:art.width,h:art.height,name:'Robot '+(i<3?1:2)+' · '+['Chân','Thân','Đầu'][i%3]}))
  return {sample:true,bones:demo(true),art,custom:null,prepared,order:playOrder(prepared),grips:{},settings:{...defaults,frame:{x:0,y:240,size:84},art:{x:0,y:240,size:84}}}
}
function Slider({label,value,min,max,onChange}) {
  return <label className="sk-slider">{label}
    <input type="range" min={min} max={max} value={value} onChange={e=>onChange(+e.target.value)}/>
    <input aria-label={label} type="number" min={min} max={max} value={value}
      onChange={e=>onChange(Math.max(min,Math.min(max,+e.target.value)))}/>
  </label>
}
function UploadButton({children,onFile,accept='image/*',multiple=false}) {
  return <label className="sk-upload"><Upload size={14}/>{children}
    <input type="file" hidden multiple={multiple} accept={accept} onChange={e=>{
      const files=Array.from(e.target.files)
      e.target.value=''
      if(files.length) onFile(multiple?files:files[0])
    }}/>
  </label>
}

function saveProject(project) {
  const data={...project,sample:false,version:2,prepared:project.prepared.map(p=>({...p,image:p.image.toDataURL()}))}
  for(const name of ['bones','art','custom']) data[name]=project[name]?.toDataURL()
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  link.download='ghep-khung-xuong.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

async function readProject(file) {
  const data=JSON.parse(await file.text())
  if(![1,2].includes(data.version) || !Array.isArray(data.order) || !data.grips ||
    !data.settings?.frame || !data.settings.art) throw Error()
  for(const key of ['bones','art','custom']) {
    if(key==='custom' && !data[key]) continue
    if(!data[key].startsWith('data:image/png;base64,')) throw Error()
    data[key]=await loadArt(await (await fetch(data[key])).blob())
  }
  if(data.version===1) {
    data.prepared=initialParts(data.art,data.cuts).map((p,i)=>({...p,name:'Mảnh '+(i+1),w:data.art.width,h:data.art.height}))
    delete data.cuts
  } else {
    if(!data.prepared?.length) throw Error()
    for(const part of data.prepared) {
      if(!part.image.startsWith('data:image/png;base64,')) throw Error()
      part.image=await loadArt(await (await fetch(part.image)).blob())
      if(!Number.isInteger(part.x)||!Number.isInteger(part.y)||part.x<0||part.y<0||
        part.x+part.image.width>data.art.width||part.y+part.image.height>data.art.height||
        !part.grip || typeof part.name!=='string') throw Error()
    }
    checkSize(data.prepared,data.art)
  }
  return {...data,settings:{...defaults,hand:'real',tilt:29,...data.settings}}
}

function PiecePreview({image}) {
  const ref=useRef(null)
  useEffect(()=>{
    const ratio=154/Math.max(image.width,image.height)
    const w=image.width*ratio,h=image.height*ratio
    const ctx=ref.current.getContext('2d')
    ctx.clearRect(0,0,164,164)
    ctx.drawImage(image,82-w/2,82-h/2,w,h)
  },[image])
  return <canvas ref={ref} width="164" height="164"/>
}

function PieceOrder({parts,raw,onChange,selected,onSelect}) {
  const panel=useRef(null)
  const [dragging,setDragging]=useState(null)
  const [target,setTarget]=useState(null)
  function move(from,to) {
    if(from===null || from===to || to<0 || to>=parts.length) return
    const ids=parts.map(p=>p.id)
    ids.splice(to,0,ids.splice(from,1)[0])
    onChange(ids)
  }
  function resetDrag() {
    setDragging(null)
    setTarget(null)
  }
  function rowAt(e) {
    const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('.sk-order-item')
    return row && panel.current.contains(row) ? Number(row.dataset.index) : null
  }
  return <section ref={panel} className="sk-order" aria-label="Sắp xếp mảnh ghép">
    <h3><ListOrdered size={18}/>Thứ tự gắp · {parts.length} mảnh
      <button onClick={()=>onSelect('')}>Tất cả</button>
    </h3>
    <p>Kéo mảnh hoặc chọn số để đổi thứ tự gắp.</p>
    <div className="sk-order-items">
      {parts.map((p,i)=><div key={p.id} className={'sk-order-item'+(target===i?' sk-target':'')+(dragging===i?' sk-moving':'')}
        data-index={i} onPointerDown={e=>{
          if(e.button!==0 || e.target.closest('button:not(.sk-piece),select')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragging(i)
        }}
        onPointerMove={e=>{
          if(!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const list=e.currentTarget.parentElement
          const rect=list.getBoundingClientRect()
          if(e.clientY<rect.top+20) list.scrollTop-=12
          if(e.clientY>rect.bottom-20) list.scrollTop+=12
          setTarget(rowAt(e))
        }}
        onPointerUp={e=>{
          if(!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const to=rowAt(e)
          if(to===i) onSelect(selected===p.id?'':p.id)
          else if(to!==null) move(i,to)
          resetDrag()
        }}
        onLostPointerCapture={resetDrag} onPointerCancel={resetDrag}>
        <GripVertical size={18}/>
        <select aria-label={'Vị trí của '+p.name} value={i} onChange={e=>move(i,Number(e.target.value))}>
          {parts.map((item,j)=><option key={item.id} value={j}>{j+1}</option>)}
        </select>
        <button className="sk-piece" title={p.name} aria-pressed={selected===p.id}
          onClick={e=>{if(e.detail===0) onSelect(selected===p.id?'':p.id)}}>
          <PiecePreview image={p.image}/><span>{p.name}</span>
        </button>
        <button aria-label={'Đưa lên '+p.name} disabled={!i} onClick={()=>move(i,i-1)}><ChevronUp size={18}/></button>
        <button aria-label={'Đưa xuống '+p.name} disabled={i===parts.length-1} onClick={()=>move(i,i+1)}><ChevronDown size={18}/></button>
      </div>)}
    </div>
    <footer>
      <button onClick={()=>onChange(raw.map(p=>p.id))}>Theo thứ tự tệp</button>
      {raw.length>0 && raw.length%3===0 && <button onClick={()=>onChange(playOrder(raw))}>Chân → Thân → Đầu</button>}
    </footer>
  </section>
}

export default function SkeletonPuzzle({is916Mode:live,setIs916Mode}) {
  const [project,setProject]=useState(example)
  const {bones,art,grips,order,settings:s,custom,prepared:raw}=project
  const [tab,setTab]=useState('Tải ảnh')
  const [busy,setBusy]=useState(false)
  const importing=useRef(false)
  const warning=useMemo(()=>checkCoverage(raw,art),[raw,art])
  const ready=!!(bones && art && raw.length && !busy)
  const reference=useMemo(()=>art||(raw[0]?{width:raw[0].w,height:raw[0].h}:bones||blank),[art,raw,bones])
  const [selected,select]=useState('')
  const [mix,setMix]=useState(100)
  const [message,tell]=useState('')
  const [zoom,setZoom]=useState(1)
  const [editingTarget,setEditingTarget]=useState('') // '' | 'bluePanel' | 'frame' | 'art'
  const [blueBgUrl,setBlueBgUrl]=useState(null)
  const [blueBgImg,setBlueBgImg]=useState(null)
  useEffect(()=>{
    let mounted=true
    loadLocalImage('skeleton_blue_bg_img').then(url=>{
      if(!mounted||!url) return
      setBlueBgUrl(url)
      const im=new Image()
      im.onload=()=>{if(mounted) setBlueBgImg(im)}
      im.src=url
    })
    return ()=>{mounted=false}
  },[])
  const [dropActive,setDropActive]=useState('')
  const [dragPieceIdx,setDragPieceIdx]=useState(null)
  const [dragOverIdx,setDragOverIdx]=useState(null)
  const canvas=useRef(null)
  const boardRef=useRef(null)
  const root=useRef(null)
  const parts=useMemo(()=>{
    const list=raw.map(p=>({...p,grip:grips[p.id]||p.grip}))
    return order.length?list.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)):list
  },[raw,grips,order])
  const change=patch=>setProject(prev=>({...prev,...patch}))
  const configure=patch=>setProject(prev=>({...prev,settings:{...prev.settings,...patch}}))
  function fitShorts() {
    // Measure the combined visible artwork, including props outside the skeleton.
    const scan=surface(270,480)
    const ctx=scan.getContext('2d')
    const rate=220/Math.max(art.width,art.height,bones.width,bones.height)
    for(const img of [art,bones]) {
      const w=img.width*rate,h=img.height*rate
      ctx.drawImage(img,135-w/2,240-h/2,w,h)
    }
    const pixels=ctx.getImageData(0,0,270,480).data
    let l=270,r=0,t=480,b=0
    for(let i=0;i<pixels.length/4;i++) {
      if(pixels[i*4+3]<12) continue
      const x=i%270,y=Math.floor(i/270)
      l=Math.min(l,x);r=Math.max(r,x+1)
      t=Math.min(t,y);b=Math.max(b,y+1)
    }
    if(r<=l || b<=t) return
    const tray={...defaultTray,...s.tray}
    // Reserve the tray area even while hidden so toggling it keeps the layout.
    const top=Math.max(260,tray.y+tray.size/2+48)
    const height=1800-top
    const panelWidth=1000
    const paddingY=84
    const unit=img=>layout(img,origin).scale
    const scale=Math.min((panelWidth-80)*rate/(r-l),(height-2*paddingY)*rate/(b-t),2.2*unit(art),2.2*unit(bones))
    const x=Math.round((135-(l+r)/2)*scale/rate)
    const y=Math.round(top+height/2-960+(240-(t+b)/2)*scale/rate)
    const fit=img=>({x,y,size:Math.round(100*scale/unit(img))})
    configure({art:fit(art),frame:fit(bones),enableBluePanel:true,
      bluePanel:{...s.bluePanel,width:panelWidth/2,height:Math.ceil(((b-t)*scale/rate+2*paddingY)/2),
        x:0,y:Math.round((top+height/2-960)/2)}})
  }
  const clear=()=>{select('');tell('')}
  async function upload(key,file,targetId=selected) {
    if(importing.current) return
    importing.current=true
    setBusy(true)
    tell('')
    try {
      if(key==='project') {
        setProject(await readProject(file))
      } else if(key==='custom') {
        change({custom:await loadArt(file),settings:{...s,hand:'custom'}})
        return
      } else {
        const fresh=key==='batch'||(project.sample && key!=='replace')
        const next=fresh?{art:null,bones:null,prepared:[],grips:{},order:[],custom,settings:{...s,art:origin,frame:origin}}:{...project,sample:false}
        if(key==='art'||key==='bones') {
          next[key]=await loadArt(file)
          next[key+'Name']=file.name
        } else if(key==='replace') {
          const part=await loadPiece(file)
          next.prepared=raw.map(p=>p.id===targetId?{...part,id:targetId}:p)
          next.grips={...grips}
          delete next.grips[targetId]
        } else {
          const grouped=groupFiles(file,key==='batch')
          if(grouped.art) {
            next.bones=await loadArt(grouped.bones)
            next.art=await loadArt(grouped.art)
            next.bonesName=grouped.bones.name
            next.artName=grouped.art.name
          }
          if(!grouped.pieces.length) throw Error('Hãy chọn các ảnh mảnh ghép.')
          const incoming=[]
          for(const f of grouped.pieces) incoming.push(await loadPiece(f))
          next.prepared=key==='append'?[...next.prepared,...incoming]:incoming
          next.order=key==='append'&&!fresh?[...parts.map(p=>p.id),...incoming.map(p=>p.id)]:playOrder(next.prepared)
          if(key!=='append') next.grips={}
        }
        checkSize(next.prepared,next.art)
        setProject(next)
      }
      clear()
      setTab('Tải ảnh')
      setMix(100)
      setZoom(1)
    } catch(error) {
      tell(key==='project'?'Không đọc được bộ ghép này.':error.message||'Không đọc được ảnh.')
    } finally {
      importing.current=false
      setBusy(false)
    }
  }
  function removeBaseImage(key) {
    change({sample:false,[key]:null,[key+'Name']:''})
    tell('')
  }
  function swapBaseImages() {
    if(!bones && !art) return
    change({
      sample:false,
      bones:art,
      art:bones,
      bonesName:project.artName||'',
      artName:project.bonesName||''
    })
  }
  function removePiece(targetId=selected) {
    const remaining=raw.filter(p=>p.id!==targetId)
    const nextGrips={...grips}
    delete nextGrips[targetId]
    change({sample:false,prepared:remaining,order:order.filter(id=>id!==targetId),grips:nextGrips})
    if(selected===targetId) clear()
  }
  function movePartOrder(from,to) {
    if(from===null || from===to || to<0 || to>=parts.length) return
    const ids=parts.map(p=>p.id)
    ids.splice(to,0,ids.splice(from,1)[0])
    change({order:ids})
  }
  function local(e) {
    const p=point(canvas.current,e,false)
    const {x,y,scale}=layout(reference,s.art)
    return {x:(p.x-x)/scale,y:(p.y-y)/scale}
  }
  function press(e) {
    if(tab!=='Tải ảnh'||e.button!==0) return
    const p=local(e)
    tell('')
      const part=parts.find(r=>r.id===selected)
      if(!part) return tell('Chọn một mảnh trong danh sách trước.')
      const x=Math.floor(p.x-part.x),y=Math.floor(p.y-part.y)
      if(x<0||y<0||x>=part.image.width||y>=part.image.height||
        !part.image.getContext('2d').getImageData(x,y,1,1).data[3]) return tell('Hãy bấm lên phần có màu của mảnh đang chọn.')
      change({grips:{...grips,[selected]:{x,y}}})
  }
  function fullscreen() {
    const el=root.current
    if(el.requestFullscreen) el.requestFullscreen().catch(()=>tell('Trình duyệt đã chặn toàn màn hình. Bạn có thể dùng F11.'))
    setIs916Mode(true)
  }

  useEffect(()=>{
    if(ready) return
    const blockLaunch=e=>{
      e.preventDefault()
      tell('Cần khung xương, ảnh đầy đủ và mảnh ghép để chạy.')
    }
    window.addEventListener('app:launch-916',blockLaunch)
    return ()=>window.removeEventListener('app:launch-916',blockLaunch)
  },[ready])

  useEffect(()=>{
    if(live && ready) {
      const el=root.current
      const leave=()=>{
        if(document.fullscreenElement===el) document.exitFullscreen()
        setIs916Mode(false)
      }
      const onFullscreen=()=>{if(!document.fullscreenElement) setIs916Mode(false)}
      document.addEventListener('fullscreenchange',onFullscreen)
      const stop=play(canvas.current,art,bones,parts,{...s,bluePanelImg:blueBgImg},s.hand==='custom'?custom:null,leave)
      return ()=>{
        document.removeEventListener('fullscreenchange',onFullscreen)
        stop()
      }
    }
    const ctx=canvas.current.getContext('2d')
    background(ctx,bones||blank,{...s,bluePanelImg:blueBgImg})
    const {x,y,scale}=layout(reference,s.art)
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(scale,scale)
    if(art && (tab==='Căn ảnh' || (tab==='Tải ảnh'&&!parts.length))) {
      ctx.globalAlpha=mix/100
      ctx.drawImage(art,0,0)
    } else if(tab==='Tải ảnh') {
      for(const part of parts) {
        ctx.globalAlpha=selected && selected!==part.id ? .16 : 1
        ctx.drawImage(part.image,part.x,part.y)
      }
    }
    ctx.globalAlpha=1
    if(tab==='Tải ảnh') {
      ctx.lineWidth=4/scale
      parts.forEach((part,i)=>{
        if(selected && selected!==part.id) return
        const gx=part.x+part.grip.x,gy=part.y+part.grip.y
        ctx.beginPath()
        ctx.arc(gx,gy,30/scale,0,Math.PI*2)
        ctx.fillStyle='#0f766e'
        ctx.fill()
        ctx.strokeStyle='white'
        ctx.stroke()
        ctx.font='bold '+32/scale+'px sans-serif'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.fillStyle='white'
        ctx.fillText(i+1,gx,gy)
      })
    }
    ctx.restore()
    if(tab!=='Tải ảnh' && parts.length) drawTopTray(ctx,parts,s)
    if(tab==='Khi quay' && s.hand!=='off') drawGrip(ctx,{x:450,y:1020},s,s.hand==='custom'?custom:null)
  },[art,bones,parts,custom,s,blueBgImg,live,setIs916Mode,tab,mix,selected,ready,reference])

  function slider(label,key,min,max,group) {
    const obj=group?s[group]:s
    return <Slider label={label} min={min} max={max} value={obj[key]}
      onChange={value=>configure(group?{[group]:{...obj,[key]:value}}:{[key]:value})}/>
  }
  function check(key,label) {
    return <label className="sk-check"><input type="checkbox" checked={s[key]} onChange={()=>configure({[key]:!s[key]})}/>{label}</label>
  }
  return <div ref={root} className={'sk-root '+(live?'sk-live':'')}>
    {!live && <aside className="sk-sidebar-left">
      <header className="sk-header">
        <div className="sk-header-icon"><Images size={16} /></div>
        <div className="sk-header-text">
          <h2>Ghép Hình Khung Xương</h2>
          <p>Lắp mảnh ghép theo khung xương 9:16</p>
        </div>
      </header>
      <nav>{['Tải ảnh','Căn ảnh','Khi quay'].map(t=><button key={t} aria-pressed={tab===t}
        onClick={()=>{clear();setEditingTarget('');setTab(t);setMix(t==='Căn ảnh'?50:100)}}>{t}</button>)}</nav>
      {tab==='Căn ảnh' && <>
        <p>Chồng hai ảnh cùng tư thế. Dùng PNG nền trong suốt để thấy rõ khung bên dưới.</p>
        <Slider label="Hiện ảnh màu" value={mix} min={0} max={100} onChange={setMix}/>
        <div className="sk-align-modes">
          <span>Kéo trực tiếp trên sân khấu</span>
          <div className="sk-align-pills">
            {[
              { id: 'both', label: '✋ Cả 2 (Khung & Màu)' },
              { id: 'frame', label: '🦴 Khung' },
              { id: 'art', label: '🎨 Ảnh màu' },
            ].map(m=>(
              <button
                key={m.id}
                type="button"
                aria-pressed={editingTarget===m.id}
                onClick={()=>setEditingTarget(t=>t===m.id?'':m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        {['frame','art'].map(group=><section key={group}>
          <h3>{group==='frame'?'01 / Khung xương':'02 / Ảnh màu'}
            <button onClick={()=>configure({[group]:origin})}>Đặt lại</button></h3>
          <button
            type="button"
            className={'sk-drag-toggle'+(editingTarget===group?' sk-drag-active':'')}
            onClick={()=>setEditingTarget(t=>t===group?'':group)}
          >
            {editingTarget===group?'✓ Xong chỉnh':'✋ Kéo vị trí & cỡ'}
          </button>
          {slider('Kích cỡ (%)','size',10,220,group)}
          {slider('Trái / phải','x',-540,540,group)}
          {slider('Trên / dưới','y',-960,960,group)}
        </section>)}
        <section>
          <h3>03 / Nền sau nhân vật
            
          </h3>
          {check('enableBluePanel','Bật nền màu sau nhân vật')}
          {s.enableBluePanel && (
            <div className="sk-blue-box">
              <button
                type="button"
                className={'sk-drag-toggle'+(editingTarget==='bluePanel'?' sk-drag-active':'')}
                onClick={()=>setEditingTarget(t=>t==='bluePanel'?'':'bluePanel')}
              >
                {editingTarget==='bluePanel'?'✓ Xong chỉnh nền xanh':'✋ Kéo vị trí & cỡ nền xanh'}
              </button>
              <div className="sk-swatches">
                {PANEL_COLORS.map(([name,hex])=>(
                  <button
                    key={hex}
                    type="button"
                    title={name}
                    onClick={()=>{configure({bluePanel:{...s.bluePanel,color:hex}});setBlueBgUrl(null);setBlueBgImg(null);removeLocalImage('skeleton_blue_bg_img')}}
                    className={'sk-swatch'+(!blueBgUrl && (s.bluePanel?.color||DEFAULT_BLUE)===hex?' sk-swatch-active':'')}
                    style={{backgroundColor:hex}}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Màu tùy chọn"
                  value={s.bluePanel?.color||DEFAULT_BLUE}
                  onChange={e=>{configure({bluePanel:{...s.bluePanel,color:e.target.value}});setBlueBgUrl(null);setBlueBgImg(null);removeLocalImage('skeleton_blue_bg_img')}}
                  className="sk-color-input"
                />
              </div>
              <div className="sk-row items-center gap-2">
                {blueBgUrl && <img src={blueBgUrl} alt="" className="w-8 h-8 object-cover rounded border border-slate-700 shrink-0" />}
                <UploadButton onFile={async f=>{
                  const url=await saveLocalImage('skeleton_blue_bg_img',f)
                  if(!url) return
                  setBlueBgUrl(url)
                  const im=new Image()
                  im.onload=()=>setBlueBgImg(im)
                  im.src=url
                }}>Tải ảnh nền khung</UploadButton>
                {blueBgUrl && <button type="button" onClick={()=>{setBlueBgUrl(null);setBlueBgImg(null);removeLocalImage('skeleton_blue_bg_img')}}>Xóa ảnh</button>}
              </div>
              {blueBgUrl && slider('Độ mờ ảnh nền','bluePanelOpacity',0,100)}
              <PanelBgPresetGrid
                selectedUrl={blueBgUrl}
                onSelect={(url)=>{
                  setBlueBgUrl(url)
                  removeLocalImage('skeleton_blue_bg_img')
                  const im=new Image()
                  im.onload=()=>setBlueBgImg(im)
                  im.src=url
                }}
              />
              <BluePanelFrameSettings value={s.bluePanel} onChange={v=>configure({bluePanel:v})} />
              {slider('Rộng nền','width',20,540,'bluePanel')}
              {slider('Cao nền','height',20,960,'bluePanel')}
              {slider('Vị trí X','x',-270,270,'bluePanel')}
              {slider('Vị trí Y','y',-480,480,'bluePanel')}
            </div>
          )}
        </section>
        <section>
          <h3>04 / 3 ảnh phía trên
            <button type="button" onClick={()=>configure({tray:defaultTray})}>Đặt lại</button>
          </h3>
          <label className="sk-check">
            <input
              type="checkbox"
              checked={s.tray?.show!==false}
              onChange={()=>configure({tray:{...(s.tray||defaultTray),show:s.tray?.show===false}})}
            />
            Hiển thị mảnh ghép không viền
          </label>
          {s.tray?.show!==false && (
            <div className="sk-blue-box">
              <button
                type="button"
                className={'sk-drag-toggle'+(editingTarget==='tray'?' sk-drag-active':'')}
                onClick={()=>setEditingTarget(t=>t==='tray'?'':'tray')}
              >
                {editingTarget==='tray'?'✓ Xong chỉnh khay':'✋ Kéo vị trí & cỡ khay'}
              </button>
              <Slider label="Vị trí dọc (Y)" min={40} max={700} value={s.tray?.y??defaultTray.y} onChange={y=>configure({tray:{...(s.tray||defaultTray),y}})}/>
              <Slider label="Cỡ ảnh (px)" min={80} max={280} value={s.tray?.size??defaultTray.size} onChange={size=>configure({tray:{...(s.tray||defaultTray),size}})}/>
              <Slider label="Khoảng cách (px)" min={0} max={100} value={s.tray?.gap??defaultTray.gap} onChange={gap=>configure({tray:{...(s.tray||defaultTray),gap}})}/>
            </div>
          )}
        </section>
      </>}
      {tab==='Tải ảnh' && <>
        <div
          className={'sk-batch'+(dropActive==='batch'?' sk-drop-active':'')}
          onDragEnter={e=>{e.preventDefault();setDropActive('batch')}}
          onDragOver={e=>{e.preventDefault();setDropActive('batch')}}
          onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget)) setDropActive(d=>d==='batch'?'':d)}}
          onDrop={e=>{
            e.preventDefault()
            setDropActive('')
            upload('batch',Array.from(e.dataTransfer.files))
          }}
        >
          <UploadButton multiple onFile={files=>upload('batch',files)}>Tải cả bộ ảnh</UploadButton>
          <p>Kéo thả hoặc chọn nhiều ảnh cùng lúc. 01 là khung, 02 là ảnh đầy đủ, từ 03 là các mảnh. Bỏ qua ảnh tổng hợp có tên “tong-hop”.</p>
        </div>
        {project.sample && <p>Đang xem bộ mẫu. Tải ảnh đầu tiên để bắt đầu bộ mới.</p>}
        <section>
          <h3>
            Tải từng phần
            {(bones || art) && (
              <button type="button" title="Đổi chỗ Khung xương và Ảnh đầy đủ" onClick={swapBaseImages}>
                <ArrowUpDown size={11}/> Đổi 01 ↔ 02
              </button>
            )}
          </h3>
          <div className="sk-base-grid">
            {['bones','art'].map((key,i)=>{
              const label=i?'02 · Ảnh đầy đủ':'01 · Khung xương'
              const img=project[key]
              return (
                <div
                  key={key}
                  className={'sk-base-card'+(dropActive===key?' sk-drop-active':'')}
                  onDragOver={e=>{e.preventDefault();setDropActive(key)}}
                  onDragLeave={()=>setDropActive(d=>d===key?'':d)}
                  onDrop={e=>{
                    e.preventDefault()
                    setDropActive('')
                    const f=Array.from(e.dataTransfer.files||[]).find(x=>x.type.startsWith('image/')||/\.(png|webp|jpe?g)$/i.test(x.name))
                    if(f) upload(key,f)
                  }}
                >
                  <label className="sk-base-thumb" title="Bấm để chọn hoặc thay ảnh">
                    <input type="file" hidden accept="image/*" onChange={e=>{
                      const f=e.target.files?.[0]
                      e.target.value=''
                      if(f) upload(key,f)
                    }}/>
                    {img ? <PiecePreview image={img}/> : <Upload size={18}/>}
                  </label>
                  <div className="sk-base-meta">
                    <strong>{label}</strong>
                    <span title={project[key+'Name'] || ''}>
                      {img ? (project[key+'Name'] || (project.sample ? 'Ảnh mẫu' : 'Đã tải lên')) : 'Chưa có ảnh'}
                    </span>
                    <em className="sk-base-action">
                      {img ? `${img.width}×${img.height}px · Kéo thả để thay` : 'Kéo thả hoặc bấm tải lên'}
                    </em>
                  </div>
                  <div className="sk-part-actions">
                    <label className="sk-mini-btn" title={img ? 'Tải ảnh lên thay thế' : 'Tải ảnh lên'}>
                      <Upload size={12}/>
                      <input type="file" hidden accept="image/*" onChange={e=>{
                        const f=e.target.files?.[0]
                        e.target.value=''
                        if(f) upload(key,f)
                      }}/>
                    </label>
                    {img && (
                      <button
                        type="button"
                        className="sk-mini-btn sk-mini-del"
                        title={`Xóa ${label}`}
                        onClick={()=>removeBaseImage(key)}
                      >
                        <Trash2 size={12}/>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          <div
            className={'sk-pieces-drop'+(dropActive==='pieces-add'?' sk-drop-active':'')}
            onDragOver={e=>{
              if(dragPieceIdx===null) {
                e.preventDefault()
                setDropActive('pieces-add')
              }
            }}
            onDragLeave={e=>{
              if(!e.currentTarget.contains(e.relatedTarget)) {
                setDropActive(d=>d==='pieces-add'?'':d)
              }
            }}
            onDrop={e=>{
              if(!e.dataTransfer.files?.length) return
              e.preventDefault()
              e.stopPropagation()
              setDropActive('')
              const files=Array.from(e.dataTransfer.files).filter(f=>f.type.startsWith('image/')||/\.(png|webp|jpe?g)$/i.test(f.name))
              if(files.length) upload(raw.length&&!project.sample?'append':'pieces',files)
            }}
          >
            <div className="sk-pieces-head">
              <strong>03+ · Các mảnh ({parts.length})</strong>
              <div className="sk-row">
                <UploadButton multiple onFile={files=>upload('pieces',files)}>{raw.length&&!project.sample?'Thay tất cả':'Tải các mảnh'}</UploadButton>
                {raw.length>0&&!project.sample&&<UploadButton multiple onFile={files=>upload('append',files)}>Thêm mảnh</UploadButton>}
              </div>
            </div>
            {parts.length>0 ? (
              <div className="sk-parts-list">
                {parts.map((part,i)=>(
                  <div
                    key={part.id}
                    draggable
                    onDragStart={e=>{
                      e.dataTransfer.effectAllowed='move'
                      e.dataTransfer.setData('text/x-sk-piece',String(i))
                      setDragPieceIdx(i)
                    }}
                    onDragEnd={()=>{setDragPieceIdx(null);setDragOverIdx(null)}}
                    onDragOver={e=>{
                      if(dragPieceIdx===null) return
                      e.preventDefault()
                      if(dragPieceIdx!==i) setDragOverIdx(i)
                    }}
                    onDragLeave={()=>{
                      setDragOverIdx(d=>d===i?null:d)
                    }}
                    onDrop={e=>{
                      if(e.dataTransfer.files?.length) return
                      e.preventDefault()
                      e.stopPropagation()
                      setDragOverIdx(null)
                      if(dragPieceIdx!==null && dragPieceIdx!==i) {
                        movePartOrder(dragPieceIdx,i)
                      }
                      setDragPieceIdx(null)
                    }}
                    onClick={()=>select(selected===part.id?'':part.id)}
                    className={
                      'sk-part-card'+
                      (selected===part.id?' sk-part-selected':'')+
                      (dragOverIdx===i?' sk-target':'')+
                      (dragPieceIdx===i?' sk-moving':'')
                    }
                  >
                    <span className="sk-part-idx">#{i+1}</span>
                    <div className="sk-part-thumb">
                      <PiecePreview image={part.image}/>
                    </div>
                    <div className="sk-part-info">
                      <span className="sk-name" title={part.name}>{part.name}</span>
                      <small>{part.image.width}×{part.image.height}px</small>
                    </div>
                    <div className="sk-part-actions" onClick={e=>e.stopPropagation()}>
                      <label className="sk-mini-btn" title="Thay ảnh mảnh này">
                        <Upload size={12}/>
                        <input type="file" hidden accept="image/*" onChange={e=>{
                          const f=e.target.files?.[0]
                          e.target.value=''
                          if(f) upload('replace',f,part.id)
                        }}/>
                      </label>
                      <button type="button" className="sk-mini-btn" title="Đưa lên" disabled={!i} onClick={()=>movePartOrder(i,i-1)}><ChevronUp size={12}/></button>
                      <button type="button" className="sk-mini-btn" title="Đưa xuống" disabled={i===parts.length-1} onClick={()=>movePartOrder(i,i+1)}><ChevronDown size={12}/></button>
                      <button type="button" className="sk-mini-btn sk-mini-del" title="Xóa mảnh" onClick={()=>removePiece(part.id)}><Trash2 size={12}/></button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sk-pieces-empty">Kéo thả các mảnh PNG/WebP nền trong suốt vào đây.</p>
            )}
          </div>
          <p>Mảnh PNG hoặc WebP nền trong suốt, giữ nguyên vị trí và kích thước {art&&!project.sample?art.width+' × '+art.height+' px':'của ảnh đầy đủ'}. Kéo thả ảnh vào vùng Các mảnh để thêm mới, hoặc kéo thả thẻ mảnh để đổi thứ tự xuất hiện.</p>
        </section>
        {warning && <p role="alert">{warning}</p>}
        <section>
          <h3>Điểm kẹp</h3>
          {selected ? <>
            <p className="sk-name">{raw.find(p=>p.id===selected)?.name}</p>
            <p>Bấm lên mảnh đang chọn để đặt đầu nhíp.</p>
            <div className="sk-row">
              <UploadButton onFile={f=>upload('replace',f)}>Thay mảnh</UploadButton>
              <button onClick={removePiece}><Trash2 size={14}/>Bỏ mảnh</button>
            </div>
          </> : <p>Chọn mảnh trong danh sách để chỉnh điểm kẹp hoặc thay riêng mảnh đó.</p>}
        <Slider label="Thu phóng" value={zoom*100} min={100} max={350} onChange={v=>setZoom(v/100)}/>
        </section>
      </>}
      {tab==='Khi quay' && <>
        <h3>Chế độ chơi</h3>
        <div className="sk-row">
          <button type="button" onClick={()=>configure({auto:true,hand:'cartoon',handSize:76,tilt:18,angle:0,seconds:2,mistakes:Math.min(2,parts.length),pause:650,enableBluePanel:true})}>Ghép giấy như video</button>
          <button aria-pressed={!s.auto} onClick={()=>configure({auto:false})}>Thủ công</button>
          <button aria-pressed={s.auto} onClick={()=>configure({auto:true})}>Tự diễn</button>
        </div>
        {s.auto && <>
          {slider('Giây / mảnh','seconds',1,8)}
          {slider('Lần thử sai','mistakes',0,parts.length)}
          {slider('Dừng (ms)','pause',0,2000)}
          {check('loop','Tự lặp lại sau khi ghép xong')}
          <p>{s.tray?.show===false?'Tay đưa mảnh ghép từ mép phải vào.':'Nhíp gắp trực tiếp từ 3 ảnh phía trên.'}</p>
          <p>Nhấn Space để tạm dừng hoặc tiếp tục. R để chạy lại.</p>
        </>}
        <button type="button" disabled={!ready} onClick={fitShorts}>Căn vừa khung Shorts</button>
        <h3>Tay và nhíp</h3>
        <select value={s.hand} onChange={e=>configure({hand:e.target.value})}>
          <option value="cartoon">Tay 2D và nhíp mở / kẹp</option>
          <option value="finger">Ngón trỏ 2D đẩy</option>
          <option value="real">Bàn tay thật và nhíp</option><option value="tool">Chỉ nhíp</option>
          {custom && <option value="custom">Ảnh tay riêng</option>}<option value="off">Ẩn tay</option>
        </select>
        <UploadButton onFile={f=>upload('custom',f)}>Tải ảnh tay riêng</UploadButton>
        {slider('Cỡ tay (%)','handSize',30,180)}
        {slider('Góc tay (°)','tilt',-180,180)}
        {s.hand==='custom' && <>{slider('Đầu nhíp X (%)','tipX',0,100)}{slider('Đầu nhíp Y (%)','tipY',0,100)}</>}
        <h3>Đặt mảnh</h3>
        {slider('Góc ban đầu','angle',-180,180)}
        {!s.auto && <>
          {slider('Hút gần (px)','snap',0,200)}
          {slider('Sai số góc (°)','tolerance',0,180)}
          {check('edge','Space lấy mảnh từ mép phải')}
        </>}
        {slider('Hiện khung (%)','opacity',0,100)}
        {check('paper','Tờ giấy trắng trên nền sân khấu')}
        {check('paperSound','Tiếng gắp và đặt giấy')}
        {check('sound','Âm báo khi ghép đúng')}
      </>}
      {busy && <p role='status'>Đang đọc ảnh…</p>}
      {message && <p role="alert">{message}</p>}
      <section>
        <h3>Bộ ghép</h3>
        <div className="sk-row">
          <button disabled={!ready} onClick={()=>saveProject(project)}><Download size={14}/>Lưu bộ</button>
          <UploadButton accept=".json" onFile={f=>upload('project',f)}>Mở bộ</UploadButton>
          <button onClick={()=>{setProject(example());setTab('Tải ảnh');clear();setZoom(1);setMix(100)}}>Mẫu</button>
        </div>
        <p>Lưu bộ thành tệp JSON để mở lại cùng ảnh và thứ tự gắp.</p>
      </section>
    </aside>}
    <div className="sk-view">
      <div
        ref={boardRef}
        className="sk-board"
        style={!live?{height:(tab==='Tải ảnh'?zoom:1)*100+'%'}:{}}
      >
        <StageBackgroundOverlay/>
        <canvas ref={canvas} width="1080" height="1920" aria-label="Sân khấu ghép hình"
          onPointerDown={live?undefined:press}/>
        {!live && editingTarget && (() => {
          let boxStyle = null
          if(editingTarget==='tray' && s.tray?.show!==false && parts.length) {
            const slots=getTraySlots(parts,s)
            if(slots.length) {
              const minX=slots[0].cx-slots[0].w/2
              const maxX=slots[slots.length-1].cx+slots[slots.length-1].w/2
              const topY=slots[0].cy-slots[0].h/2
              boxStyle={
                left:(minX/1080)*100+'%',
                top:(topY/1920)*100+'%',
                width:((maxX-minX)/1080)*100+'%',
                height:(slots[0].h/1920)*100+'%'
              }
            }
          } else if(editingTarget==='bluePanel' && s.enableBluePanel) {
            const bp=s.bluePanel||defaultBluePanel
            boxStyle={
              left:((270-(bp.width??410)/2+(bp.x??0))/540)*100+'%',
              top:((480-(bp.height??575)/2+(bp.y??120))/960)*100+'%',
              width:((bp.width??410)/540)*100+'%',
              height:((bp.height??575)/960)*100+'%'
            }
          } else if(editingTarget==='both' && (bones || art)) {
            const boxes=[]
            if(bones) {
              const l=layout(bones,s.frame)
              boxes.push({x:l.x,y:l.y,w:bones.width*l.scale,h:bones.height*l.scale})
            }
            if(art) {
              const l=layout(art,s.art)
              boxes.push({x:l.x,y:l.y,w:art.width*l.scale,h:art.height*l.scale})
            }
            const minX=Math.min(...boxes.map(b=>b.x)), minY=Math.min(...boxes.map(b=>b.y))
            const maxX=Math.max(...boxes.map(b=>b.x+b.w)), maxY=Math.max(...boxes.map(b=>b.y+b.h))
            boxStyle={
              left:(minX/1080)*100+'%',
              top:(minY/1920)*100+'%',
              width:((maxX-minX)/1080)*100+'%',
              height:((maxY-minY)/1920)*100+'%'
            }
          } else if((editingTarget==='frame' && bones) || (editingTarget==='art' && art)) {
            const img=editingTarget==='frame'?bones:art
            const cfg=s[editingTarget]
            const l=layout(img,cfg)
            boxStyle={
              left:(l.x/1080)*100+'%',
              top:(l.y/1920)*100+'%',
              width:((img.width*l.scale)/1080)*100+'%',
              height:((img.height*l.scale)/1920)*100+'%'
            }
          }
          if(!boxStyle) return null

          const startOverlayDrag=(e,isResize)=>{
            e.preventDefault()
            e.stopPropagation()
            const rect=boardRef.current?.getBoundingClientRect()
            if(!rect) return
            const startX=e.clientX, startY=e.clientY
            const target=editingTarget
            if(target==='tray') {
              const init={...(s.tray||defaultTray)}
              const onMove=ev=>{
                const dx=(ev.clientX-startX)*(1080/rect.width)
                const dy=(ev.clientY-startY)*(1920/rect.height)
                if(isResize) {
                  configure({tray:{...init,size:Math.max(80,Math.min(280,Math.round(init.size+Math.max(dx,dy))))}})
                } else {
                  configure({tray:{...init,y:Math.max(40,Math.min(700,Math.round(init.y+dy)))}})
                }
              }
              const onUp=()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp)}
              window.addEventListener('pointermove',onMove)
              window.addEventListener('pointerup',onUp)
            } else if(target==='bluePanel') {
              const init={...(s.bluePanel||defaultBluePanel)}
              const onMove=ev=>{
                const dx=(ev.clientX-startX)*(540/rect.width)
                const dy=(ev.clientY-startY)*(960/rect.height)
                if(isResize) {
                  configure({bluePanel:{
                    ...init,
                    width:Math.max(20,Math.min(540,Math.round(init.width+2*dx))),
                    height:Math.max(20,Math.min(960,Math.round(init.height+2*dy)))
                  }})
                } else if(target==='both') {
              const initFrame={...s.frame}, initArt={...s.art}
              const boxes=[]
              if(bones) { const l=layout(bones,initFrame); boxes.push({x:l.x,y:l.y,w:bones.width*l.scale,h:bones.height*l.scale}) }
              if(art) { const l=layout(art,initArt); boxes.push({x:l.x,y:l.y,w:art.width*l.scale,h:art.height*l.scale}) }
              const minX=Math.min(...boxes.map(b=>b.x)), minY=Math.min(...boxes.map(b=>b.y))
              const maxX=Math.max(...boxes.map(b=>b.x+b.w)), maxY=Math.max(...boxes.map(b=>b.y+b.h))
              const bw=maxX-minX, bh=maxY-minY
              const gcx=minX+bw/2, gcy=minY+bh/2
              const onMove=ev=>{
                const dx=(ev.clientX-startX)*(1080/rect.width)
                const dy=(ev.clientY-startY)*(1920/rect.height)
                if(isResize) {
                  const factor=1+2*(dx*bw+dy*bh)/Math.max(1,bw*bw+bh*bh)
                  const scaleGroup=init=>({
                    size:Math.max(10,Math.min(220,Math.round(init.size*factor))),
                    x:Math.max(-540,Math.min(540,Math.round(gcx-540+(init.x+540-gcx)*factor))),
                    y:Math.max(-960,Math.min(960,Math.round(gcy-960+(init.y+960-gcy)*factor)))
                  })
                  configure({frame:scaleGroup(initFrame),art:scaleGroup(initArt)})
                } else {
                  configure({
                    frame:{
                      ...initFrame,
                      x:Math.max(-540,Math.min(540,Math.round(initFrame.x+dx))),
                      y:Math.max(-960,Math.min(960,Math.round(initFrame.y+dy)))
                    },
                    art:{
                      ...initArt,
                      x:Math.max(-540,Math.min(540,Math.round(initArt.x+dx))),
                      y:Math.max(-960,Math.min(960,Math.round(initArt.y+dy)))
                    }
                  })
                }
              }
              const onUp=()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp)}
              window.addEventListener('pointermove',onMove)
              window.addEventListener('pointerup',onUp)
            } else {
                  configure({bluePanel:{
                    ...init,
                    x:Math.max(-270,Math.min(270,Math.round(init.x+dx))),
                    y:Math.max(-480,Math.min(480,Math.round(init.y+dy)))
                  }})
                }
              }
              const onUp=()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp)}
              window.addEventListener('pointermove',onMove)
              window.addEventListener('pointerup',onUp)
            } else if(target==='both') {
              const initFrame={...s.frame}, initArt={...s.art}
              const boxes=[]
              if(bones) { const l=layout(bones,initFrame); boxes.push({x:l.x,y:l.y,w:bones.width*l.scale,h:bones.height*l.scale}) }
              if(art) { const l=layout(art,initArt); boxes.push({x:l.x,y:l.y,w:art.width*l.scale,h:art.height*l.scale}) }
              const minX=Math.min(...boxes.map(b=>b.x)), minY=Math.min(...boxes.map(b=>b.y))
              const maxX=Math.max(...boxes.map(b=>b.x+b.w)), maxY=Math.max(...boxes.map(b=>b.y+b.h))
              const bw=maxX-minX, bh=maxY-minY
              const gcx=minX+bw/2, gcy=minY+bh/2
              const onMove=ev=>{
                const dx=(ev.clientX-startX)*(1080/rect.width)
                const dy=(ev.clientY-startY)*(1920/rect.height)
                if(isResize) {
                  const factor=1+2*(dx*bw+dy*bh)/Math.max(1,bw*bw+bh*bh)
                  const scaleGroup=init=>({
                    size:Math.max(10,Math.min(220,Math.round(init.size*factor))),
                    x:Math.max(-540,Math.min(540,Math.round(gcx-540+(init.x+540-gcx)*factor))),
                    y:Math.max(-960,Math.min(960,Math.round(gcy-960+(init.y+960-gcy)*factor)))
                  })
                  configure({frame:scaleGroup(initFrame),art:scaleGroup(initArt)})
                } else {
                  configure({
                    frame:{
                      ...initFrame,
                      x:Math.max(-540,Math.min(540,Math.round(initFrame.x+dx))),
                      y:Math.max(-960,Math.min(960,Math.round(initFrame.y+dy)))
                    },
                    art:{
                      ...initArt,
                      x:Math.max(-540,Math.min(540,Math.round(initArt.x+dx))),
                      y:Math.max(-960,Math.min(960,Math.round(initArt.y+dy)))
                    }
                  })
                }
              }
              const onUp=()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp)}
              window.addEventListener('pointermove',onMove)
              window.addEventListener('pointerup',onUp)
            } else {
              const img=target==='frame'?bones:art
              const init={...s[target]}
              const l=layout(img,init)
              const bw=img.width*l.scale, bh=img.height*l.scale
              const onMove=ev=>{
                const dx=(ev.clientX-startX)*(1080/rect.width)
                const dy=(ev.clientY-startY)*(1920/rect.height)
                if(isResize) {
                  const factor=1+2*(dx*bw+dy*bh)/Math.max(1,bw*bw+bh*bh)
                  configure({[target]:{...init,size:Math.max(10,Math.min(220,Math.round(init.size*factor)))}})
                } else if(target==='both') {
              const initFrame={...s.frame}, initArt={...s.art}
              const boxes=[]
              if(bones) { const l=layout(bones,initFrame); boxes.push({x:l.x,y:l.y,w:bones.width*l.scale,h:bones.height*l.scale}) }
              if(art) { const l=layout(art,initArt); boxes.push({x:l.x,y:l.y,w:art.width*l.scale,h:art.height*l.scale}) }
              const minX=Math.min(...boxes.map(b=>b.x)), minY=Math.min(...boxes.map(b=>b.y))
              const maxX=Math.max(...boxes.map(b=>b.x+b.w)), maxY=Math.max(...boxes.map(b=>b.y+b.h))
              const bw=maxX-minX, bh=maxY-minY
              const gcx=minX+bw/2, gcy=minY+bh/2
              const onMove=ev=>{
                const dx=(ev.clientX-startX)*(1080/rect.width)
                const dy=(ev.clientY-startY)*(1920/rect.height)
                if(isResize) {
                  const factor=1+2*(dx*bw+dy*bh)/Math.max(1,bw*bw+bh*bh)
                  const scaleGroup=init=>({
                    size:Math.max(10,Math.min(220,Math.round(init.size*factor))),
                    x:Math.max(-540,Math.min(540,Math.round(gcx-540+(init.x+540-gcx)*factor))),
                    y:Math.max(-960,Math.min(960,Math.round(gcy-960+(init.y+960-gcy)*factor)))
                  })
                  configure({frame:scaleGroup(initFrame),art:scaleGroup(initArt)})
                } else {
                  configure({
                    frame:{
                      ...initFrame,
                      x:Math.max(-540,Math.min(540,Math.round(initFrame.x+dx))),
                      y:Math.max(-960,Math.min(960,Math.round(initFrame.y+dy)))
                    },
                    art:{
                      ...initArt,
                      x:Math.max(-540,Math.min(540,Math.round(initArt.x+dx))),
                      y:Math.max(-960,Math.min(960,Math.round(initArt.y+dy)))
                    }
                  })
                }
              }
              const onUp=()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp)}
              window.addEventListener('pointermove',onMove)
              window.addEventListener('pointerup',onUp)
            } else {
                  configure({[target]:{
                    ...init,
                    x:Math.max(-540,Math.min(540,Math.round(init.x+dx))),
                    y:Math.max(-960,Math.min(960,Math.round(init.y+dy)))
                  }})
                }
              }
              const onUp=()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerup',onUp)}
              window.addEventListener('pointermove',onMove)
              window.addEventListener('pointerup',onUp)
            }
          }

          return (
            <>
              <div className="sk-edit-box" style={boxStyle} onPointerDown={e=>startOverlayDrag(e,false)}>
                <span className="sk-resize-handle" onPointerDown={e=>startOverlayDrag(e,true)}>↘</span>
              </div>
              <div className="sk-edit-bar">
                <span>
                  {editingTarget==='both'
                    ? 'Đang kéo cả Khung & Ảnh màu · Kéo góc ↘ để đổi cỡ'
                    : editingTarget==='bluePanel'
                      ? 'Đang kéo Nền sau nhân vật · Kéo góc ↘ để đổi cỡ'
                      : 'Kéo để di chuyển · Kéo góc ↘ để đổi cỡ'}
                </span>
                <button type="button" onClick={()=>setEditingTarget('')}>Xong</button>
              </div>
            </>
          )
        })()}
      </div>
    </div>
    {!live && <aside className="sk-list">
      <button disabled={!ready} className="sk-start" onClick={()=>setIs916Mode(true)}><Play size={16}/> Chạy thử · 9:16</button>
      <button disabled={!ready} onClick={fullscreen}>Quay toàn màn hình</button>
      <PieceOrder parts={parts} raw={raw} selected={selected} onChange={ids=>change({order:ids})}
        onSelect={id=>{setTab('Tải ảnh');setMix(100);tell('');select(id)}}/>
      <section><h3>Điều khiển khi quay</h3>
        {Object.entries({'Space':'Lấy mảnh tiếp','1–9':'Gắp theo số','Chuột trái':'Gắp / thả','Chuột phải':'Đặt thử tự do','Lăn / Q E':'Xoay mảnh','0':'Đặt thẳng','Enter':'Ghép chính xác','Z':'Hoàn tác','H':'Ẩn / hiện tay','R':'Chơi lại','Esc':'Trở về'}).map(([k,v])=>
          <div className="sk-key" key={k}><kbd>{k}</kbd>{v}</div>)}
      </section>
    </aside>}
  </div>
}
