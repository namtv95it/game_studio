import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Check, Plus, Trash2, Upload, X, Flag, Users, Gem, Trophy, Copy, Volume2 } from 'lucide-react'
import NumberInput from '../NumberInput'
import { clamp, newRow, removeItem, resultFor } from './race'
import {
  MARIO_AUDIO_BY_ID,
  MARIO_BGM_TRACKS,
  DEFAULT_MARIO_BGM_ID,
} from '../../utils/superMarioAudio'
import {
  DUONG_DUA_CLIPS,
  DUONG_DUA_DEFAULTS,
  playDuongDuaClip,
} from '../../utils/duongDuaAudio'

const tabs = [['Kịch bản',Flag],['Nhân vật',Users],['Vật phẩm',Gem],['Kết quả',Trophy],['Âm thanh',Volume2]]
const modes = { script: 'Kịch bản', random: 'Ngẫu nhiên', manual: 'Tự chơi' }
const results = { score: 'Theo điểm', win: 'Luôn thắng', lose: 'Luôn thua' }
const replace = (list,index,value) => list.map((entry,i)=>i===index ? value : entry)

function Choices({options,value,onChange}) {
  return <div className="er-choices">{Object.entries(options).map(([key,label])=>
    <button key={key} aria-pressed={value===key} onClick={()=>onChange(key)}>{label}</button>)}</div>
}

function Numeric({value,onChange,min=-99,max=99}) {
  return <NumberInput value={value} min={min} max={max} onChange={v=>onChange(clamp(Math.round(v),min,max))}/>
}

function Range({name,value,onChange,min,max,step=1,unit}) {
  return <label className="er-range">{name}
    <input type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(+e.target.value)}/>
    <b>{value}{unit}</b>
  </label>
}

function Script({project:p,patch,round,index,setIndex,edit}) {
  const {rows} = round
  const {score,won} = resultFor(p,round,rows.map(row=>row.lanes[row.pick]))
  const change = (i,row)=>edit({rows:replace(rows,i,row)})
  const copy = () => {
    patch({rounds:[...p.rounds,round]})
    setIndex(p.rounds.length)
  }
  const drop = () => {
    patch({rounds:p.rounds.filter((_,i)=>i!==index)})
    setIndex(Math.max(0,index-1))
  }
  return <>
    <h3>Điều khiển</h3>
    <Choices options={modes} value={p.mode} onChange={mode=>patch({mode})}/>
    <p>{p.mode==='script' ? 'Bấm vào ô trái hoặc phải để chọn đường đi từng hàng.' : p.mode==='manual'
      ? 'Dùng phím ← → hoặc chạm hai bên đường. Bắt đầu ở làn trái.' : 'Mỗi hàng được chọn ngẫu nhiên khi bắt đầu chạy.'}</p>
    <div className="er-heading"><h3>Lượt chạy</h3>
      <button title="Nhân đôi lượt đang chọn" onClick={copy} disabled={p.rounds.length>=10}><Copy/> Thêm lượt</button>
      <button title="Xóa lượt" onClick={drop} disabled={p.rounds.length===1}><Trash2/></button>
    </div>
    <div className="er-rounds">{p.rounds.map((_,i)=><button key={i} aria-pressed={i===index}
      onClick={()=>setIndex(i)}>Lượt {i+1}</button>)}</div>
    <Choices options={results} value={round.result} onChange={result=>edit({result})}/>
    <div className="er-heading"><h3>{rows.length} hàng vật phẩm</h3>
      {p.mode==='script' && <strong style={{color:won?'#62eac4':'#fda4af'}}>{score} điểm · {won?'Thắng':'Thua'}</strong>}
    </div>
    <div className="er-rows">
      {rows.map((row,i)=><div className="er-row" key={i}>
        <span>{i+1}</span>
        {[0,1].map(side=>{
          const item = p.items.find(entry=>entry.id===row.lanes[side])
          const selected = p.mode==='script' && row.pick===side
          const label = `Hàng ${i+1} ${side?'phải':'trái'}`
          return <div className={'er-cell'+(selected?' chosen':'')} key={side}>
            <button disabled={p.mode!=='script'} aria-pressed={selected} aria-label={'Chọn '+label}
              onClick={()=>change(i,{...row,pick:side})} title={item.name}>
              <img src={p.art[item.id]} alt=""/>
              <span>{item.name}</span>
              {selected && <Check/>}
            </button>
            <select aria-label={'Vật phẩm '+label} value={item.id} onChange={e=>change(i,{...row,lanes:replace(row.lanes,side,e.target.value)})}>
              {p.items.map(o=><option key={o.id} value={o.id}>{o.name} ({o.points})</option>)}
            </select>
          </div>
        })}
        <button title="Đảo hai vật phẩm" onClick={()=>change(i,{...row,lanes:[...row.lanes].reverse()})}><ArrowLeftRight/></button>
        <button title="Xóa hàng" disabled={rows.length===1} onClick={()=>edit({rows:rows.filter((_,j)=>j!==i)})}><X/></button>
      </div>)}
    </div>
    <button className="er-add" disabled={rows.length>=10} onClick={()=>edit({rows:[...rows,newRow(p.items,rows.length)]})}><Plus/>Thêm hàng</button>
    <h3>Thời gian & sân khấu</h3>
    <Range name="Mỗi hàng" value={p.interval} min={.5} max={3} step={.1} unit=" s" onChange={interval=>patch({interval})}/>
    <Range name="Giữ kết quả" value={p.hold} min={.5} max={6} step={.5} unit=" s" onChange={hold=>patch({hold})}/>
    <label><input type="checkbox" checked={p.studioBg} onChange={e=>patch({studioBg:e.target.checked})}/> Dùng Nền Sân Khấu của studio</label>
  </>
}

