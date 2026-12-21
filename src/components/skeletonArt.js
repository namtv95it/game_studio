export function surface(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

export function demo(bones) {
  const canvas = surface(1080, 1200)
  const ctx = canvas.getContext('2d')
  const ink = '#172a41'
  ctx.lineCap = ctx.lineJoin = 'round'
  function path(d, fill, stroke = ink, width = 10) {
    const p = new Path2D(d)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill(p)
    }
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke(p)
  }
  function dot(x,y,r,color) {
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = 8
    ctx.stroke()
  }
  for (const flip of [false,true]) {
    ctx.save()
    if (flip) {
      ctx.translate(1080,0)
      ctx.scale(-1,1)
    }
    const color = flip ? '#ff795e' : '#24c5c3'
    const light = flip ? '#ffcb68' : '#90f4dd'
    const limbs = 'M306 454 L211 560 L112 455 M401 457 L462 546 L430 625 M315 751 L217 903 L132 1060 M397 754 L400 1063'
    path(limbs,null,ink,bones ? 32 : 92)
    path(limbs,null,bones ? '#ffefcf' : color,bones ? 17 : 71)
    for (const [x,y] of [[211,560],[462,546],[217,903],[400,903],[112,455],[430,625]]) {
      dot(x,y,bones?19:47,bones?'#fff2d7':light)
    }
    if (bones) {
      path('M354 310 V750 M303 750 H404 M302 456 H406',null,ink,24)
      path('M354 310 V750 M303 750 H404 M302 456 H406',null,'#ffefcf',11)
      for(let y=475;y<640;y+=42){
        const d = 'M290 '+y+' q64 52 128 0'
        path(d,null,ink,23)
        path(d,null,'#ffefcf',11)
      }
      path('M79 1082 L132 1060 M356 1082 L400 1063',null,ink,22)
      path('M79 1082 L132 1060 M356 1082 L400 1063',null,'#ffefcf',10)
      path('M294 340 C165 123 526 123 415 340 L400 380 H309 Z','#fff2d7')
      for(const x of [315,393]) dot(x,283,23,ink)
      path('M334 356 v22 M354 356 v22 M374 356 v22',null,ink,6)
    } else {
      path('M70 1026 Q20 1047 32 1110 H165 L185 1063 Z M347 1042 Q292 1044 290 1110 H453 L447 1042 Z',light)
      path('M253 469 Q252 394 350 394 Q448 394 451 469 L426 768 H282 Z',color)
      path('M280 682 H427 L425 745 H282 Z',ink)
      dot(353,716,27,'#ffe786')
      path('M350 464 L375 515 L430 525 L389 565 L400 620 L350 591 L300 620 L308 565 L270 525 L325 515 Z','#fff3a4')
      path('M351 177 V99',null,ink,14)
      dot(351,87,30,light)
      path('M190 280 Q190 137 351 137 Q512 137 512 280 V312 Q512 395 351 395 Q190 395 190 312 Z',color)
      path('M231 282 Q231 220 296 220 H406 Q471 220 471 282 Q471 344 406 344 H296 Q231 344 231 282',ink)
      for(const x of [294,408]) dot(x,274,22,light)
      path('M327 305 Q351 326 375 305',null,'white',8)
      path('M244 198 Q271 171 327 170',null,'#ffffffaa',14)
    }
    ctx.restore()
  }
  return canvas
}

// Flood fill only opaque islands. The untouched pixels form the other piece.
function island(data,w,h,start) {
  const map=new Uint8Array(w*h)
  const stack=new Uint32Array(w*h)
  if(start<0 || start>=w*h || !data[start*4+3]) return map
  let count=0
  function visit(i) {
    if(!map[i] && data[i*4+3]) {
      map[i]=255
      stack[count++]=i
    }
  }
  visit(start)
  while(count) {
    const i=stack[--count]
    if(i%w) visit(i-1)
    if(i%w<w-1) visit(i+1)
    if(i>=w) visit(i-w)
    if(i<w*(h-1)) visit(i+w)
  }
  return map
}

