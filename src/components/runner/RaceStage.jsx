import { memo } from 'react'
import { defaults } from './art'
import { StageBackgroundOverlay } from '../../context/StageBackgroundContext'
import { approach, clash, clamp, resultFor } from './race'

const seq = n => Array.from({ length: n }, (_, i) => i)
const ink = '#281947'
const shift = (x,y,k=1) => `translate(${x} ${y}) scale(${k})`
const picture = (src,x,y,size) => <image href={src} x={x-size/2} y={y-size/2} width={size} height={size} />
const flare = 'M0 -18 Q2 -2 13 0 Q2 2 0 18 Q-2 2 -13 0 Q-2 -2 0 -18'

const Landscape = memo(function Landscape({studioBg}) {
  return <>
    <defs>
      {Object.entries({
        sky: ['#ff9851','#ffe67c','#ffba46'], floor: ['#55c9eb','#c5f7ff','#fcfcff'],
        cube: ['#a18aff','#7143ef','#4329b8'], cloud: ['#fff','#fffdee','#ffdd9e'],
        medal: ['#fff976','#ffc22b','#ff771e'],
      }).map(([id,colors]) => <linearGradient id={'race-'+id} key={id} x2="0" y2="1">
        {colors.map((color,i)=><stop key={color} offset={i/2} stopColor={color}/>)}
      </linearGradient>)}
      <path id="race-mist" d="M-130 0c-8-20 8-47 40-42 1-53 70-56 80-18 27-16 61 2 59 24 42-8 59 19 50 36Z" />
      <clipPath id="race-track"><path d="M248 337H292L714 960H-174Z"/></clipPath>
    </defs>
    {!studioBg && <>
      <rect width="540" height="960" fill="url(#race-sky)"/>
      <g transform="translate(270 339)" fill="#fff7af" opacity=".29">
        {seq(20).map(i=><path key={i} transform={`rotate(${18*i})`} d="M0 0L-57 -720H57Z"/>)}
      </g>
      <circle cx="270" cy="322" r="101" fill="#fffcca"/>
      {[0,1].map(i=><g key={i} transform={i ? 'translate(540 0) scale(-1 1)' : ''}>
        <use href="#race-mist" transform={shift(26,i?229:260,1.15)} fill="url(#race-cloud)" />
        <use href="#race-mist" transform={shift(152,i?272:256,.39)} fill="url(#race-cloud)" />
        <path fill="#ffac4d" d="M-50 483V302Q35 226 140 340Q207 275 301 380V540Z"/>
        <path fill="#ff8347" d="M-10 326Q61 282 129 394Q207 334 293 427L284 650H-10Z"/>
        <path fill="#ea534a" d="M-12 411Q59 355 123 463L216 447L0 803Z"/>
        <use href="#race-mist" transform="translate(42 545) scale(1.6)" fill="#ffe686"/>
        <use href="#race-mist" transform="translate(-44 615) scale(1.8)" fill="url(#race-cloud)"/>
        <path d="M22 770L-35 443L47 671L80 521L92 746Z" fill="#ff9e39"/>
        <path d={flare} fill="#fff" transform={shift(58,186+i*101,.66)}/>
        <path d={flare} fill="#fff" transform={shift(124,294-i*90,.45)}/>
      </g>)}
    </>}
  </>
})

function Road({travel}) {
  return <>
    <path d="M248 337H292L720 970H-180Z" fill="url(#race-floor)" stroke="#2264a3" strokeWidth="10"/>
    <g clipPath="url(#race-track)">
      {seq(16).map(i=>{
        const depth = 1 / (1 + (i - (travel%1))*.42)
        const y = 302 + 384*depth
        return <g key={i}>
          <rect y={y} width="540" height={100*depth*depth} fill="#fff" opacity=".45"/>
          <rect x={270-5*depth} y={y} width={10*depth} height={91*depth*depth} fill="white"/>
        </g>
      })}
      <path d="M247 338L-163 960M293 338L703 960" fill="none" stroke="#13abcd" strokeWidth="17"/>
      <path d="M247 338L-163 960M293 338L703 960" fill="none" stroke="#fff" strokeWidth="9"/>
    </g>
  </>
}

