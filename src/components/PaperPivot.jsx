import {useState,useEffect,useRef} from 'react'
import {RotateCw,Play,Upload} from 'lucide-react'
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
  const [error,tell]=useState('')
  const canvas=useRef(null)
  const drag=useRef(null)
  const layer=s[selected]
  const patch=p=>set(old=>({...old,...p}))
  const change=p=>set(old=>({...old,[selected]:{...old[selected],...p}}))
  useEffect(()=>{
    let active=true
    sample().then(data=>{if(active) update(old=>({...data,...old}))})
      .catch(()=>{if(active) tell('Không tải được ảnh mẫu. Hãy chọn ảnh của bạn.')})
    return ()=>{active=false}
  },[])
  useEffect(()=>mountPivot(canvas.current,s,images,live,()=>setIs916Mode(false)),[s,images,live,setIs916Mode])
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
          else select(key)
          tell('')
        } catch {tell('Không đọc được ảnh. Hãy thử PNG hoặc WebP.')}
      }}/>
    </label>
  }
  function press(e) {
    if(live || e.button!==0) return
    canvas.current.setPointerCapture(e.pointerId)
    const p=point(canvas.current,e,false)
    const direct=selected==='pin'||selected==='grip'
    drag.current={id:e.pointerId,x:direct?0:layer.x-p.x,y:direct?0:layer.y-p.y}
    move(e)
  }
  function move(e) {
    if(live || drag.current?.id!==e.pointerId) return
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
        <nav>{choices(slots)}</nav>
        {check('cards','Hiện ba thẻ phía sau nhân vật')}
        {slots.includes(selected) && <>
          {upload(selected,'Tải ảnh thay thẻ '+names[selected].toLowerCase())}
          {images[selected]?<button onClick={()=>update({...images,[selected]:null})}>Dùng lại thẻ chữ</button>:
          <label className="sk-row">Chữ trên thẻ<input className="bg-slate-800 rounded-lg text-center py-2 w-16" maxLength={5} value={layer.text} onChange={e=>change({text:e.target.value})}/></label>}
          {control('Góc thẻ (°)','angle',-180,180)}
        </>}
      </section>
      <section>
        <h3>03 / {names[selected]}<button onClick={()=>change({x:initial[selected].x,y:initial[selected].y,...(layer.w?{w:initial[selected].w}:{})})}>Đặt lại vị trí</button></h3>
        {control('Tọa độ X','x',0,1080)}
        {control('Tọa độ Y','y',0,1920)}
        {layer.w && control('Kích thước','w',40,1800)}
      </section>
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
        {!live && <div className="absolute z-30 pointer-events-none rounded-full border-2 border-dashed border-sky-500 shadow-sm"
          style={{left:layer.x/10.8+'%',top:layer.y/19.2+'%',width:22,height:22,transform:'translate(-50%,-50%)'}}/>}
      </div>
    </div>
    {!live && <aside className="sk-list">
      <button className="sk-start" onClick={()=>setIs916Mode(true)}><Play size={16}/>Chạy thử · 9:16</button>
      <section>
        <h3>Đáp án đúng</h3>
        <div className="sk-row">{slots.map((key,i)=><button key={key} aria-pressed={s.correct===i} onClick={()=>patch({correct:i})}>{names[key]} {s.cards&&!images[key]?s[key].text:''}</button>)}</div>
        {check('marker','Hiện dấu ✕ và ✓')}
      </section>
      <section>
        <h3>Chuyển động</h3>
        <div className="sk-row">{['Thủ công','Tự diễn'].map((label,i)=><button key={label} aria-pressed={s.auto===!!i} onClick={()=>patch({auto:!!i})}>{label}</button>)}</div>
        <Range label="Góc xoay (°)" min={10} max={90} value={s.swing} onChange={swing=>patch({swing})}/>
        <Range label="Tốc độ (%)" min={40} max={220} value={s.speed} onChange={speed=>patch({speed})}/>
        {s.auto && check('loop','Lặp lại sau khi chọn đúng')}
        <p>{s.auto?'Nhíp thử hai lựa chọn sai trước khi xoay tới đáp án đúng.':'Kéo theo vòng cung quanh chốt và thả để chọn đáp án gần nhất.'}</p>
      </section>
      <section>
        <h3>Nhíp và chốt xoay</h3>
        <select aria-label="Loại nhíp" value={s.hand} onChange={e=>patch({hand:e.target.value})}>
          <option value="real">Tay thật và nhíp</option><option value="cartoon">Tay 2D và nhíp</option>
          <option value="tool">Chỉ nhíp</option><option value="off">Ẩn nhíp</option>
        </select>
        <Range label="Cỡ tay (%)" min={30} max={160} value={s.handSize} onChange={handSize=>patch({handSize})}/>
        <Range label="Góc tay (°)" min={-180} max={180} value={s.tilt} onChange={tilt=>patch({tilt})}/>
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
