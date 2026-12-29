const TAU = 2 * Math.PI;
const MAX_PARTICLES = 240;
export const PARTICLE_RESOLUTION = 2;
export const PARTICLE_DEFAULTS = { density: 100, size: 100, range: 100 };
const random = (min, max) => min + Math.random() * (max - min);

// Distances are in stage pixels, independent of preview zoom and recording resolution.
export const PARTICLE_STYLES = {
  sparkle: {
    label: 'Sao', colors: ['#ffcb38', '#fff7ad', '#7deaff', '#ffffff'],
    spacing: 5, radius: 10, life: 720, lift: 42, fall: 48, sway: 3, spin: 1.5,
  },
  dust: {
    label: 'Bụi', colors: ['#fff5d6', '#ffffff', '#c5e6ff'],
    spacing: 3, radius: 5, life: 560, lift: 17, fall: 36, sway: 4, spin: 0,
  },
  heart: {
    label: 'Tim', colors: ['#ff3264', '#ff73b6', '#ff887d'],
    spacing: 11, radius: 11, life: 960, lift: 100, fall: 10, sway: 8, spin: 0.55,
  },
  bubble: {
    label: 'Bong bóng', colors: ['#77e5ff', '#ffb1ed', '#9affde'],
    spacing: 12, radius: 13, life: 1100, lift: 82, fall: -38, sway: 10, spin: 0,
  },
  leaf: {
    label: 'Lá thu', colors: ['#ff8626', '#ff5036', '#ffc82c'],
    spacing: 11, radius: 13, life: 1100, lift: 34, fall: 125, sway: 15, spin: 4,
  },
  petal: {
    label: 'Cánh hoa', colors: ['#ff8eb2', '#ffbacc', '#ffe0ed'],
    spacing: 9, radius: 11, life: 1160, lift: 55, fall: 122, sway: 18, spin: 3,
  },
  confetti: {
    label: 'Pháo giấy', colors: ['#fc3266', '#38d2ff', '#ffce15', '#56eb94', '#bc83ff'],
    spacing: 6, radius: 9, life: 910, lift: 124, fall: 210, sway: 6, spin: 9,
  },
  butterfly: {
    label: 'Bươm bướm', colors: ['#6be8ff', '#fa8ee7', '#ba99ff', '#ffbd61'],
    spacing: 23, radius: 15, life: 1480, lift: 138, fall: 16, sway: 24, spin: 0.45,
  },
  snow: {
    label: 'Bông tuyết', colors: ['#b4efff', '#f4fcff', '#a4caff'],
    spacing: 10, radius: 10, life: 1550, lift: -24, fall: 98, sway: 14, spin: 2.4,
  },
  firefly: {
    label: 'Đom đóm', colors: ['#e1ff53', '#ffd64a', '#95ff8b'],
    spacing: 12, radius: 11, life: 1650, lift: 84, fall: 17, sway: 19, spin: 0,
  },
  meteor: {
    label: 'Sao băng', colors: ['#56deff', '#ac87ff', '#ff90ce', '#72ffe2'],
    spacing: 14, radius: 14, life: 630, lift: 46, fall: 58, sway: 0, spin: 0,
  },
};