function Label({x=270,y,size,fill='white',children,limit=465}) {
  const width = Array.from(String(children)).length * size * .68
  return <text x={x} y={y} fontSize={size} textAnchor="middle" fontWeight="1000" fontFamily="Arial Black, system-ui, sans-serif"
    textLength={width>limit ? limit : undefined} lengthAdjust="spacingAndGlyphs"
    fill={fill} stroke={ink} strokeWidth={size*.16} strokeLinejoin="round" paintOrder="stroke">{children}</text>
}

function History({project,art,frame,round,score}) {
  const width = Math.min(92,486/round.rows.length)
  return <>
    {project.showScore && <g>
      <rect x="37" y="29" width="466" height="54" rx="27" fill="#321954" stroke="white" strokeWidth="4"/>
      <Label x={116} y={65} size={25} limit={125}>{project.hero}</Label>
      <Label x={424} y={65} size={25} limit={125}>{project.boss}</Label>
      <path d="M203 24H351L332 89H184Z" fill="url(#race-medal)" stroke={ink} strokeWidth="5" strokeLinejoin="round"/>
      <Label y={68} size={32} limit={123}>{score+' / '+project.threshold}</Label>
    </g>}
    {round.rows.map((row,i)=>{
      const id = frame.picks[i]
      return <g key={i} transform={shift(270 + (i-(round.rows.length-1)/2)*width,147,width/100)}>
        <rect x="-43" y="-37" width="86" height="86" rx="19" fill={ink}/>
        <rect x="-43" y="-44" width="86" height="86" rx="19" fill={id?'#fff9d7':'url(#race-cube)'} stroke={ink} strokeWidth="5"/>
        <path d="M-35 -18Q-35 -35 -19 -35H23" stroke="white" opacity=".65" strokeWidth="5" strokeLinecap="round" fill="none"/>
        {id ? picture(art[id],0,0,82) : <Label x={0} y={22} size={64}>?</Label>}
      </g>
    })}
  </>
}

function Gates({round,project,art,beat,picks}) {
  return round.rows.map((row,i)=>{
    const d = i+1-beat
    if (i < picks.length || d > 5.8) return null
    const scale = 1/(1+d*.91)
    return <g key={i} transform={shift(270,302+384*scale,scale)} opacity={Math.min(1,5.8-d)}>
      {row.lanes.map((id,j)=>{
        const item = project.items.find(a=>a.id === id)
        return <g key={j} transform={shift(j?126:-126,0)}>
          <path d="M-96 -44H96L112 44V56H-112V44Z" fill="#253266" stroke={ink} strokeWidth="7" strokeLinejoin="round"/>
          <path d="M-96 -47H96L112 43H-112Z" fill={item.color} stroke="#fff" strokeWidth="6" strokeLinejoin="round"/>
          <path d="M-91 -31H91L97 -4H-97Z" fill="#fff" opacity=".22"/>
          <ellipse rx="67" ry="12" cy="16" fill={ink} opacity=".24"/>
          {picture(art[id],0,-50,146)}
        </g>
      })}
    </g>
  }).reverse()
}

const paddedSprites = new Set(Object.values(defaults))

function Fighter({src,x,y,size,tilt=0,fallen=false}) {
  // The bundled square sprites have a transparent inset of about 17% per edge.
  const inset = paddedSprites.has(src) ? 31 : 0
  return <g transform={shift(x,y,size/200)}>
    <ellipse cy={-inset} rx="69" ry="10" fill={ink} opacity=".18"/>
    <g transform={`translate(0 ${fallen?-94:-96}) rotate(${tilt})`}>
      {picture(src,0,0,200)}
    </g>
  </g>
}

function Fight({time}) {
  return <g transform={shift(270+8*Math.sin(66*time),589+9*Math.cos(time*52),1+.07*Math.sin(47*time))}>
    <path d="M-90 -80L-210 -192L-59 -98L-35 -220L14 -92L195 -188L126 -40L242 26L104 44L160 172L5 88L-182 172L-104 31L-241 -1Z"
      fill="#ffec39" stroke="#ff762e" strokeWidth="12"/>
    {[ink,'#fff'].map((color,j)=><g key={color} fill={color}>
      {seq(10).map(i=>{
        const a = i*Math.PI/5+time*3
        return <circle key={i} cx={99*Math.cos(a)} cy={86*Math.sin(a)} r={67-6*j+10*Math.sin(i*7+time*22)}/>
      })}
      <circle r="106"/>
    </g>)}
    {seq(6).map(i=><path key={i} transform={`rotate(${60*i-time*210}) translate(0 -185)`} d={flare} fill="#fff" stroke={ink} strokeWidth="3"/>)}
    <Label x={0} y={17} size={53} fill="#ffb22b">BAM!</Label>
  </g>
}

