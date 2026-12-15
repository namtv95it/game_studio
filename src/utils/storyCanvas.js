import { sceneAt } from './storyTimeline';

export const WIDTH = 540;
export const HEIGHT = 960;
const RESOLUTION = 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => x * x * (3 - 2 * x);

function makeSurface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * RESOLUTION);
  canvas.height = Math.round(height * RESOLUTION);
  const ctx = canvas.getContext('2d');
  ctx.scale(RESOLUTION, RESOLUTION);
  return ctx;
}

async function loadImage(url) {
  if (!url) return null;
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function fitImage(ctx, image, width, height, fit = 'cover') {
  const xScale = width / image.naturalWidth;
  const yScale = height / image.naturalHeight;
  const scale = fit === 'contain' ? Math.min(xScale, yScale) : Math.max(xScale, yScale);
  const w = fit === 'fill' ? width : image.naturalWidth * (fit === 'original' ? 1 : scale);
  const h = fit === 'fill' ? height : image.naturalHeight * (fit === 'original' ? 1 : scale);
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
}

// Rasterize the existing CSS pattern once, before recording any frames.
async function makeBackground(background) {
  const ctx = makeSurface(WIDTH, HEIGHT);
  const { stageBgColor, currentPattern, patternOpacity, stageBgImageSettings: s } = background;
  ctx.fillStyle = stageBgColor;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const hasPhoto = background.stageBgType === 'image' && background.stageBgImage;
  if (hasPhoto) {
    const photo = await loadImage(background.stageBgImage);
    ctx.save();
    ctx.translate(WIDTH / 2, HEIGHT / 2);
    ctx.rotate((s.rotation || 0) * Math.PI / 180);
    ctx.translate(s.offsetX || 0, s.offsetY || 0);
    ctx.scale(s.scale / 100 * (s.flipX ? -1 : 1), s.scale / 100 * (s.flipY ? -1 : 1));
    ctx.translate(-WIDTH / 2, -HEIGHT / 2);
    ctx.globalAlpha = s.opacity / 100;
    ctx.filter = 'brightness(' + s.brightness + '%) contrast(' + s.contrast +
      '%) blur(' + s.blur * RESOLUTION + 'px) grayscale(' + s.grayscale + '%)';
    fitImage(ctx, photo, WIDTH, HEIGHT, s.fit);
    ctx.restore();
  }
  if ((!hasPhoto || s.overlayPattern) && currentPattern && currentPattern.id !== 'none') {
    const surface = document.createElement('div');
    surface.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    Object.assign(surface.style, currentPattern.style, {
      width: '100%', height: '100%',
      opacity: clamp((currentPattern.style.opacity ?? 1) * patternOpacity / 50 * (hasPhoto ? 0.6 : 1)),
      filter: stageBgColor === '#0f172a' ? 'invert(1) brightness(0.6)' : 'none',
    });
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 540 960">' +
      '<foreignObject width="540" height="960">' + surface.outerHTML + '</foreignObject></svg>';
    const pattern = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    ctx.drawImage(pattern, 0, 0, WIDTH, HEIGHT);
  }
  const tint = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  tint.addColorStop(0, 'rgba(0,0,0,0.10)');
  tint.addColorStop(1, 'rgba(0,0,0,0.20)');
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  return ctx.canvas;
}

function drawTitle(ctx, width, height, style) {
  const { intro, theme } = style;
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, intro.bg);
  gradient.addColorStop(1, '#4f46e5');
  ctx.fillStyle = intro.paper ? theme.bg : intro.template === 'gradient' ? gradient : intro.bg;
  ctx.fillRect(0, 0, width, height);
  const y = height * ({ top: 0.25, center: 0.5, bottom: 0.75 }[intro.align] ?? 0.5);
  ctx.fillStyle = intro.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = intro.weight + ' ' + intro.size + 'px sans-serif';
  const words = intro.transform === 'capitalize'
    ? intro.title.replace(/(^|\s)\S/g, word => word.toUpperCase())
    : intro.title;
  const label = intro.transform === 'uppercase' ? words.toUpperCase()
    : intro.transform === 'lowercase' ? words.toLowerCase() : words;
  if (intro.template === 'comic') {
    ctx.strokeStyle = '#101827';
    ctx.lineWidth = 5;
    ctx.strokeText(label, width / 2, y - (intro.subSize + intro.gap) / 2, width - 24);
  }
  ctx.fillText(label, width / 2, y - (intro.subSize + intro.gap) / 2, width - 24);
  ctx.font = '600 ' + intro.subSize + 'px sans-serif';
  ctx.fillText(intro.subtitle, width / 2, y + (intro.size + intro.gap) / 2, width - 24);
}

