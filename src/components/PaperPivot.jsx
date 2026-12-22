import {useState,useEffect,useRef} from 'react'
import {RotateCw,Play,Square,Upload} from 'lucide-react'
import {StageBackgroundOverlay} from '../context/StageBackgroundContext'
import {surface,loadArt} from './skeletonArt'
import {point} from './skeletonPlay'
import {initial,slots,mountPivot} from './pivotMotion'
import desk from '../assets/pivot-desk.webp'
import fox from '../assets/pivot-fox.webp'
import './SkeletonPuzzle.css'

const names={base:'Phần cố định',body:'Phần xoay',pin:'Chốt xoay',grip:'Điểm kẹp',left:'Trái',middle:'Giữa',right:'Phải'}
async function image(url) {
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}
async function sample() {
  const [sheet,table]=await Promise.all([image(fox),image(desk)])
  function crop(x,y,w,h) {
    const canvas=surface(w,h)
    canvas.getContext('2d').drawImage(sheet,x,y,w,h,0,0,w,h)
    return canvas
  }
  return {base:crop(0,733,1254,521),body:crop(297,0,660,690),desk:table}
}

function Range({label,value,min,max,onChange}) {
  const props={min,max,value,'aria-label':label,onChange:e=>onChange(Math.max(min,Math.min(max,+e.target.value)))}
  return <div className="sk-slider">{label}<input type="range" {...props}/><input type="number" {...props}/></div>
}