// Rasterize each shape and color once. The same sprites are used by the picker.
const sprites = new Map();
export function getParticleSprite(kind, color) {
  const key = kind + color;
  if (sprites.has(key)) return sprites.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.translate(48, 48);
  ctx.scale(24, 24);
  ctx.lineWidth = 0.09;
  ctx.lineCap = 'round';
  ctx.fillStyle = color;
  const dot = (x, y, r, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  };

  if (kind === 'butterfly') {
    const wing = new Path2D('M0 0 C.44 -1.05 1.44 -1.19 1.05 -.36 Q.96 -.08 .63 .04 C1.25 .31 .53 1.15 .19 .52Z');
    const tint = ctx.createLinearGradient(0, 0, 1, -0.5);
    tint.addColorStop(0, '#fff');
    tint.addColorStop(0.58, color);
    tint.addColorStop(1, '#814dde');
    ctx.strokeStyle = '#482069';
    ctx.lineWidth = 0.08;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = tint;
      ctx.fill(wing);
      ctx.stroke(wing);
      ctx.stroke(new Path2D('M0 -.24 Q.03 -.58 .26 -.71 M.05 0 L.64 .04'));
      dot(0.88, -0.58, 0.1, '#fff');
      dot(0.58, 0.34, 0.1, '#fff');
      ctx.restore();
    }
    ctx.lineWidth = 0.16;
    ctx.stroke(new Path2D('M0 -.32 V.36'));
  } else if (kind === 'snow') {
    const branch = new Path2D('M0 0 V-1.08 M-.3 -.78 L0 -.5 L.3 -.78');
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      ctx.lineWidth = 0.23;
      ctx.strokeStyle = '#4298e199';
      ctx.stroke(branch);
      ctx.lineWidth = 0.14;
      ctx.strokeStyle = color;
      ctx.stroke(branch);
    }
    dot(0, 0, 0.2, '#fff');
  } else if (kind === 'firefly') {
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 2);
    halo.addColorStop(0, '#fffff0');
    halo.addColorStop(0.19, color);
    halo.addColorStop(0.44, color + '70');
    halo.addColorStop(1, color + '00');
    dot(0, 0, 2, halo);
    dot(0, 0, 0.27, '#ffffdd');
    dot(-0.32, -0.42, 0.19, '#ffffffc0');
    dot(0.32, -0.42, 0.19, '#ffffffc0');
  } else if (kind === 'meteor') {
    const trail = ctx.createLinearGradient(-2, 0, 1, 0);
    trail.addColorStop(0, color + '00');
    trail.addColorStop(0.66, color);
    trail.addColorStop(1, '#fff');
    ctx.fillStyle = trail;
    ctx.fill(new Path2D('M-2 0 L1 -.44 Q1.6 0 1 .44Z'));
    ctx.fillStyle = '#ffffffcc';
    ctx.fill(new Path2D('M-.85 0 L1 -.11 V.11Z'));
    ctx.translate(1, 0);
    const head = new Path2D('M0 -.88 L.2 -.2 L.88 0 L.2 .2 L0 .88 L-.2 .2 L-.88 0 L-.2 -.2Z');
    ctx.strokeStyle = color;
    ctx.stroke(head);
    ctx.fillStyle = '#fff';
    ctx.fill(head);
  } else if (kind === 'sparkle' || kind === 'dust') {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 2);
    glow.addColorStop(0, color);
    glow.addColorStop(0.35, color + '66');
    glow.addColorStop(1, color + '00');
    dot(0, 0, 2, glow);
    if (kind === 'sparkle') {
      const star = new Path2D('M0 -1.23 Q.12 -.12 1 0 Q.12 .12 0 1.23 Q-.12 .12 -1 0 Q-.12 -.12 0 -1.23Z');
      ctx.fillStyle = color;
      ctx.fill(star);
      ctx.scale(0.65, 0.65);
      ctx.fillStyle = '#fff';
      ctx.fill(star);
    } else {
      dot(0, 0, 0.54, color);
    }
  } else if (kind === 'bubble') {
    const tint = ctx.createLinearGradient(-0.5, -1, 0.5, 1);
    tint.addColorStop(0, '#ffffff99');
    tint.addColorStop(0.45, color + '14');
    tint.addColorStop(1, color + 'aa');
    dot(0, 0, 0.94, tint);
    ctx.strokeStyle = '#ffffffed';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 0.72, 0.6, 1.65);
    ctx.strokeStyle = color;
    ctx.stroke();
    dot(-0.36, -0.47, 0.19, '#fff');
    dot(-0.63, -0.13, 0.08, '#fff');
  } else if (kind === 'confetti') {
    ctx.fillRect(-0.8, -0.36, 1.6, 0.72);
    ctx.fillStyle = '#ffffff70';
    ctx.fillRect(-0.8, -0.36, 1.6, 0.14);
  } else {
    const paths = {
      heart: 'M0 .96 C-.22 .76 -1 .25 -1 -.32 C-1 -.98 -.31 -1.1 0 -.6 C.31 -1.1 1 -.98 1 -.32 C1 .25 .22 .76 0 .96Z',
      leaf: 'M-1 .48 Q-.81 -.86 1 -.55 Q.84 .84 -1 .48Z',
      petal: 'M0 1 C-1.1 .28 -.89 -1.55 -.08 -.72 C.88 -1.54 1 .48 0 1Z',
    };
    const path = new Path2D(paths[kind]);
    const tint = ctx.createLinearGradient(-0.4, -1, 0.5, 1);
    tint.addColorStop(0, '#fff');
    tint.addColorStop(0.42, color);
    tint.addColorStop(1, kind === 'leaf' ? '#bd4213' : '#ed3974');
    ctx.fillStyle = tint;
    ctx.fill(path);
    ctx.strokeStyle = '#ffffffb0';
    ctx.stroke(path);
    if (kind === 'heart') dot(-0.55, -0.45, 0.14, '#fff');
    else ctx.stroke(new Path2D(kind === 'leaf' ? 'M-1.15 .57 L.57 -.32' : 'M0 .86 Q-.26 .12 -.1 -.34'));
  }
  sprites.set(key, canvas);
  return canvas;
}

