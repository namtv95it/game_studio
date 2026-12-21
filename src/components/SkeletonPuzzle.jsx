import { useEffect, useMemo, useRef, useState } from 'react'
import { Images, Trash2, Play, Upload, Download, ChevronUp, ChevronDown, GripVertical, ListOrdered } from 'lucide-react'
import { StageBackgroundOverlay } from '../context/StageBackgroundContext'
import { demo, demoCuts, initialParts, loadArt, surface } from './skeletonArt'
import { background, drawGrip, layout, play, point } from './skeletonPlay'
import './SkeletonPuzzle.css'

const origin={x:0,y:0,size:100}
const defaults={
  frame:origin,art:origin,opacity:100,hand:'real',handSize:100,tilt:-18,
  tipX:0,tipY:50,angle:0,snap:55,tolerance:15,edge:true,paper:true,sound:false,
  auto:false,seconds:3,mistakes:2,pause:450
}
import {groupFiles,loadPiece,checkSize,checkCoverage,playOrder} from './skeletonUploads'
const blank=surface(1,1)
function example() {
  const art=demo(false)
  const prepared=initialParts(art,demoCuts).map((p,i)=>({...p,w:art.width,h:art.height,name:'Robot '+(i<3?1:2)+' · '+['Chân','Thân','Đầu'][i%3]}))
  return {sample:true,bones:demo(true),art,custom:null,prepared,order:playOrder(prepared),grips:{},settings:defaults}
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
  return {...data,settings:{...defaults,...data.settings}}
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
  const canvas=useRef(null)
  const root=useRef(null)
  const parts=useMemo(()=>{
    const list=raw.map(p=>({...p,grip:grips[p.id]||p.grip}))
    return order.length?list.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)):list
  },[raw,grips,order])
  const change=patch=>setProject(prev=>({...prev,...patch}))
  const configure=patch=>setProject(prev=>({...prev,settings:{...prev.settings,...patch}}))
  const clear=()=>{select('');tell('')}
  async function upload(key,file) {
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
          next.prepared=raw.map(p=>p.id===selected?{...part,id:selected}:p)
          next.grips={...grips}
          delete next.grips[selected]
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
  function removePiece() {
    const remaining=raw.filter(p=>p.id!==selected)
    const nextGrips={...grips}
    delete nextGrips[selected]
    change({sample:false,prepared:remaining,order:order.filter(id=>id!==selected),grips:nextGrips})
    clear()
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
      const stop=play(canvas.current,art,bones,parts,s,s.hand==='custom'?custom:null,leave)
      return ()=>{
        document.removeEventListener('fullscreenchange',onFullscreen)
        stop()
      }
    }
    const ctx=canvas.current.getContext('2d')
    background(ctx,bones||blank,s)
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
    if(tab==='Khi quay' && s.hand!=='off') drawGrip(ctx,{x:450,y:1020},s,s.hand==='custom'?custom:null)
  },[art,bones,parts,custom,s,live,setIs916Mode,tab,mix,selected,ready,reference])

  function slider(label,key,min,max,group) {
    const obj=group?s[group]:s
    return <Slider label={label} min={min} max={max} value={obj[key]}
      onChange={value=>configure(group?{[group]:{...obj,[key]:value}}:{[key]:value})}/>
  }
  function check(key,label) {
    return <label className="sk-check"><input type="checkbox" checked={s[key]} onChange={()=>configure({[key]:!s[key]})}/>{label}</label>
  }
  return <div ref={root} className={'sk-root '+(live?'sk-live':'')}>
    {!live && <aside>
      <header><Images size={19}/> Ghép hình khung xương</header>
      <nav>{['Tải ảnh','Căn ảnh','Khi quay'].map(t=><button key={t} aria-pressed={tab===t}
        onClick={()=>{clear();setTab(t);setMix(t==='Căn ảnh'?50:100)}}>{t}</button>)}</nav>
      {tab==='Căn ảnh' && <>
        <p>Chồng hai ảnh cùng tư thế. Dùng PNG nền trong suốt để thấy rõ khung bên dưới.</p>
        <Slider label="Hiện ảnh màu" value={mix} min={0} max={100} onChange={setMix}/>
        {['frame','art'].map(group=><section key={group}>
          <h3>{group==='frame'?'01 / Khung xương':'02 / Ảnh màu'}
            <button onClick={()=>configure({[group]:origin})}>Đặt lại</button></h3>
          {slider('Kích cỡ (%)','size',10,220,group)}
          {slider('Trái / phải','x',-540,540,group)}
          {slider('Trên / dưới','y',-960,960,group)}
        </section>)}
      </>}
      {tab==='Tải ảnh' && <>
        <div className="sk-batch" onDragOver={e=>e.preventDefault()} onDrop={e=>{
          e.preventDefault()
          upload('batch',Array.from(e.dataTransfer.files))
        }}>
          <UploadButton multiple onFile={files=>upload('batch',files)}>Tải cả bộ ảnh</UploadButton>
          <p>Kéo thả hoặc chọn nhiều ảnh cùng lúc. 01 là khung, 02 là ảnh đầy đủ, từ 03 là các mảnh. Bỏ qua ảnh tổng hợp có tên “tong-hop”.</p>
        </div>
        {project.sample && <p>Đang xem bộ mẫu. Tải ảnh đầu tiên để bắt đầu bộ mới.</p>}
        <section>
          <h3>Tải từng phần</h3>
          {['bones','art'].map((key,i)=><div className="sk-file" key={key}>
            <UploadButton onFile={f=>upload(key,f)}>{i?'02 · Ảnh đầy đủ':'01 · Khung xương'}</UploadButton>
            <span title={project[key+'Name']}>{project[key]?(project[key+'Name']||'Đã có'):'Chưa có'}</span>
          </div>)}
          <div className="sk-row">
            <UploadButton multiple onFile={files=>upload('pieces',files)}>{raw.length&&!project.sample?'Thay các mảnh':'03+ · Tải các mảnh'}</UploadButton>
            {raw.length>0&&!project.sample&&<UploadButton multiple onFile={files=>upload('append',files)}>Thêm mảnh</UploadButton>}
          </div>
          <p>Mảnh PNG hoặc WebP nền trong suốt, giữ nguyên vị trí và kích thước {art&&!project.sample?art.width+' × '+art.height+' px':'của ảnh đầy đủ'}. Mỗi nhân vật theo thứ tự chân, thân, đầu.</p>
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
          <button aria-pressed={!s.auto} onClick={()=>configure({auto:false})}>Thủ công</button>
          <button aria-pressed={s.auto} onClick={()=>configure({auto:true})}>Tự diễn</button>
        </div>
        {s.auto && <>
          {slider('Giây / mảnh','seconds',1,8)}
          {slider('Lần thử sai','mistakes',0,parts.length)}
          {slider('Dừng (ms)','pause',0,2000)}
          <p>Nhấn Space để tạm dừng hoặc tiếp tục. R để chạy lại.</p>
        </>}
        <h3>Tay và nhíp</h3>
        <select value={s.hand} onChange={e=>configure({hand:e.target.value})}>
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
      <div className="sk-board" style={!live?{height:(tab==='Tải ảnh'?zoom:1)*100+'%'}:{}}>
        <StageBackgroundOverlay/>
        <canvas ref={canvas} width="1080" height="1920" aria-label="Sân khấu ghép hình"
          onPointerDown={live?undefined:press}/>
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
