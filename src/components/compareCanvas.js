const colors = ['#ff5366', '#28e6ad']

export function box(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

export function label(ctx, value, x, y, size, fill, width) {
  ctx.fillStyle = fill
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 ' + size + 'px Arial, sans-serif'
  ctx.fillText(value, x, y, width)
}

// A collapsed layer cake and its finished counterpart for the initial preview.
function cake(ctx, messy) {
  const bg = ctx.createLinearGradient(0, 0, 940, 960)
  bg.addColorStop(0, messy ? '#ffcf9d' : '#d1fff1')
  bg.addColorStop(1, messy ? '#ff899c' : '#6fd4de')
  box(ctx, 0, 0, 1080, 960, 0, bg)
  box(ctx, 0, 660, 1080, 300, 0, '#ffffff51')
  box(ctx, 145, 715, 790, 48, 24, '#55304e33')
  box(ctx, 135, 675, 810, 60, 30, '#fffaf3')
  for (let i = 0; i < 3; i++) {
    ctx.save()
    ctx.translate(540 + (messy ? [0, -80, 119][i] : 0), 628 - i * (messy ? 90 : 131))
    if (messy) ctx.rotate([0, -.18, .32][i])
    const w = 315 - i * 46
    box(ctx, -w, -80, w * 2, 151, 26, messy ? '#744036' : '#df783b')
    box(ctx, -w, -60, w * 2, 104, 22, messy ? '#9e5940' : '#ffbb61')
    box(ctx, -w - 8, -96, w * 2 + 16, 70, 34, '#fff5da')
    for (let j = 0; j < 7; j++) {
      const x = (j - 3) * w * .28
      box(ctx, x - 23, -70, 46, messy ? 80 + j % 3 * 52 : 85 - j % 2 * 27, 23, '#fff5da')
      if (i === 2 && j % 2 === 0) {
        box(ctx, x - 33, -148, 66, 65, 31, '#ed234e')
        box(ctx, x - 17, -138, 17, 16, 8, '#ffadaa')
        box(ctx, x - 4, -169, 12, 27, 6, '#197853')
      }
    }
    ctx.restore()
  }
  if (messy) {
    for (let i = 0; i < 26; i++) {
      box(ctx, 124 + i * 131 % 818, 663 + i * 33 % 130, 12 + i % 5 * 9, 18, 8, i % 3 ? '#73372e' : '#fff4de')
    }
  }
}

export function renderComparison(ctx, panels, seconds, parallel, total, editing) {
  const first = panels[0].seconds
  panels.forEach(({ media, fit, caption }, i) => {
    ctx.save()
    ctx.translate(0, i * 960)
    ctx.beginPath()
    ctx.rect(0, 0, 1080, 960)
    ctx.clip()
    box(ctx, 0, 0, 1080, 960, 0, '#11182b')
    const reveal = editing || parallel || !i ? 1 : Math.min(1, Math.max(0, (seconds - first) / .28))
    if (reveal < 1) {
      label(ctx, '?', 540, 470, 330, '#34425e', 500)
      box(ctx, 350, 680, 380, 10, 5, '#34425e')
      box(ctx, 350, 680, 380 * Math.min(1, seconds / first), 10, 5, colors[1])
      ctx.beginPath()
      ctx.rect(0, 0, 1080, reveal * 960)
      ctx.clip()
    }
    if (reveal && media) {
      const { element, width, height } = media
      const scale = (fit ? Math.min : Math.max)(1080 / width, 960 / height)
      const w = width * scale, h = height * scale
      ctx.drawImage(element, (1080 - w) / 2, (960 - h) / 2, w, h)
    } else if (reveal) cake(ctx, !i)
    const title = caption.trim()
    if (title) {
      ctx.font = '900 54px Arial'
      const w = Math.min(860, ctx.measureText(title).width + 145)
      box(ctx, 46, 64, w, 98, 49, '#0a1126ed')
      box(ctx, 62, 80, 66, 66, 33, colors[i])
      ctx.strokeStyle = '#091426'
      ctx.lineWidth = 9
      ctx.lineCap = 'round'
      ctx.stroke(new Path2D(i ? 'M79 113 l11 12 22 -25' : 'M82 100 l26 26 M82 126 l26 -26'))
      label(ctx, title, 131 + (w - 121) / 2, 116, 54, 'white', w - 145)
    }
    ctx.restore()
  })
  box(ctx, 0, 951, 1080, 18, 0, '#0a1126')
  if (!editing) box(ctx, 0, 954, 1080 * seconds / total, 12, 0, seconds < first ? colors[0] : colors[1])
  box(ctx, 456, 904, 168, 112, 56, '#0a1126')
  label(ctx, 'VS', 540, 965, 66, 'white', 124)
}