function cutCard(image, panel, width, height, style) {
  const ctx = makeSurface(width, height);
  const pad = style.paper ? 10 : 0;
  const innerWidth = width - 2 * pad;
  const innerHeight = height - (style.paper ? 8 : 0);
  if (style.paper) {
    ctx.fillStyle = style.theme.bg;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.translate(pad, style.paper ? 4 : 0);
  ctx.beginPath();
  ctx.roundRect(0, 0, innerWidth, innerHeight, style.round ? 9 : 0);
  ctx.clip();
  if (panel.isBlank) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, innerWidth, innerHeight);
  } else if (panel.isChannelIntroText) {
    drawTitle(ctx, innerWidth, innerHeight, style);
  } else {
    fitImage(ctx, image, innerWidth, innerHeight);
  }
  if (style.borderWidth) {
    ctx.strokeStyle = style.borderColor;
    ctx.lineWidth = style.borderWidth * 2;
    if (style.borderStyle === 'dashed') ctx.setLineDash([8, 4]);
    if (style.borderStyle === 'dotted') ctx.setLineDash([2, 3]);
    ctx.stroke();
    if (style.borderStyle === 'double' && style.borderWidth >= 3) {
      ctx.lineWidth = style.borderWidth / 3;
      ctx.strokeStyle = style.theme.bg;
      const inset = style.borderWidth / 2;
      ctx.strokeRect(inset, inset, innerWidth - inset * 2, innerHeight - inset * 2);
    }
  }
  if (style.crease) {
    ctx.fillStyle = style.theme.foldShadow;
    ctx.fillRect(0, innerHeight / 2, innerWidth, 1);
  }
  return ctx.canvas;
}

function prepareDivider(width, gap, divider) {
  if (!divider.show || !divider.text.trim() || gap <= 0) return null;
  const ctx = makeSurface(width, gap);
  const icon = { youtube: '▶', facebook: 'f', tiktok: '♪', instagram: '◎' }[divider.icon];
  const text = (icon ? icon + '  ' : '') + divider.text.trim();
  const size = Math.min(gap, divider.size);
  ctx.translate(0, gap / 2);
  ctx.fillStyle = ctx.strokeStyle = divider.color;
  ctx.globalAlpha = divider.opacity;
  ctx.font = 'bold ' + size + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, 0, width - 20);
  const sideWidth = (width - ctx.measureText(text).width) / 2 - 8;
  if (sideWidth < 16) return ctx.canvas;
  const mark = { dots: '•', stars: '✦', custom: divider.custom }[divider.decor];
  if (mark) {
    const step = Math.max(1, ctx.measureText(mark + ' ').width);
    const count = divider.repeat ? Math.floor((sideWidth - 8) / step) : divider.decor === 'custom' ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const x = sideWidth - (i + 0.5) * step;
      ctx.fillText(mark, x, 0);
      ctx.fillText(mark, width - x, 0);
    }
  } else if (divider.decor === 'solid' || divider.decor === 'dashed') {
    ctx.globalAlpha *= 0.5;
    if (divider.decor === 'dashed') ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(sideWidth, 0);
    ctx.moveTo(width - sideWidth, 0);
    ctx.lineTo(width - 10, 0);
    ctx.stroke();
  }
  return ctx.canvas;
}