function Ending({project,art,won,hero,time}) {
  const key = won ? 'win' : 'lose'
  const winner = won ? art.heroWin || hero : art.bossWin || art.boss
  const down = won ? art.bossLose : art.heroLose
  const text = project[key]
  return <>
    {won && seq(45).map(i=><rect key={i} x="-6" y="-12" width="12" height="24" rx="3"
      transform={`translate(${i*157%540} ${(i*131+time*345)%1070-70}) rotate(${i*73+time*300})`}
      fill={['#ff4379','#fff','#844dff','#37e4db','#ffb900'][i%5]}/>)}
    {art[key] ? picture(art[key],270,566,505) : <>
      <Fighter x={270} y={646} size={318} src={winner} />
      <Fighter x={270} y={797} size={201} src={down || (won ? art.boss : hero)} tilt={down?0:88} fallen={!down}/>
    </>}
    <g transform={shift(270,274,1+.07*Math.sin(time*13)*Math.exp(-3*time))}>
      <Label x={0} y={18} size={65} fill={won?'url(#race-medal)':'#f5d5ff'}>{text}</Label>
    </g>
  </>
}

export default function RaceStage({project,round,art,frame,onLane,rotated}) {
  const { time, phase, picks, x } = frame
  const { score, level, won } = resultFor(project,round,picks)
  const hero = art[level ? 'lv'+level : 'hero']
  const beat = time / project.interval
  const approachTime = time - project.interval * round.rows.length
  const progress = clamp(approachTime/approach,0,1)
  const age = time - picks.length * project.interval
  const pop = picks.length && age < .33 ? Math.sin(age*9.5) : 0
  const points = project.items.find(item=>item.id===picks.at(-1))?.points
  const steer = e => {
    const rect = e.currentTarget.getBoundingClientRect()
    const side = rotated ? 1-(e.clientY-rect.top)/rect.height : (e.clientX-rect.left)/rect.width
    onLane(side < .5 ? 0 : 1)
  }
  return <div className="er-portrait">
    {project.studioBg && <StageBackgroundOverlay/>}
    <svg viewBox="0 0 540 960" className="relative z-20 w-full h-full touch-none select-none"
      onPointerDown={steer} onPointerMove={e=>{ if (e.buttons) steer(e) }}
      role="img" aria-label={phase==='result' ? project[won?'win':'lose'] : `Items collected: ${picks.length}, score: ${score}`}>
      <Landscape studioBg={project.studioBg}/>
      <Road travel={Math.min(beat,round.rows.length+approach/project.interval)*2}/>
      <History {...{project,art,frame,round,score}}/>
      {phase==='run' && <Gates {...{round,project,art,beat,picks}}/>}
      {phase==='approach' && <Fighter src={art.boss} x={270+53*progress} y={355+335*progress}
        size={(45+213*progress)*project.bossSize/100}/>}
      {(phase==='approach'||phase==='run') && <>
        <Fighter src={hero} x={270+x*126-53*progress} y={766-67*progress-7*Math.abs(Math.sin(time*12))}
          size={Math.min(277,(205+level*10+pop*30)*project.heroSize/100)} tilt={time?3*Math.sin(time*12):0}/>
        {age<.45 && picks.length>0 && <g opacity={1-age/.45}>
          <Label x={270+126*x} y={466-145*age} size={53} fill={points>0?'#81ff80':'#ffacbe'}>{(points>0?'+':'')+points}</Label>
        </g>}
      </>}
      {phase==='fight' && <Fight time={time}/>}
      {phase==='result' && <Ending {...{project,art,won,hero}} time={approachTime-approach-clash}/>}
    </svg>
  </div>
}