export function createStoryParticles(canvas, kind) {
  const style = PARTICLE_STYLES[kind];
  const ctx = canvas.getContext('2d');
  const particles = [];
  const flutter = kind === 'leaf' || kind === 'petal' || kind === 'confetti';
  let frame = 0;
  let remainder = 0;
  let lastTime = 0;

  function clear() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    particles.length = 0;
    remainder = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(PARTICLE_RESOLUTION, PARTICLE_RESOLUTION);
    let live = 0;
    for (const p of particles) {
      // Absolute age keeps the trajectory identical at 30, 60 and 120 Hz.
      const t = Math.max(0, (now - p.born) / p.life);
      if (t >= 1) continue;
      particles[live++] = p;
      const travel = kind === 'meteor' ? t : 1 - (1 - t) ** 3;
      const sway = Math.sin(t * 8 + p.phase) * Math.sin(t * Math.PI);
      const x = p.x + p.dx * travel + p.range * style.sway * sway;
      let y = p.y + p.dy * travel + p.range * t * (style.fall * t - style.lift);
      const fade = Math.min(1, (1 - t) * 2);
      let pulse = kind === 'sparkle' ? 0.81 + 0.19 * Math.cos(t * 15 + p.phase) : 1;
      if (kind === 'firefly') {
        y += p.range * 11 * Math.sin(t * 13 + p.phase) * Math.sin(t * Math.PI);
        pulse = 0.68 + 0.32 * Math.sin(t * 17 + p.phase);
      }
      const size = p.size * pulse * (0.7 + 0.3 * Math.min(t * 9, 1)) * Math.sqrt(fade);
      ctx.save();
      ctx.globalAlpha = fade * pulse * (kind === 'dust' ? 0.75 : 1);
      ctx.translate(x, y);
      if (kind === 'meteor') {
        // Point the tail opposite the instantaneous direction of the arc.
        ctx.rotate(Math.atan2(p.dy + p.range * (2 * style.fall * t - style.lift), p.dx));
        ctx.translate(-size, 0);
      } else if (kind === 'butterfly') {
        ctx.rotate(p.angle + p.spin * t + sway * 0.7);
        ctx.scale(0.26 + 0.74 * Math.abs(Math.cos(t * 25 + p.phase)), 1);
      } else {
        ctx.rotate(p.angle + p.spin * t + (flutter ? sway * 0.6 : 0));
      }
      if (flutter) ctx.scale(1, 0.18 + 0.82 * Math.abs(Math.cos(t * 10 + p.phase)));
      ctx.drawImage(p.sprite, -size * 2, -size * 2, size * 4, size * 4);
      ctx.restore();
    }
    ctx.restore();
    particles.length = live;
    frame = live ? requestAnimationFrame(draw) : 0;
  }

  function emit(from, to, brushSize, settings, start) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (!start && !distance) return;
    const now = performance.now();
    const elapsed = start ? 0 : Math.min(60, now - lastTime);
    lastTime = now;
    const speed = Math.min(1, distance / Math.max(1, elapsed * 1.5));
    const spacing = style.spacing * 100 / settings.density;
    // Carry the fractional gap across pointer events, even for very slow strokes.
    const gap = spacing - remainder;
    const count = start ? Math.ceil(42 / spacing) : Math.floor((distance + remainder) / spacing);
    remainder = start ? 0 : (distance + remainder) % spacing;
    const limit = Math.min(count, MAX_PARTICLES);
    for (let i = 0; i < limit; i++) {
      const u = start ? 0 : count > limit ? (i + 0.5) / limit : (gap + i * spacing) / distance;
      const angle = start ? TAU * (i + Math.random()) / limit : random(0, TAU);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const radius = brushSize * random(0.09, 0.46);
      const range = settings.range / 100 * random(0.68, 1.2);
      const drift = kind === 'meteor'
        ? range * random(98, 154)
        : range * random(14, 42) * (1 + speed * 0.65);
      const back = range * speed * random(8, 34) / (distance || 1);
      const mote = kind === 'sparkle' && Math.random() < 0.38;
      const color = style.colors[Math.floor(Math.random() * style.colors.length)];
      particles.push({
        sprite: getParticleSprite(mote ? 'dust' : kind, color),
        born: now - (1 - u) * elapsed,
        life: style.life * random(0.7, 1.15),
        x: from.x + dx * u + cos * radius,
        y: from.y + dy * u + sin * radius,
        dx: cos * drift - dx * back,
        dy: sin * drift * (flutter ? 0.85 : 0.55) - dy * back,
        range,
        size: style.radius * settings.size / 100 * random(0.52, 1.18) * (mote ? 0.37 : 1),
        phase: random(0, TAU),
        angle: flutter ? random(0, TAU) : random(-0.35, 0.35),
        spin: style.spin * random(0.5, 1.3) * (Math.random() < 0.5 ? 1 : -1),
      });
    }
    if (particles.length > MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES);
    if (!frame && particles.length) frame = requestAnimationFrame(draw);
  }

  return { emit, clear };
}