export async function prepareStory(panels, style, background) {
  const [backdrop, hand, images] = await Promise.all([
    makeBackground(background), loadImage(style.hand.src), Promise.all(panels.map(p => loadImage(p.image))),
  ]);
  const width = Math.round((WIDTH - 16) * style.width / 100);
  const height = Math.round((width - (style.paper ? 20 : 0)) / style.aspect / 2) * 2 + (style.paper ? 8 : 0);
  const cards = panels.map((panel, i) => cutCard(images[i], panel, width, height, style));
  const divider = style.paper && prepareDivider(width, style.gap, style.divider);
  return { backdrop, hand, cards, width, height, style, divider };
}

function drawCaption(ctx, caption, width, height, c) {
  if (!c.show || !caption?.trim()) return;
  ctx.save();
  ctx.font = 'bold ' + c.size + 'px sans-serif';
  const lines = [];
  for (const paragraph of caption.trim().split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? line + ' ' + word : word;
      if (line && ctx.measureText(candidate).width > width - 44) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  const lineHeight = c.size * 1.35;
  const boxWidth = Math.min(width - 12, Math.max(...lines.map(line => ctx.measureText(line).width)) + 24);
  const boxHeight = lines.length * lineHeight + 12;
  const y = c.position === 'top' ? c.offset : height - boxHeight - c.offset;
  ctx.translate(width / 2, y);
  ctx.beginPath();
  ctx.roundRect(-boxWidth / 2, 0, boxWidth, boxHeight, c.radius);
  ctx.fillStyle = c.bg;
  ctx.globalAlpha *= c.type === 'outline' ? Math.min(0.35, c.opacity) : c.opacity;
  ctx.fill();
  ctx.globalAlpha = 1;
  if (c.type === 'comic' || c.type === 'outline') {
    ctx.strokeStyle = c.type === 'comic' ? '#0f172a' : '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = c.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, 0, 6 + (i + 0.5) * lineHeight, boxWidth - 16));
  ctx.restore();
}

function drawStrip(ctx, story, index, gap, progress = 0) {
  const { cards, width, height, style } = story;
  const half = height / 2;
  let y = height;
  for (let i = index + 1; i < cards.length && y < HEIGHT + half; i++) {
    const top = cards[i].height / 2;
    const remaining = i === index + 1 ? 1 - progress : 1;
    const space = gap * remaining;
    if (style.paper && space > 0) {
      ctx.fillStyle = style.theme.bg;
      ctx.fillRect(0, y, width, space + 1);
      if (story.divider) {
        ctx.save();
        ctx.globalAlpha *= remaining;
        ctx.drawImage(story.divider, 0, y, width, space);
        ctx.restore();
      }
    }
    y += space;
    ctx.drawImage(cards[i], 0, top, cards[i].width, top, 0, y, width, half);
    const shadow = ctx.createLinearGradient(0, y, 0, y + 14);
    shadow.addColorStop(0, style.theme.foldShadow);
    shadow.addColorStop(1, 'transparent');
    ctx.fillStyle = shadow;
    ctx.save();
    ctx.globalAlpha *= remaining;
    ctx.fillRect(0, y, width, 14);
    ctx.restore();
    y += half;
  }
}

// Project thin horizontal or vertical strips onto the turning leaf.
// The hinge stays pinned while the free edge moves toward the viewer.
function turnLeaf(ctx, card, width, height, progress, horizontal) {
  const angle = Math.PI * progress;
  const front = progress < 0.5;
  const length = horizontal ? width : height / 2;
  const span = horizontal ? height : width;
  const strips = 44;
  const depth = Math.sin(angle);
  const projected = Math.abs(Math.cos(angle)) * length;
  if (projected < 0.5) return;
  for (let i = 0; i < strips; i++) {
    const u = i / strips;
    const v = (i + 1) / strips;
    const offset = (u + v) / 2;
    const scale = 1 + depth * (horizontal ? offset : 1 - offset) * 0.12;
    const cross = span * (1 - scale) / 2;
    const stripWidth = projected / strips + 0.55;
    if (horizontal) {
      const x = (front ? u : 1 - v) * projected;
      const source = (front ? u : 1 - v) * card.width;
      ctx.drawImage(card, source, 0, card.width / strips, card.height, x, cross, stripWidth, span * scale);
    } else {
      const y = front ? length - (1 - u) * projected : length + (1 - v) * projected;
      const source = (front ? u : 1 - v) * card.height / 2;
      ctx.drawImage(card, 0, source, card.width, card.height / (2 * strips), cross, y, span * scale, stripWidth);
    }
  }
  const shade = horizontal ? ctx.createLinearGradient(0, 0, projected, 0)
    : ctx.createLinearGradient(0, length, 0, length + (front ? -projected : projected));
  shade.addColorStop(0, 'rgba(19,12,24,' + depth * 0.48 + ')');
  shade.addColorStop(1, 'rgba(255,255,255,' + depth * 0.15 + ')');
  ctx.fillStyle = shade;
  if (horizontal) ctx.fillRect(0, 0, projected, height);
  else ctx.fillRect(0, front ? length - projected : length, width, projected);
}

function transition(ctx, story, scene, p) {
  const { cards, width, height, style } = story;
  const { index } = scene;
  const card = cards[index];
  const next = cards[index + 1];
  const half = height / 2;
  const gap = style.gap;
  if (scene.transition === 'fold') {
    ctx.save();
    ctx.translate(0, -half * p);
    const bottom = card.height / 2;
    ctx.drawImage(card, 0, bottom, card.width, bottom, 0, half, width, half);
    drawStrip(ctx, story, index, gap, p);
    turnLeaf(ctx, p < 0.5 ? card : next, width, height, p, false);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.globalAlpha = 1 - p;
  drawStrip(ctx, story, index, gap);
  ctx.globalAlpha = p;
  drawStrip(ctx, story, index + 1, gap);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.drawImage(next, 0, 0, width, height);
  if (scene.transition === 'pull') {
    ctx.drawImage(next, 0, height * (1 - p), width, height);
    ctx.drawImage(card, 0, -height * p, width, height);
  } else if (scene.transition === 'book') {
    turnLeaf(ctx, card, width, height, p / 2, true);
  } else if (scene.transition === 'open') {
    const center = card.width / 2;
    const visible = (1 - p) * width / 2;
    ctx.drawImage(card, 0, 0, center, card.height, 0, 0, visible, height);
    ctx.drawImage(card, center, 0, center, card.height, width - visible, 0, visible, height);
  } else {
    ctx.globalAlpha = 1 - p;
    ctx.drawImage(card, 0, 0, width, height);
  }
  ctx.restore();
}

function drawWeather(ctx, effect, time, alpha) {
  if (effect === 'none' || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (effect === 'light') {
    const x = WIDTH * (0.4 + 0.36 * Math.sin(time * 1.1));
    const beam = ctx.createRadialGradient(x, 0, 10, x, 0, 520);
    beam.addColorStop(0, '#fff9cecc');
    beam.addColorStop(0.5, '#ffc97847');
    beam.addColorStop(1, '#ffa33b00');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  } else {
    const rain = effect === 'rain';
    ctx.fillStyle = '#fffffff0';
    ctx.strokeStyle = '#d1ecff';
    for (let i = 0; i < 88; i++) {
      const size = 0.4 + (i * 31 % 61) / 40;
      const y = (i * 227 + time * (rain ? 590 : 55) * size) % 1020 - 30;
      const x = (i * 197 + (rain ? -y * 0.22 : Math.sin(time + i) * 21) + 600) % 590 - 25;
      ctx.globalAlpha = alpha * (0.25 + size * 0.22);
      ctx.beginPath();
      if (rain) {
        ctx.lineWidth = size * 0.7;
        ctx.moveTo(x, y);
        ctx.lineTo(x - size * 3.5, y + size * 16);
        ctx.stroke();
      } else {
        ctx.arc(x, y, size * 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawHand(ctx, story, scene, time, p) {
  const { hand, style, width, height } = story;
  if (!hand || scene.transition === 'fade') return;
  const elapsed = time - scene.start;
  const enter = clamp(1 - (scene.turnStart - time) / Math.min(0.55, scene.hold));
  if (enter === 0) return;
  const swing = Math.sin(p * Math.PI);
  const { size, flipX, flipY, rotation } = style.hand;
  const press = scene.transition === 'pull' ? 1 : 2;
  const frame = elapsed < scene.hold ? 0 : press;
  const frameWidth = hand.naturalWidth / 3;
  let x = width * (0.84 - 0.08 * swing + 0.04 * Math.sin(scene.index * 1.7));
  let y = height * (0.12 + 0.38 * p);
  if (scene.transition === 'pull') y = height * (0.88 - 0.72 * p);
  if (scene.transition === 'book') {
    x = width * (0.95 - 0.87 * p);
    y = height * (0.45 + swing * 0.11);
  }
  if (scene.transition === 'open') {
    x = width * (0.5 + 0.48 * p);
    y = height / 2;
  }
  // Decaying overshoot on contact, then lift and release the sheet.
  const approach = 1 - ease(enter);
  x += size * (1.18 * approach - 0.06 * Math.sin(enter * Math.PI));
  y += size * (approach * 0.8 - 0.07 * Math.sin(enter * 2 * Math.PI));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation * Math.PI / 180 + 0.23 * swing - approach * 0.32);
  const scale = 1 - swing * 0.09;
  ctx.scale(flipX ? -scale : scale, flipY ? -scale : scale);
  ctx.globalAlpha = ease(enter) * (1 - ease(clamp((p - 0.76) / 0.24)));
  ctx.shadowColor = '#140c2480';
  ctx.shadowBlur = 9 + 12 * approach;
  ctx.shadowOffsetY = 6 + 8 * approach;
  const [anchorX, anchorY] = style.hand.anchors?.[frame] ?? [0.5, 0.45];
  ctx.drawImage(hand, frame * frameWidth, 0, frameWidth, hand.naturalHeight, -size * anchorX, -size * anchorY, size, size);
  ctx.restore();
}

function moveEnding(ctx, width, height, ending, elapsed) {
  const phase = elapsed / ending.speed % 1;
  const wave = Math.sin(phase * 2 * Math.PI) * ending.intensity;
  const pulse = Math.sin(phase * Math.PI) ** 2 * ending.intensity;
  const beat = (center, radius) => ease(clamp(1 - Math.abs(phase - center) / radius)) * ending.intensity;
  let scale = 1;
  ctx.translate(width / 2, height / 2);
  switch (ending.motion) {
    case 'pop': scale += 0.06 * beat(0.3, 0.3) - 0.02 * beat(0.65, 0.25); break;
    case 'pulse': scale += 0.06 * pulse; break;
    case 'wiggle': ctx.rotate(-0.044 * wave); scale += 0.03 * pulse; break;
    case 'heartbeat': scale += 0.075 * beat(0.15, 0.15) + 0.055 * beat(0.45, 0.18); break;
    case 'float': ctx.translate(0, -7 * pulse); scale += 0.025 * pulse; break;
    case 'jello': ctx.scale(1 + 0.05 * wave, 1 - 0.04 * wave); break;
  }
  ctx.scale(scale, scale);
  ctx.translate(-width / 2, -height / 2);
}

function drawEnding(ctx, width, height, ending, elapsed) {
  const { overlay, scale } = ending;
  const phase = elapsed / ending.period % 1;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = overlay === 'rainbow' ? 'hsl(' + (phase * 360) + ' 95% 65%)' : '#fbbf24';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 9);
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = (overlay === 'glow' ? 14 + 36 * Math.sin(phase * Math.PI) : 12) * scale;
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (overlay === 'ripple') {
    for (const p of [phase, (phase + 0.5) % 1]) {
      const inset = width * (0.02 - p * 0.11 * scale);
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeRect(inset, inset, width - 2 * inset, height - 2 * inset);
    }
  } else if (overlay === 'shine') {
    ctx.clip();
    const x = (width + height * 0.4 + 180) * phase - 90;
    const light = ctx.createLinearGradient(x - 80, 0, x + 80, 60);
    light.addColorStop(0, '#fff0');
    light.addColorStop(0.5, '#fff9');
    light.addColorStop(1, '#fff0');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);
  } else if (overlay === 'hearts' || overlay === 'confetti') {
    const heart = overlay === 'hearts';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < (heart ? 10 : 26); i++) {
      const p = (phase + i * 0.38197) % 1;
      const x = width * (i * 0.618 % 1);
      ctx.save();
      ctx.translate(x + Math.sin(p * Math.PI * 2 + i) * 12, heart ? height - 65 * p * scale : height * p);
      ctx.globalAlpha = Math.sin(Math.PI * p);
      ctx.scale(scale, scale);
      if (heart) {
        ctx.fillStyle = '#ff4683';
        ctx.fillText('♥', 0, 0);
      } else {
        ctx.rotate(i + p * 5);
        ctx.fillStyle = ['#fbbf24', '#22d3ee', '#fb7185', '#a78bfa'][i % 4];
        ctx.fillRect(-3, -5, 6, 10);
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

export function drawStory(canvas, story, timeline, time, showHand, animatedBackground) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const { width, height, cards, style } = story;
  const scene = sceneAt(timeline.scenes, time);
  const last = scene.index === cards.length - 1;
  const p = last ? 0 : ease(clamp((time - scene.turnStart) / scene.turn));
  const holdProgress = clamp((time - scene.start) / scene.hold);
  const camera = last ? ease(holdProgress) : Math.sin(Math.PI * holdProgress) ** 2;
  const zoom = 1 + (scene.zoom - 1) * camera;
  const ending = last && style.ending;
  const top = Math.min(style.margin, Math.max(0, HEIGHT - height - 12));
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.drawImage(story.backdrop, 0, 0, WIDTH, HEIGHT);
  if (animatedBackground?.width) {
    ctx.save();
    ctx.translate(WIDTH / 2, HEIGHT / 2);
    ctx.rotate(style.bgAngle * Math.PI / 180);
    ctx.drawImage(animatedBackground, -WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT);
    ctx.restore();
  }
  ctx.save();
  ctx.translate((WIDTH - width) / 2, top);
  if (p > 0) {
    transition(ctx, story, scene, p);
  } else {
    drawStrip(ctx, story, scene.index, style.gap);
    if (ending) moveEnding(ctx, width, height, ending, time - scene.start);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, style.round ? 10 : 0);
    ctx.clip();
    // Aim for the selected detail, clamping the pan so no empty edge enters the shot.
    const pan = focus => Math.max(1 - scene.zoom, Math.min(0, 0.5 - focus * scene.zoom / 100)) * camera;
    const panX = pan(scene.focusX) * width;
    const panY = pan(scene.focusY) * height;
    ctx.drawImage(cards[scene.index], panX, panY, width * zoom, height * zoom);
    ctx.restore();
    if (ending) drawEnding(ctx, width, height, ending, time - scene.start);
    drawCaption(ctx, scene.panel.caption, width, height, style.caption);
  }
  if (!last && showHand) drawHand(ctx, story, scene, time, p);
  ctx.restore();
  drawWeather(ctx, scene.weather, time, 1 - p);
  if (p > 0) drawWeather(ctx, timeline.scenes[scene.index + 1].weather, time, p);
}