function ImageSlot({name,id,project,upload}) {
  return <div className="er-slot">
    <label title={'Tải ảnh '+name}>
      {project.art[id] ? <img src={project.art[id]} alt=""/> : <Upload/>}
      <span>{name}</span>
      <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{
        const file=e.target.files?.[0]
        if (file) upload(id,file)
        e.target.value=''
      }}/>
    </label>
    {project.files[id] && <button title={'Gỡ ảnh '+name} onClick={()=>upload(id,null)}><X/></button>}
  </div>
}

export default function RaceEditor({project:p,patch,index,setIndex,upload,preview,toggleScore}) {
  const [tab,setTab] = useState(0)
  const [previewBgm,setPreviewBgm] = useState(false)
  const previewAudioRef = useRef(null)
  const bgmEnabled = p.bgmEnabled ?? true
  const bgmTrackId = p.bgmTrackId || DEFAULT_MARIO_BGM_ID
  const bgmVolume = p.bgmVolume ?? 45
  const sfxEnabled = p.sfxEnabled ?? true
  const sfxVolume = p.sfxVolume ?? 70
  const sfxStart = p.sfxStart ?? true
  const sfxStartTrack = p.sfxStartTrack || DUONG_DUA_DEFAULTS.start
  const sfxPickPos = p.sfxPickPos ?? true
  const sfxPickPosTrack = p.sfxPickPosTrack || DUONG_DUA_DEFAULTS.pickPos
  const sfxPickNeg = p.sfxPickNeg ?? true
  const sfxPickNegTrack = p.sfxPickNegTrack || DUONG_DUA_DEFAULTS.pickNeg
  const sfxApproach = p.sfxApproach ?? true
  const sfxApproachTrack = p.sfxApproachTrack || DUONG_DUA_DEFAULTS.approach
  const sfxFight = p.sfxFight ?? true
  const sfxFightTrack = p.sfxFightTrack || DUONG_DUA_DEFAULTS.fight
  const sfxWin = p.sfxWin ?? true
  const sfxWinTrack = p.sfxWinTrack || DUONG_DUA_DEFAULTS.win
  const sfxLose = p.sfxLose ?? true
  const sfxLoseTrack = p.sfxLoseTrack || DUONG_DUA_DEFAULTS.lose

  useEffect(()=>{
    const url = MARIO_AUDIO_BY_ID[bgmTrackId] || MARIO_BGM_TRACKS[0]?.url
    if (!previewBgm || !bgmEnabled || tab!==4 || !url) {
      if (previewAudioRef.current) previewAudioRef.current.pause()
      return
    }
    let audio = previewAudioRef.current
    if (!audio || audio.dataset.trackUrl !== url) {
      if (audio) audio.pause()
      audio = new Audio(url)
      audio.loop = true
      audio.dataset.trackUrl = url
      previewAudioRef.current = audio
    }
    audio.volume = Math.max(0, Math.min(1, bgmVolume / 100))
    audio.play().catch(()=>{})
  },[previewBgm,bgmEnabled,bgmTrackId,bgmVolume,tab])

  useEffect(()=>()=>{
    if (previewAudioRef.current) { previewAudioRef.current.pause(); previewAudioRef.current = null }
  },[])

  const round = p.rounds[index]
  const edit = data=>patch({rounds:replace(p.rounds,index,{...round,...data})})
  const slot = (id,name)=><ImageSlot key={id} id={id} name={name} project={p} upload={upload}/>
  const named = (key,label)=><label>{label}<input type="text" value={p[key]} maxLength={24} onChange={e=>patch({[key]:e.target.value})}/></label>
  const addItem = () => patch({items:[...p.items,{id:'item-'+Date.now(),name:'Vật phẩm '+(p.items.length+1),points:1,color:'#38bdf8'}]})
  return <>
    <nav>{tabs.map(([title,Icon],i)=><button aria-pressed={tab===i} key={i} onClick={()=>setTab(i)}><Icon/>{title}</button>)}</nav>
    <div className="er-body" key={tab}>
      {tab===0 && <Script project={p} {...{patch,index,setIndex,round,edit}}/>}
      {tab===1 && <>
        <h3>Nhân vật chính</h3>
        {named('hero','Tên nhân vật')}
        <Range name="Kích thước" value={p.heroSize} min={50} max={155} unit="%" onChange={heroSize=>patch({heroSize})}/>
        <div className="er-slots">{['Ban đầu','Cấp 1','Cấp 2','Cấp 3','Cấp 4','Cấp 5'].map((label,i)=>slot(i?'lv'+i:'hero',label))}</div>
        <p>Bấm vào ảnh để thay. Cấp theo tổng điểm, từ 0 đến 5. Khi thay ảnh ban đầu, cấp chưa có ảnh riêng sẽ dùng ảnh cấp gần nhất.</p>
        <h3>Đối thủ cuối đường</h3>
        {named('boss','Tên đối thủ')}
        <Range name="Kích thước" value={p.bossSize} min={50} max={155} unit="%" onChange={bossSize=>patch({bossSize})}/>
        <div className="er-slots">{slot('boss','Đối thủ')}</div>
      </>}
      {tab===2 && <>
        <h3>Kho vật phẩm</h3>
        <p>Bấm vào ảnh để thay. Điểm có thể âm, bằng 0 hoặc dương. Chọn vật phẩm cho từng làn ở mục Kịch bản.</p>
        {p.items.map((item,i)=>{
          const update = data=>patch({items:replace(p.items,i,{...item,...data})})
          return <div className="er-item" key={item.id}>
            {slot(item.id,'Đổi ảnh')}
            <div>
              <input aria-label={'Tên vật phẩm '+(i+1)} type="text" value={item.name} maxLength={28} onChange={e=>update({name:e.target.value})}/>
              <div className="er-heading">
                <label>Điểm <Numeric value={item.points} onChange={points=>update({points})}/></label>
                <label>Màu <input type="color" value={item.color} onChange={e=>update({color:e.target.value})}/></label>
              </div>
            </div>
            <button title="Xóa vật phẩm" disabled={p.items.length<=2} onClick={()=>{
              if (window.confirm('Xóa vật phẩm và thay các ô đang dùng bằng vật phẩm khác?')) {
                const {items,rounds,files} = removeItem(p,item.id)
                patch({items,rounds,files})
              }
            }}><Trash2/></button>
          </div>
        })}
        <button className="er-add" onClick={addItem}><Plus/>Thêm vật phẩm</button>
      </>}
      {tab===3 && <>
        <h3>Luật thắng thua</h3>
        <label>Thắng khi đạt ít nhất <Numeric min={-990} max={990} value={p.threshold} onChange={threshold=>patch({threshold})}/> điểm</label>
        <p>Áp dụng cho các lượt “Theo điểm”. Có thể chọn “Luôn thắng” hoặc “Luôn thua” riêng cho mỗi lượt trong Kịch bản.</p>
        <label><input type="checkbox" checked={p.showScore} onChange={toggleScore}/> Hiện tên và điểm trên đường chạy</label>
        <p>Khi quay 9:16, nhấn H để ẩn hoặc hiện bảng tên và điểm mà vẫn tiếp tục lượt chạy.</p>
        {['win','lose'].map((key,i)=><div key={key}>
          <div className="er-heading">
            <h3>{i?'Khi thua':'Khi thắng'}</h3>
            <button onClick={()=>preview(key)}>{i?'Xem cảnh thua':'Xem cảnh thắng'}</button>
          </div>
          {named(key,'Dòng chữ')}
          <div className="er-slots">
            {slot(i?'heroLose':'heroWin','Nhân vật')}
            {slot(i?'bossWin':'bossLose','Đối thủ')}
            {slot(key,'Ảnh ghép')}
          </div>
        </div>)}
        <p>Ảnh ghép sẽ thay cả hai nhân vật ở cảnh kết. Để trống dòng chữ nếu ảnh đã có chữ. Khi chưa tải ảnh, game tự dựng cảnh từ nhân vật đang dùng.</p>
      </>}
      {tab===4 && <>
        <h3>Nhạc nền Super Mario</h3>
        <label><input type="checkbox" checked={bgmEnabled} onChange={e=>{
          const next = e.target.checked
          if (!next) setPreviewBgm(false)
          patch({bgmEnabled:next})
        }}/> Bật nhạc nền khi chạy đua</label>
        {bgmEnabled && <>
          <div className="er-heading">
            <select aria-label="Chọn nhạc nền" value={bgmTrackId} onChange={e=>patch({bgmTrackId:e.target.value})}
              style={{flex:1,minWidth:0,background:'#0b1324',border:'1px solid #354664',borderRadius:'8px',padding:'6px 8px',color:'#fff',fontSize:'12px'}}>
              {MARIO_BGM_TRACKS.map(tr=><option key={tr.id} value={tr.id}>{tr.label}</option>)}
            </select>
            <button type="button" onClick={()=>setPreviewBgm(v=>!v)}>
              {previewBgm ? '⏹ Dừng' : '▶ Thử'}
            </button>
          </div>
          <Range name="Âm lượng nhạc nền" value={bgmVolume} min={5} max={100} unit="%" onChange={bgmVolume=>patch({bgmVolume})}/>
        </>}
        <h3>Hiệu ứng âm thanh (SFX)</h3>
        <label><input type="checkbox" checked={sfxEnabled} onChange={e=>patch({sfxEnabled:e.target.checked})}/> Bật hiệu ứng âm thanh</label>
        {sfxEnabled && <>
          <Range name="Âm lượng hiệu ứng" value={sfxVolume} min={10} max={100} unit="%" onChange={sfxVolume=>patch({sfxVolume})}/>
          {[
            ['Bắt đầu chạy', 'sfxStart', sfxStart, 'sfxStartTrack', sfxStartTrack],
            ['Ăn vật phẩm thưởng (+ điểm)', 'sfxPickPos', sfxPickPos, 'sfxPickPosTrack', sfxPickPosTrack],
            ['Ăn vật phẩm phạt (- điểm)', 'sfxPickNeg', sfxPickNeg, 'sfxPickNegTrack', sfxPickNegTrack],
            ['Chuyển cảnh gặp Boss', 'sfxApproach', sfxApproach, 'sfxApproachTrack', sfxApproachTrack],
            ['Đánh nhau với Boss', 'sfxFight', sfxFight, 'sfxFightTrack', sfxFightTrack],
            ['Khi Thắng', 'sfxWin', sfxWin, 'sfxWinTrack', sfxWinTrack],
            ['Khi Thua', 'sfxLose', sfxLose, 'sfxLoseTrack', sfxLoseTrack],
          ].map(([label, enKey, enVal, trKey, trVal])=><div key={enKey} style={{display:'flex',flexDirection:'column',gap:'6px',padding:'8px',borderRadius:'10px',background:'#0b1324',border:'1px solid #243552'}}>
            <label style={{fontSize:'12px',fontWeight:600}}>
              <input type="checkbox" checked={enVal} onChange={e=>patch({[enKey]:e.target.checked})}/> {label}
            </label>
            {enVal && <div className="er-heading" style={{gap:'6px'}}>
              <select aria-label={label} value={trVal} onChange={e=>patch({[trKey]:e.target.value})}
                style={{flex:1,minWidth:0,background:'#132038',border:'1px solid #354664',borderRadius:'8px',padding:'5px 6px',color:'#fff',fontSize:'11px'}}>
                {DUONG_DUA_CLIPS.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <button type="button" onClick={()=>playDuongDuaClip(trVal, sfxVolume / 100)}>▶ Thử</button>
            </div>}
          </div>)}
        </>}
      </>}
    </div>
  </>
}