function combine(parts,ids) {
  const pair=parts.filter(p=>ids.includes(p.id))
  if(pair.length!==2) return parts
  const x=Math.min(...pair.map(p=>p.x)),y=Math.min(...pair.map(p=>p.y))
  const w=Math.max(...pair.map(p=>p.x+p.image.width))-x
  const h=Math.max(...pair.map(p=>p.y+p.image.height))-y
  const image=surface(w,h)
  const ctx=image.getContext('2d',{willReadFrequently:true})
  for(const p of pair) ctx.drawImage(p.image,p.x-x,p.y-y)
  const first=pair[0]
  const grip={x:first.grip.x+first.x-x,y:first.grip.y+first.y-y}
  return parts.filter(p=>p!==pair[1]).map(p=>p===first?{image,x,y,grip,id:'m'+ids.join('_')}:p)
}

// Cuts live in source coordinates, independent of preview scale and stage rotation.
export function split(parts, cut) {
  if(cut.merge) return combine(parts,cut.merge)
  const result = []
  for (const part of parts) {
    if (cut.id && cut.id !== part.id) {
      result.push(part)
      continue
    }
    const {image,x,y,id} = part
    const {width:w,height:h} = image
    const ctx = image.getContext('2d',{willReadFrequently:true})
    const pixels = ctx.getImageData(0,0,w,h)
    const groups = new Uint32Array(w*h)
    let low=0, high=w*h
    const [a,b] = cut.points
    let map
    if(cut.island) {
      const u=Math.floor(a.x-x),v=Math.floor(a.y-y)
      if(u<0 || u>=w || v<0 || v>=h) {
        result.push(part)
        continue
      }
      map=island(pixels.data,w,h,v*w+u)
    } else if(!cut.line) {
      const mask = surface(w,h).getContext('2d')
      mask.translate(-x,-y)
      for (const p of cut.points) mask.lineTo(p.x,p.y)
      mask.fill('evenodd')
      map=mask.getImageData(0,0,w,h).data
    }
    for(let i=0;i<w*h;i++) {
      if (!pixels.data[i*4+3]) continue
      const side = map ? map[cut.island?i:i*4+3]>=128 :
        (i%w+x+.5-a.x)*(b.y-a.y) > (Math.floor(i/w)+y+.5-a.y)*(b.x-a.x)
      if(side) groups[--high]=i
      else groups[low++]=i
    }
    if (low<10 || groups.length-high<10) {
      result.push(part)
      continue
    }
    const source = new Uint32Array(pixels.data.buffer)
    const halves=[groups.subarray(0,low),groups.subarray(high)]
    halves.forEach((group,index)=>{
      let left=w,top=h,right=0,bottom=0
      for (const i of group) {
        const u=i%w,v=Math.floor(i/w)
        left=Math.min(left,u)
        top=Math.min(top,v)
        right=Math.max(right,u)
        bottom=Math.max(bottom,v)
      }
      const tile = surface(right-left+1,bottom-top+1)
      const dest = tile.getContext('2d',{willReadFrequently:true})
      const data = dest.createImageData(tile.width,tile.height)
      const out = new Uint32Array(data.data.buffer)
      let grip, best=Infinity
      for(const i of group) {
        const u=i%w-left,v=Math.floor(i/w)-top
        out[v*tile.width+u]=source[i]
        const distance=(u-tile.width/2)**2+(v-tile.height*.22)**2
        if(distance<best) {
          best=distance
          grip={x:u,y:v}
        }
      }
      dest.putImageData(data,0,0)
      result.push({id:id+index,x:x+left,y:y+top,image:tile,grip})
    })
  }
  return result
}

export function initialParts(image, cuts) {
  const root={id:'p',image,x:0,y:0,grip:{x:image.width/2,y:image.height/2}}
  return cuts.reduce(split,[root])
}

export const demoCuts = [
  [[540,0],[540,1200]], [[0,700],[1080,700]], [[0,395],[1080,395]]
].map(pair=>({line:true,points:pair.map(([x,y])=>({x,y}))}))

export async function loadArt(file) {
  const img = new Image()
  img.src = URL.createObjectURL(file)
  try {
    await img.decode()
    const scale=Math.min(1,2160/img.width,2560/img.height)
    const canvas=surface(Math.max(1,Math.round(img.width*scale)),Math.max(1,Math.round(img.height*scale)))
    canvas.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,canvas.width,canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
