import {loadArt, surface} from './skeletonArt'

const number = file => Number(file.name.match(/^\d+/)?.[0])
const byName = (a,b) => a.name.localeCompare(b.name,'vi',{numeric:true})
const summary = file => /tong[-_ ]?hop|tổng[-_ ]?hợp|preview|overview|contact[-_ ]?sheet/i.test(file.name)

export function groupFiles(files,whole) {
  const sorted=files.filter(f=>/\.(png|webp|jpe?g)$/i.test(f.name) && !summary(f)).sort(byName)
  if(!whole) return {pieces:sorted}
  const bones=sorted.find(f=>number(f)===1)
  const art=sorted.find(f=>number(f)===2)
  if(!bones || !art) throw Error('Chọn ảnh 01 khung xương, 02 ảnh đầy đủ và các mảnh từ 03. Với tên khác, hãy tải riêng từng nhóm.')
  const pieces=sorted.filter(f=>f!==bones && f!==art)
  if(pieces.length<1) throw Error('Thiếu các ảnh mảnh ghép từ số 03.')
  return {bones,art,pieces}
}

export async function loadPiece(file) {
  const source=await loadArt(file)
  const {width:w,height:h}=source
  const pixels=source.getContext('2d').getImageData(0,0,w,h).data
  let x=w,y=h,right=-1,bottom=-1,count=0
  for(let i=0;i<w*h;i++) {
    if(!pixels[i*4+3]) continue
    const u=i%w,v=Math.floor(i/w)
    x=Math.min(x,u)
    y=Math.min(y,v)
    right=Math.max(right,u)
    bottom=Math.max(bottom,v)
    count++
  }
  if(!count) throw Error(file.name+' trống.')
  if(count===w*h) throw Error(file.name+' cần có nền trong suốt. Hãy chọn mảnh PNG hoặc WebP.')
  // Preserve the original canvas offset so each piece snaps to its own location.
  const image=surface(right-x+1,bottom-y+1)
  image.getContext('2d',{willReadFrequently:true}).drawImage(source,-x,-y)
  let grip,best=Infinity
  for(let v=y;v<=bottom;v++) for(let u=x;u<=right;u++) {
    if(!pixels[(v*w+u)*4+3]) continue
    const d=(u-x-image.width*.5)**2+(v-y-image.height*.22)**2
    if(d<best) {
      best=d
      grip={x:u-x,y:v-y}
    }
  }
  return {image,x,y,grip,id:crypto.randomUUID(),name:file.name,w,h}
}

export function checkSize(parts,art) {
  if(!art) return
  const bad=parts.find(p=>p.w!==art.width || p.h!==art.height)
  if(bad) throw Error(bad.name+' phải giữ khung '+art.width+' × '+art.height+' px như ảnh đầy đủ, gồm cả vùng trong suốt.')
}

export function playOrder(parts) {
  // Input is grouped by character. Play legs first, then torsos, then heads.
  const ids=parts.map(p=>p.id)
  if(ids.length%3) return ids
  return [0,1,2].flatMap(k=>ids.filter((_,i)=>i%3===k))
}

export function checkCoverage(parts,art) {
  if(!parts.length || !art) return ''
  const {width:w,height:h}=art
  const map=new Uint8Array(w*h)
  for(const {image,x,y} of parts) {
    const pixels=image.getContext('2d').getImageData(0,0,image.width,image.height).data
    for(let j=0;j<image.height;j++) for(let i=0;i<image.width;i++) {
      if(pixels[(j*image.width+i)*4+3]<64) continue
      const idx=(y+j)*w+x+i
      map[idx]++
    }
  }
  const pixels=art.getContext('2d').getImageData(0,0,w,h).data
  let missing=0,extra=0,overlap=0
  for(let i=0;i<w*h;i++) {
    if(pixels[i*4+3]>=64 && !map[i]) missing++
    if(pixels[i*4+3]<64 && map[i]) extra++
    if(map[i]>1) overlap++
  }
  if(overlap>20) return 'Các mảnh đang chồng lên nhau. Kiểm tra ảnh trùng hoặc ảnh tổng hợp.'
  if(extra>20) return 'Có mảnh nằm ngoài ảnh đầy đủ. Hãy kiểm tra lại bộ ảnh.'
  if(missing>20) return 'Các mảnh chưa phủ đủ ảnh hoàn chỉnh. Hãy tải thêm mảnh.'
  return ''
}