export default function PaperPivot({is916Mode:live,setIs916Mode}) {
  const [s,set]=useState(initial)
  const [images,update]=useState({})
  const [selected,select]=useState('body')
  const [arrangingCards,setArrangingCards]=useState(false)
  const [previewing,setPreviewing]=useState(false)
  const [error,tell]=useState('')
  const canvas=useRef(null)
  const drag=useRef(null)
  const playing=live||previewing
  const layer=s[selected]
  const patch=p=>set(old=>({...old,...p}))
  const change=p=>set(old=>({...old,[selected]:{...old[selected],...p}}))
  useEffect(()=>{
    if(live) setPreviewing(false)
    if(live||previewing) setArrangingCards(false)
  },[live,previewing])
  useEffect(()=>{
    let active=true
    sample().then(data=>{if(active) update(old=>({...data,...old}))})
      .catch(()=>{if(active) tell('Không tải được ảnh mẫu. Hãy chọn ảnh của bạn.')})
    return ()=>{active=false}
  },[])
  const previewAngle=!playing&&!arrangingCards&&slots.includes(selected)?(layer.bodyAngle??(slots.indexOf(selected)-1)*s.swing):0
  useEffect(()=>mountPivot(canvas.current,s,images,playing,()=>{setPreviewing(false);if(live) setIs916Mode(false)},live,previewAngle),[s,images,playing,live,setIs916Mode,previewAngle])
  useEffect(()=>{
    if(playing) return
    const onKeyDown=(e)=>{
      if(e.ctrlKey||e.metaKey||e.altKey||e.target?.isContentEditable) return
      if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)) return
      const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
      const d=dirs[e.key]
      if(!d) return
      e.preventDefault()
      const step=e.shiftKey?10:2
      set(old=>{
        const cur=old[selected]
        if(!cur) return old
        return {
          ...old,
          [selected]:{
            ...cur,
            x:Math.max(0,Math.min(1080,cur.x+d[0]*step)),
            y:Math.max(0,Math.min(1920,cur.y+d[1]*step))
          }
        }
      })
    }
    window.addEventListener('keydown',onKeyDown)
    return ()=>window.removeEventListener('keydown',onKeyDown)
  },[playing,selected])
  function upload(key,label) {
    return <label className="sk-upload"><Upload size={14}/>{label}
      <input hidden type="file" accept="image/*" onChange={async e=>{
        const file=e.target.files[0]
        e.target.value=''
        if(!file) return
        try {
          const img=await loadArt(file)
          update(old=>({...old,[key]:img}))
          if(key==='desk') patch({desk:true})
          else if(key==='custom') patch({hand:'custom'})
          else select(key)
          tell('')
        } catch {tell('Không đọc được ảnh. Hãy thử PNG hoặc WebP.')}
      }}/>
    </label>
  }
  function startCardDrag(e,key,mode='move') {
    if(playing || e.button!==0) return
    if(document.activeElement instanceof HTMLElement) document.activeElement.blur()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    select(key)
    const p=point(canvas.current,e,false)
    const cur=s[key]
    drag.current={
      id:e.pointerId,
      key,
      mode,
      x:cur.x-p.x,
      y:cur.y-p.y,
      startX:p.x,
      startY:p.y,
      startW:cur.w,
      startPointerAngle:Math.atan2(p.y-cur.y,p.x-cur.x)*180/Math.PI,
      startCardAngle:cur.angle
    }
  }
  function moveCardDrag(e) {
    if(playing || drag.current?.id!==e.pointerId) return
    const p=point(canvas.current,e,false)
    const {key,mode}=drag.current
    if(mode==='resize') {
      const delta=Math.max(p.x-drag.current.startX,p.y-drag.current.startY)
      const w=Math.round(Math.max(40,Math.min(1800,drag.current.startW+delta*2)))
      set(old=>({...old,[key]:{...old[key],w}}))
    } else if(mode==='rotate') {
      const cur=s[key]
      const a=Math.atan2(p.y-cur.y,p.x-cur.x)*180/Math.PI
      const delta=((a-drag.current.startPointerAngle+540)%360)-180
      const angle=Math.round(((drag.current.startCardAngle+delta+540)%360)-180)
      set(old=>({...old,[key]:{...old[key],angle}}))
    } else {
      set(old=>({...old,[key]:{...old[key],x:Math.round(Math.max(0,Math.min(1080,p.x+drag.current.x))),y:Math.round(Math.max(0,Math.min(1920,p.y+drag.current.y)))}}))
    }
  }
  function press(e) {
    if(playing || e.button!==0) return
    if(document.activeElement instanceof HTMLElement) document.activeElement.blur()
    canvas.current.setPointerCapture(e.pointerId)
    const p=point(canvas.current,e,false)
    const direct=selected==='pin'||selected==='grip'
    drag.current={id:e.pointerId,x:direct?0:layer.x-p.x,y:direct?0:layer.y-p.y}
    move(e)
  }
  function move(e) {
    if(playing || drag.current?.id!==e.pointerId) return
    const p=point(canvas.current,e,false)
    change({x:Math.round(Math.max(0,Math.min(1080,p.x+drag.current.x))),y:Math.round(Math.max(0,Math.min(1920,p.y+drag.current.y)))})
  }
  const check=(key,label)=><label className="sk-check"><input type="checkbox" checked={s[key]} onChange={()=>patch({[key]:!s[key]})}/>{label}</label>
  const choices=keys=>keys.map(key=><button key={key} aria-pressed={selected===key} onClick={()=>select(key)}>{names[key]}</button>)
  const control=(label,key,min,max)=><Range label={label} min={min} max={max} value={layer[key]} onChange={v=>change({[key]:v})}/>
  return <div className={'sk-root '+(live?'sk-live':'')}>
    {!live && <aside>
      <div className="sk-header"><div className="sk-header-icon"><RotateCw size={18}/></div>
        <div className="sk-header-text"><h2>Xoay giấy chọn đáp án</h2><p>Nhân vật giấy · Khung dọc 9:16</p></div>
      </div>
      <section>
        <h3>01 / Nhân vật</h3>
        <div className="sk-row">{upload('base','Ảnh cố định')}{upload('body','Ảnh xoay')}</div>
        <p>Dùng hai PNG trong suốt. Chọn lớp rồi kéo trên ảnh để căn vị trí. Bấm vào eo để đặt chốt, vào tay áo để đặt nhíp sau khi chọn công cụ tương ứng.</p>
        <div className="sk-row">{choices(['base','body'])}</div>
        <div className="sk-row">{choices(['pin','grip'])}</div>
      </section>
      <section>
        <h3>02 / Ba lựa chọn</h3>
        <nav>
          {slots.map((key,i)=>(
            <button key={key} aria-pressed={selected===key} onClick={()=>select(key)}>
              {names[key]}{s.correct===i?' ✓':''}
            </button>
          ))}
        </nav>
        <button
          type="button"
          aria-pressed={arrangingCards}
          onClick={()=>{
            setArrangingCards(v=>!v)
            if(!slots.includes(selected)) select('left')
          }}
        >
          {arrangingCards?'✓ Xong sắp xếp 3 đáp án':'✋ Kéo thả sắp xếp 3 đáp án'}
        </button>
        {check('cards','Hiện ba thẻ phía sau nhân vật')}
        {slots.includes(selected) && <>
          <label className="sk-check">
            <input
              type="radio"
              name="pivot-correct-choice"
              checked={s.correct===slots.indexOf(selected)}
              onChange={()=>patch({correct:slots.indexOf(selected)})}
            />
            Chọn {names[selected].toLowerCase()} làm đáp án đúng (1/3)
          </label>
          {upload(selected,'Tải ảnh thay thẻ '+names[selected].toLowerCase())}
          {images[selected]?<button onClick={()=>update({...images,[selected]:null})}>Dùng lại thẻ chữ</button>:
          <label className="sk-row">Chữ trên thẻ<input className="bg-slate-800 rounded-lg text-center py-2 w-16" maxLength={5} value={layer.text} onChange={e=>change({text:e.target.value})}/></label>}
          {control('Góc thẻ (°)','angle',-180,180)}
          {control('Góc ảnh xoay (°)','bodyAngle',-180,180)}
          {control('Tọa độ X','x',0,1080)}
          {control('Tọa độ Y','y',0,1920)}
          {control('Kích thước','w',40,1800)}
          <button type="button" onClick={()=>change({x:initial[selected].x,y:initial[selected].y,w:initial[selected].w,angle:initial[selected].angle,bodyAngle:initial[selected].bodyAngle})}>
            Đặt lại vị trí {names[selected].toLowerCase()}
          </button>
        </>}
      </section>
      {!slots.includes(selected) && <section>
        <h3>03 / {names[selected]}<button onClick={()=>change({x:initial[selected].x,y:initial[selected].y,...(layer.w?{w:initial[selected].w}:{})})}>Đặt lại vị trí</button></h3>
        {control('Tọa độ X','x',0,1080)}
        {control('Tọa độ Y','y',0,1920)}
        {layer.w && control('Kích thước','w',40,1800)}
      </section>}
      <section>
        <h3>04 / Mặt bàn</h3>
        {upload('desk','Tải ảnh nền')}
        {check('desk','Dùng mặt bàn thay nền sân khấu')}
        {error && <p role="alert">{error}</p>}
      </section>
    </aside>}
    <div className="sk-view" style={live?undefined:{containerType:'size',display:'grid',placeItems:'center'}}>
      <div className="sk-board" style={live?undefined:{width:'min(100cqw, 56.25cqh)'}}>
        {!s.desk && <StageBackgroundOverlay/>}
        <canvas ref={canvas} width="1080" height="1920" aria-label="Sân khấu xoay giấy"
          onPointerDown={press} onPointerMove={move} onLostPointerCapture={()=>{drag.current=null}}/>
        {!playing && arrangingCards && slots.map((key,i)=>{
          const cardItem=s[key]
          const isSel=selected===key
          const img=images[key]
          const ratio=img?img.height/img.width:1
          const boxW=cardItem.w
          const boxH=img?Math.round(boxW*(ratio>1?1:ratio)):Math.round(boxW*216/220)
          const drawW=img&&ratio>1?Math.round(boxW/ratio):boxW
          return (
            <div
              key={key}
              onPointerDown={e=>startCardDrag(e,key,'move')}
              onPointerMove={moveCardDrag}
              onLostPointerCapture={()=>{drag.current=null}}
              className={`absolute z-30 cursor-move touch-none select-none rounded-lg border-2 border-dashed transition-colors ${
                isSel?'border-amber-400 bg-amber-400/15':'border-sky-400/80 bg-sky-400/10 hover:border-amber-300'
              }`}
              style={{
                left:cardItem.x/10.8+'%',
                top:cardItem.y/19.2+'%',
                width:drawW/10.8+'%',
                height:boxH/19.2+'%',
                transform:`translate(-50%,-50%) rotate(${cardItem.angle}deg)`
              }}
            >
              <span className={`absolute -top-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shadow ${
                isSel?'bg-amber-400 text-slate-950':'bg-slate-900/90 text-sky-200 border border-sky-400/50'
              }`}>
                {names[key]}{s.correct===i?' ✓':''}
              </span>
              {isSel && (
                <>
                  <span
                    onPointerDown={e=>startCardDrag(e,key,'rotate')}
                    onPointerMove={moveCardDrag}
                    onLostPointerCapture={()=>{drag.current=null}}
                    title="Kéo để xoay góc thẻ"
                    className="absolute left-0 bottom-0 -translate-x-1/2 translate-y-1/2 w-5 h-5 rounded-full bg-sky-400 text-slate-950 border border-white text-[11px] font-bold grid place-items-center cursor-grab active:cursor-grabbing"
                  >
                    ↻
                  </span>
                  <span
                    onPointerDown={e=>startCardDrag(e,key,'resize')}
                    onPointerMove={moveCardDrag}
                    onLostPointerCapture={()=>{drag.current=null}}
                    title="Kéo để đổi kích thước"
                    className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-5 h-5 rounded bg-amber-400 text-slate-950 border border-white text-[10px] font-bold grid place-items-center cursor-nwse-resize"
                  >
                    ↘
                  </span>
                </>
              )}
            </div>
          )
        })}
        {!playing && !arrangingCards && <div className="absolute z-30 pointer-events-none rounded-full border-2 border-dashed border-sky-500 shadow-sm"
          style={{left:layer.x/10.8+'%',top:layer.y/19.2+'%',width:22,height:22,transform:'translate(-50%,-50%)'}}/>}
        {!playing && arrangingCards && (
          <div
            onPointerDown={e=>e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 whitespace-nowrap px-3 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-white/15 text-white text-xs shadow-xl"
          >
            <span>Kéo để di chuyển · ↻ Xoay · ↘ Đổi cỡ</span>
            <button
              type="button"
              onClick={()=>setArrangingCards(false)}
              className="px-3 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold cursor-pointer"
            >
              Xong
            </button>
          </div>
        )}
      </div>
    </div>
    {!live && <aside className="sk-list">
      <button className="sk-start" onClick={()=>setPreviewing(v=>!v)}>
        {previewing ? <><Square size={15}/>Dừng chạy thử</> : <><Play size={16}/>Chạy thử</>}
      </button>
      <section>
        <h3>Đáp án đúng (chọn 1 trong 3)</h3>
        <div className="sk-row">
          {slots.map((key,i)=>(
            <button key={key} aria-pressed={s.correct===i} onClick={()=>patch({correct:i})} className="flex items-center justify-center gap-1.5">
              {images[key] && <img src={images[key].toDataURL()} alt={names[key]} className="w-5 h-5 object-contain rounded bg-white/90" />}
              <span>{names[key]} {s.cards&&!images[key]?s[key].text:''}</span>
              <span className="text-xs opacity-80">{s.correct===i?'✓':'✕'}</span>
            </button>
          ))}
        </div>
        {check('marker','Hiện dấu ✕ và ✓')}
        {check('sound','Âm thanh đúng / sai')}
      </section>
      <section>
        <h3>Chuyển động</h3>
        <div className="sk-row">{['Thủ công','Tự diễn'].map((label,i)=><button key={label} aria-pressed={s.auto===!!i} onClick={()=>patch({auto:!!i})}>{label}</button>)}</div>
        <Range label="Góc xoay (°)" min={10} max={90} value={s.swing} onChange={swing=>patch({swing,left:{...s.left,bodyAngle:-swing},middle:{...s.middle,bodyAngle:0},right:{...s.right,bodyAngle:swing}})}/>
        <Range label="Tốc độ (%)" min={20} max={220} value={s.speed} onChange={speed=>patch({speed})}/>
        {s.auto && <>
          <label className="flex flex-col gap-1 text-xs text-slate-300">
            <span>Thứ tự tự diễn</span>
            <select
              aria-label="Thứ tự tự diễn"
              value={s.autoOrderMode||'wrong-first'}
              onChange={e=>patch({autoOrderMode:e.target.value})}
            >
              <option value="wrong-first">Sai trước → Đúng cuối</option>
              <option value="random">Xáo trộn ngẫu nhiên</option>
              <option value="direct">Đúng trước → Sai sau</option>
              <option value="custom">Tự đặt thứ tự xoay</option>
            </select>
          </label>
          {s.autoOrderMode==='custom' && (
            <div className="grid grid-cols-3 gap-1.5">
              {[0,1,2].map(stepIdx=>{
                const curOrder=s.customOrder||[2,1,0]
                const val=curOrder[stepIdx]??-1
                return (
                  <label key={stepIdx} className="flex flex-col gap-1 text-[11px] text-slate-300">
                    <span>Lần {stepIdx+1}</span>
                    <select
                      value={val}
                      onChange={e=>{
                        const next=[...(s.customOrder||[2,1,0])]
                        next[stepIdx]=Number(e.target.value)
                        patch({customOrder:next})
                      }}
                    >
                      {slots.map((k,si)=><option key={k} value={si}>{names[k]}</option>)}
                    </select>
                  </label>
                )
              })}
            </div>
          )}
          {check('loop','Lặp lại sau khi chọn đúng')}
        </>}
        <p>{s.auto?'Nhíp thử hai lựa chọn sai trước khi xoay tới đáp án đúng.':'Kéo theo vòng cung quanh chốt và thả để chọn đáp án gần nhất.'}</p>
      </section>
      <section>
        <h3>Nhíp và chốt xoay</h3>
        <select aria-label="Loại nhíp" value={s.hand} onChange={e=>patch({hand:e.target.value})}>
          <option value="real">Tay thật và nhíp</option><option value="cartoon">Tay 2D và nhíp</option>
          <option value="finger">Ngón trỏ 2D đẩy</option>
          <option value="tool">Chỉ nhíp</option>{images.custom&&<option value="custom">Ảnh tay riêng</option>}<option value="off">Ẩn nhíp</option>
        </select>
        {upload('custom','Tải ảnh tay riêng')}
        <Range label="Cỡ tay (%)" min={30} max={250} value={s.handSize} onChange={handSize=>patch({handSize})}/>
        <Range label="Góc tay (°)" min={-180} max={180} value={s.tilt} onChange={tilt=>patch({tilt})}/>
        {s.hand==='custom' && <>
          <Range label="Đầu nhíp X (%)" min={0} max={100} value={s.tipX??0} onChange={tipX=>patch({tipX})}/>
          <Range label="Đầu nhíp Y (%)" min={0} max={100} value={s.tipY??50} onChange={tipY=>patch({tipY})}/>
        </>}
        {check('showPin','Hiện chốt tròn')}
      </section>
      <section>
        <h3>Điều khiển khi quay</h3>
        <div className="sk-key"><kbd>{s.auto?'Space':'1 / 2 / 3'}</kbd>{s.auto?'Dừng / tiếp tục':'Trái / giữa / phải'}</div>
        <div className="sk-key"><kbd>R</kbd>Chạy lại</div>
        <div className="sk-key"><kbd>Esc</kbd>Trở về chỉnh sửa</div>
      </section>
    </aside>}
  </div>
}
