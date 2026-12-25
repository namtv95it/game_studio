import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { setUserStorageItem } from '../utils/userStorage';
import {
  Upload, RotateCcw, Shuffle, Play, Sliders, Image as ImageIcon,
  Eye, Volume2, VolumeX, Check, X as XIcon, Cable, GripVertical, ChevronUp, ChevronDown
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import { drawGrip } from './skeletonPlay';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';
import darkTexture from '../assets/dual-bar/nen-den-van-doc.webp';
import heroImg from '../assets/hero.png';
import correctSoundUrl from '../assets/sound/pivot-correct.mp3';
import incorrectSoundUrl from '../assets/sound/pivot-incorrect.mp3';

const STORAGE_META_KEY = 'string_half_match_meta_v2';
const STORAGE_IMG_KEY = 'string_half_match_img';
const STORAGE_SKEL_KEY = 'string_half_match_skel_img';
const STORAGE_HAND_KEY = 'string_half_match_hand_img';

function UnboundedScaleControl({ label, value, onChange, unit = '%', compact = false }) {
  const [dragCenter, setDragCenter] = useState(null);
  const [draftText, setDraftText] = useState(null);

  const activeCenter = dragCenter ?? value;
  const safeCenter = Math.max(2, Math.round(activeCenter));
  const halfSpan = Math.min(Math.max(60, Math.round(safeCenter * 0.6)), safeCenter - 1);
  const sliderMin = safeCenter - halfSpan;
  const sliderMax = safeCenter + halfSpan;

  const commitValue = (next) => {
    const clamped = Math.max(1, Math.round(next));
    onChange(clamped);
    setDragCenter(null);
    setDraftText(null);
  };

  return (
    <div className="flex flex-col gap-1">
      <div className={`flex items-center justify-between gap-1 ${compact ? 'text-[10px]' : 'text-[11px]'} text-slate-300`}>
        <span>{label}</span>
        <div className="flex items-center gap-0.5">
          <input
            type="number"
            min={1}
            value={draftText ?? String(value)}
            onFocus={() => setDraftText(String(value))}
            onChange={(e) => {
              const raw = e.target.value;
              setDraftText(raw);
              const num = Number(raw);
              if (raw.trim() !== '' && !Number.isNaN(num) && num >= 1) {
                onChange(Math.round(num));
              }
            }}
            onBlur={() => {
              const num = Number(draftText ?? value);
              const valid = (draftText ?? '').trim() !== '' && !Number.isNaN(num) && num >= 1 ? num : value;
              commitValue(valid);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className={`w-12 px-1 py-0.5 rounded bg-slate-800 border border-slate-700 text-right font-mono ${
              compact ? 'text-[10px]' : 'text-[11px]'
            } text-sky-300 focus:outline-none focus:border-sky-400`}
          />
          <span className="font-mono text-[10px] text-slate-400">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={sliderMin}
        max={sliderMax}
        value={Math.max(sliderMin, Math.min(sliderMax, value))}
        onPointerDown={() => {
          setDragCenter(value);
        }}
        onChange={(e) => {
          const v = Number(e.target.value);
          onChange(v);
        }}
        onPointerUp={(e) => commitValue(Number(e.currentTarget.value))}
        onTouchEnd={(e) => commitValue(Number(e.currentTarget.value))}
        onKeyUp={(e) => commitValue(Number(e.currentTarget.value))}
        className="accent-sky-400 cursor-pointer"
      />
    </div>
  );
}

function buildPathSampler(pts) {
  if (!pts || pts.length < 2) {
    const p = pts?.[0] || { x: 0, y: 0 };
    return { totalLen: 0, sample: () => p, sliceTo: () => [p] };
  }
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cum.push(total);
  }
  const sample = (t) => {
    const clamped = Math.max(0, Math.min(1, t));
    if (total <= 0.001) return pts[0];
    const targetDist = clamped * total;
    for (let i = 1; i < cum.length; i += 1) {
      if (cum[i] >= targetDist || i === cum.length - 1) {
        const segLen = cum[i] - cum[i - 1];
        const localT = segLen > 0.0001 ? (targetDist - cum[i - 1]) / segLen : 0;
        return {
          x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * localT,
          y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * localT,
        };
      }
    }
    return pts[pts.length - 1];
  };
  const sliceTo = (t) => {
    const clamped = Math.max(0, Math.min(1, t));
    if (total <= 0.001) return [pts[0]];
    const targetDist = clamped * total;
    const out = [pts[0]];
    for (let i = 1; i < cum.length; i += 1) {
      if (cum[i] < targetDist) {
        out.push(pts[i]);
      } else {
        const segLen = cum[i] - cum[i - 1];
        const localT = segLen > 0.0001 ? (targetDist - cum[i - 1]) / segLen : 0;
        out.push({
          x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * localT,
          y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * localT,
        });
        break;
      }
    }
    return out;
  };
  return { totalLen: total, sample, sliceTo };
}

function pointsToSmoothSvgPath(pts) {
  if (!pts || pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateMazeData({ left, top, width, height, cols, rows, entrySide, pieceCount, seed }) {
  const rng = mulberry32(seed);
  const grid = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ top: true, right: true, bottom: true, left: true, visited: false, isSide: false }))
  );

  const openWallBetween = (r1, c1, r2, c2) => {
    if (r2 === r1 - 1 && c2 === c1) {
      grid[r1][c1].top = false;
      grid[r2][c2].bottom = false;
    } else if (r2 === r1 + 1 && c2 === c1) {
      grid[r1][c1].bottom = false;
      grid[r2][c2].top = false;
    } else if (c2 === c1 + 1 && r2 === r1) {
      grid[r1][c1].right = false;
      grid[r2][c2].left = false;
    } else if (c2 === c1 - 1 && r2 === r1) {
      grid[r1][c1].left = false;
      grid[r2][c2].right = false;
    }
  };

  // 1. Build a long, isolated side-entrance corridor for the last piece (not reachable from the front entrySide)
  let sideTargetCell = null;
  if (pieceCount >= 2 && cols >= 4 && rows >= 4) {
    const candidates = [];
    if (entrySide === 'bottom' || entrySide === 'top') {
      if (left >= 14) candidates.push('left');
      if (left + width <= 526) candidates.push('right');
      if (candidates.length === 0) candidates.push(entrySide === 'bottom' ? 'top' : 'bottom');
    } else {
      if (top >= 14) candidates.push('top');
      if (top + height <= 946) candidates.push('bottom');
      if (candidates.length === 0) candidates.push(entrySide === 'left' ? 'right' : 'left');
    }
    const sideDir = candidates[Math.floor(rng() * candidates.length)];

    let gateR = 0;
    let gateC = 0;
    if (sideDir === 'right') {
      gateR = entrySide === 'top' ? Math.max(1, rows - 2) : Math.min(rows - 2, 1);
      gateC = cols - 1;
      grid[gateR][gateC].right = false;
    } else if (sideDir === 'left') {
      gateR = entrySide === 'top' ? Math.max(1, rows - 2) : Math.min(rows - 2, 1);
      gateC = 0;
      grid[gateR][gateC].left = false;
    } else if (sideDir === 'top') {
      gateR = 0;
      gateC = entrySide === 'left' ? cols - 1 : entrySide === 'right' ? 0 : Math.floor(cols / 2);
      grid[gateR][gateC].top = false;
    } else {
      gateR = rows - 1;
      gateC = entrySide === 'left' ? cols - 1 : entrySide === 'right' ? 0 : Math.floor(cols / 2);
      grid[gateR][gateC].bottom = false;
    }

    const isFrontRowOrCol = (r, c) => {
      if (entrySide === 'bottom') return r === rows - 1;
      if (entrySide === 'top') return r === 0;
      if (entrySide === 'left') return c === 0;
      return c === cols - 1;
    };

    const targetSideLen = Math.max(6, Math.min(12, Math.floor((cols * rows) / 4)));
    const pocket = [[gateR, gateC]];
    grid[gateR][gateC].visited = true;
    grid[gateR][gateC].isSide = true;

    let curR = gateR;
    let curC = gateC;
    while (pocket.length < targetSideLen) {
      const dirs = [
        [curR - 1, curC],
        [curR + 1, curC],
        [curR, curC - 1],
        [curR, curC + 1],
      ].filter(([nr, nc]) => nr >= 0 && nr < rows && nc >= 0 && nc < cols && !grid[nr][nc].visited && !isFrontRowOrCol(nr, nc));
      if (dirs.length === 0) break;
      const [nr, nc] = dirs[Math.floor(rng() * dirs.length)];
      openWallBetween(curR, curC, nr, nc);
      grid[nr][nc].visited = true;
      grid[nr][nc].isSide = true;
      pocket.push([nr, nc]);
      curR = nr;
      curC = nc;
    }

    const lastCell = pocket[pocket.length - 1];
    sideTargetCell = { r: lastCell[0], c: lastCell[1] };
  }

  // 2. Randomized DFS spanning tree for the main maze (easy front-accessible area)
  const startR = entrySide === 'bottom' ? rows - 1 : 0;
  const startC = entrySide === 'right' ? cols - 1 : 0;
  const stack = [[startR, startC]];
  grid[startR][startC].visited = true;
  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1];
    const neighbors = [];
    if (r > 0 && !grid[r - 1][c].visited) neighbors.push([r - 1, c]);
    if (c < cols - 1 && !grid[r][c + 1].visited) neighbors.push([r, c + 1]);
    if (r < rows - 1 && !grid[r + 1][c].visited) neighbors.push([r + 1, c]);
    if (c > 0 && !grid[r][c - 1].visited) neighbors.push([r, c - 1]);
    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const [nr, nc] = neighbors[Math.floor(rng() * neighbors.length)];
      openWallBetween(r, c, nr, nc);
      grid[nr][nc].visited = true;
      stack.push([nr, nc]);
    }
  }

  // 3. Open 2-3 entrance gates on entrySide facing the character
  const span = entrySide === 'top' || entrySide === 'bottom' ? cols : rows;
  const gateCount = Math.max(2, Math.min(3, Math.floor(span / 2)));
  for (let g = 0; g < gateCount; g += 1) {
    const idx = Math.min(span - 1, Math.floor(((g + 0.5) * span) / gateCount));
    if (entrySide === 'bottom' && !grid[rows - 1][idx].isSide) grid[rows - 1][idx].bottom = false;
    else if (entrySide === 'top' && !grid[0][idx].isSide) grid[0][idx].top = false;
    else if (entrySide === 'left' && !grid[idx][0].isSide) grid[idx][0].left = false;
    else if (entrySide === 'right' && !grid[idx][cols - 1].isSide) grid[idx][cols - 1].right = false;
  }

  const cellW = width / cols;
  const cellH = height / rows;
  const wallSegments = [];
  const pushNarrowGateH = (x0, x1, y) => {
    const stub = (x1 - x0) * 0.24;
    wallSegments.push({ x1: x0, y1: y, x2: x0 + stub, y2: y });
    wallSegments.push({ x1: x1 - stub, y1: y, x2: x1, y2: y });
  };
  const pushNarrowGateV = (x, y0, y1) => {
    const stub = (y1 - y0) * 0.24;
    wallSegments.push({ x1: x, y1: y0, x2: x, y2: y0 + stub });
    wallSegments.push({ x1: x, y1: y1 - stub, x2: x, y2: y1 });
  };

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x0 = left + c * cellW;
      const x1 = x0 + cellW;
      const y0 = top + r * cellH;
      const y1 = y0 + cellH;
      const cell = grid[r][c];
      if (r === 0) {
        if (cell.top) wallSegments.push({ x1: x0, y1: y0, x2: x1, y2: y0 });
        else pushNarrowGateH(x0, x1, y0);
      }
      if (c === 0) {
        if (cell.left) wallSegments.push({ x1: x0, y1: y0, x2: x0, y2: y1 });
        else pushNarrowGateV(x0, y0, y1);
      }
      if (cell.bottom) wallSegments.push({ x1: x0, y1: y1, x2: x1, y2: y1 });
      else if (r === rows - 1) pushNarrowGateH(x0, x1, y1);

      if (cell.right) wallSegments.push({ x1: x1, y1: y0, x2: x1, y2: y1 });
      else if (c === cols - 1) pushNarrowGateV(x1, y0, y1);
    }
  }

  // 4. Place first (pieceCount - 1) pieces in easy front-half cells; place last piece in sideTargetCell
  const mainCells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (grid[r][c].isSide) continue;
      let distScore = 0;
      if (entrySide === 'bottom') distScore = rows - 1 - r;
      else if (entrySide === 'top') distScore = r;
      else if (entrySide === 'left') distScore = c;
      else distScore = cols - 1 - c;
      mainCells.push({ r, c, distScore });
    }
  }

  const easyNeeded = sideTargetCell ? Math.max(0, pieceCount - 1) : pieceCount;
  const maxEasyDist = Math.max(1, Math.floor((entrySide === 'top' || entrySide === 'bottom' ? rows : cols) / 2));
  const easyCells = mainCells.filter((cell) => cell.distScore <= maxEasyDist);
  const pool = easyCells.length >= easyNeeded ? [...easyCells] : [...mainCells];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosen = [];
  while (chosen.length < easyNeeded && pool.length > 0) {
    let bestIdx = 0;
    let bestScore = -1e9;
    for (let i = 0; i < pool.length; i += 1) {
      const cand = pool[i];
      const minDist =
        chosen.length === 0
          ? 2 - cand.distScore * 0.25
          : Math.min(...chosen.map((ch) => Math.hypot(ch.c - cand.c, ch.r - cand.r))) - cand.distScore * 0.15;
      if (minDist > bestScore) {
        bestScore = minDist;
        bestIdx = i;
      }
    }
    chosen.push(pool.splice(bestIdx, 1)[0]);
  }
  if (sideTargetCell) {
    chosen.push(sideTargetCell);
  }

  const pieceCells = chosen.map((cell) => ({
    r: cell.r,
    c: cell.c,
    cx: left + (cell.c + 0.5) * cellW,
    cy: top + (cell.r + 0.5) * cellH,
  }));

  return { left, top, width, height, cols, rows, cellW, cellH, wallSegments, pieceCells };
}

function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) => (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) && ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy);
}

function isStepBlocked(x0, y0, x1, y1, wallSegments, radius) {
  const rSq = radius * radius;
  for (let i = 0; i < wallSegments.length; i += 1) {
    const s = wallSegments[i];
    if (segmentsIntersect(x0, y0, x1, y1, s.x1, s.y1, s.x2, s.y2)) return true;
    if (pointToSegmentDistSq(x1, y1, s.x1, s.y1, s.x2, s.y2) < rSq) return true;
  }
  return false;
}

function resolveMazeMove(x0, y0, tx, ty, wallSegments, radius) {
  const dx = tx - x0;
  const dy = ty - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) return { x: x0, y: y0, hit: false };
  const steps = Math.max(1, Math.ceil(dist / 4));
  let curX = x0;
  let curY = y0;
  let hit = false;
  for (let s = 1; s <= steps; s += 1) {
    const nx = x0 + (dx * s) / steps;
    const ny = y0 + (dy * s) / steps;
    if (!isStepBlocked(curX, curY, nx, ny, wallSegments, radius)) {
      curX = nx;
      curY = ny;
    } else {
      hit = true;
      if (Math.abs(nx - curX) > 0.05 && !isStepBlocked(curX, curY, nx, curY, wallSegments, radius)) {
        curX = nx;
      } else if (Math.abs(ny - curY) > 0.05 && !isStepBlocked(curX, curY, curX, ny, wallSegments, radius)) {
        curY = ny;
      }
    }
  }
  return { x: curX, y: curY, hit };
}

function buildAutoSkeletonUrl(img, mode) {
  const maxDim = 520;
  const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(2, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(2, Math.round((img.naturalHeight || img.height) * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  if (mode === 'auto_bw') {
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 20) continue;
      const g = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(id, 0, 0);
    return c.toDataURL('image/png');
  }

  // 'auto_outline': Sobel edge detection on luminance + alpha for crisp skeleton/wireframe
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = ctx.createImageData(w, h);
  const dst = out.data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = src[i * 4 + 3] / 255;
    lum[i] = a < 0.08 ? 255 : (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) * a + 255 * (1 - a);
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx =
        -lum[(y - 1) * w + (x - 1)] + lum[(y - 1) * w + (x + 1)] +
        -2 * lum[y * w + (x - 1)] + 2 * lum[y * w + (x + 1)] +
        -lum[(y + 1) * w + (x - 1)] + lum[(y + 1) * w + (x + 1)];
      const gy =
        -lum[(y - 1) * w + (x - 1)] - 2 * lum[(y - 1) * w + x] - lum[(y - 1) * w + (x + 1)] +
        lum[(y + 1) * w + (x - 1)] + 2 * lum[(y + 1) * w + x] + lum[(y + 1) * w + (x + 1)];
      const mag = Math.min(255, Math.hypot(gx, gy) * 0.75);
      if (mag > 28) {
        dst[idx * 4] = 51;
        dst[idx * 4 + 1] = 65;
        dst[idx * 4 + 2] = 85;
        dst[idx * 4 + 3] = Math.min(255, Math.round(mag * 1.15));
      }
    }
  }
  ctx.putImageData(out, 0, 0);
  return c.toDataURL('image/png');
}

const WIRE_COLORS = [
  { name: 'Đỏ', hex: '#dc2626' },
  { name: 'Đen', hex: '#1e293b' },
  { name: 'Xanh dương', hex: '#0284c7' },
  { name: 'Vàng cam', hex: '#ea580c' },
  { name: 'Tím', hex: '#7c3aed' },
];

const DEFAULT_BLUE = '#0585ce';
const PANEL_COLORS = [
  ['Xanh gốc', DEFAULT_BLUE],
  ['Xanh trời', '#65c8ff'],
  ['Xanh ngọc', '#32d6cb'],
  ['Xanh lá', '#86df78'],
  ['Vàng', '#ffdb57'],
  ['Cam đào', '#ffab73'],
  ['Hồng', '#ff91bd'],
  ['Tím nhạt', '#bc9cff'],
];
const DEFAULT_BLUE_PANEL = { color: DEFAULT_BLUE, width: 410, height: 575, x: 0, y: 120 };

function makeEvenCuts(count) {
  const res = [];
  for (let i = 1; i < count; i++) {
    res.push(Number((i / count).toFixed(3)));
  }
  return res;
}

function shuffleAvoidAllSame(indices) {
  if (indices.length <= 1) return [...indices];
  const arr = [...indices];
  for (let attempt = 0; attempt < 12; attempt++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.some((v, idx) => v !== idx)) return arr;
  }
  // Rotate by 1 as fallback
  return [...arr.slice(1), arr[0]];
}

let sharedAudioCtx = null;
const decodedAudioMap = {};

function getSharedAudioCtx() {
  if (!sharedAudioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

async function loadTrimmedBuffer(url) {
  if (decodedAudioMap[url]) return decodedAudioMap[url];
  const ctx = getSharedAudioCtx();
  if (!ctx) return null;
  const promise = (async () => {
    const res = await fetch(url);
    const ab = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(ab);
    const ch = buf.getChannelData(0);
    let firstIdx = 0;
    for (let i = 0; i < ch.length; i++) {
      if (Math.abs(ch[i]) > 0.015) {
        firstIdx = Math.max(0, i - Math.floor(buf.sampleRate * 0.008));
        break;
      }
    }
    return { buf, offset: firstIdx / buf.sampleRate };
  })().catch(() => {
    delete decodedAudioMap[url];
    return null;
  });
  decodedAudioMap[url] = promise;
  return promise;
}

if (typeof window !== 'undefined') {
  loadTrimmedBuffer(correctSoundUrl);
  loadTrimmedBuffer(incorrectSoundUrl);
}

async function playFeedbackTone(kind) {
  if (typeof window === 'undefined') return;
  const src = kind === 'wrong' ? incorrectSoundUrl : correctSoundUrl;
  try {
    const ctx = getSharedAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') await ctx.resume();
    const decoded = await loadTrimmedBuffer(src);
    if (!decoded) return;
    const node = ctx.createBufferSource();
    node.buffer = decoded.buf;
    const gain = ctx.createGain();
    gain.gain.value = 0.85;
    node.connect(gain).connect(ctx.destination);
    node.start(0, decoded.offset);
  } catch {
    // Ignore audio errors
  }
}

export default function StringHalfMatch({ is916Mode, setIs916Mode }) {
  const initialMeta = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_META_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();

  const [sourceImage, setSourceImage] = useState(heroImg);
  const [customSkeletonImg, setCustomSkeletonImg] = useState(null);
  const [skeletonMode, setSkeletonMode] = useState(initialMeta.skeletonMode ?? 'auto_outline'); // 'auto_outline' | 'auto_bw' | 'custom' | 'off'
  const [skeletonOpacity, setSkeletonOpacity] = useState(initialMeta.skeletonOpacity ?? 42);
  const [autoSkeletonUrl, setAutoSkeletonUrl] = useState('');
  const [splitXPct, setSplitXPct] = useState(initialMeta.splitXPct ?? 50);
  const [cutSide, setCutSide] = useState(initialMeta.cutSide ?? 'right'); // 'right' | 'left'
  const [pieceCount, setPieceCount] = useState(initialMeta.pieceCount ?? 4);
  const [cutRatios, setCutRatios] = useState(() =>
    Array.isArray(initialMeta.cutRatios) && initialMeta.cutRatios.length === (initialMeta.pieceCount ?? 4) - 1
      ? initialMeta.cutRatios
      : makeEvenCuts(initialMeta.pieceCount ?? 4)
  );

  // Layout settings on 540x960 stage
  const [leftScalePct, setLeftScalePct] = useState(initialMeta.leftScalePct ?? 88);
  const [leftOffsetX, setLeftOffsetX] = useState(initialMeta.leftOffsetX ?? -24);
  const [leftOffsetY, setLeftOffsetY] = useState(initialMeta.leftOffsetY ?? 0);
  const [rightColX, setRightColX] = useState(initialMeta.rightColX ?? 418);
  const [rightOffsetY, setRightOffsetY] = useState(initialMeta.rightOffsetY ?? 0);
  const [rightGap, setRightGap] = useState(initialMeta.rightGap ?? 18);
  const [rightScalePct, setRightScalePct] = useState(initialMeta.rightScalePct ?? 86);
  const [pieceLayoutMode, setPieceLayoutMode] = useState(initialMeta.pieceLayoutMode ?? 'right'); // 'right' | 'top' | 'bottom' | 'custom'
  const [rowOffsetX, setRowOffsetX] = useState(initialMeta.rowOffsetX ?? 0);
  const [rowOffsetY, setRowOffsetY] = useState(initialMeta.rowOffsetY ?? 0);
  const [customPiecePositions, setCustomPiecePositions] = useState(initialMeta.customPiecePositions ?? {});

  // Visual & wire settings
  const [bgMode, setBgMode] = useState(initialMeta.bgMode ?? 'stage'); // 'stage' | 'dark' | 'paper'
  const [enableBluePanel, setEnableBluePanel] = useState(initialMeta.enableBluePanel ?? true);
  const [bluePanel, setBluePanel] = useState(initialMeta.bluePanel ?? DEFAULT_BLUE_PANEL);
  const [enableMaze, setEnableMaze] = useState(initialMeta.enableMaze ?? false);
  const [mazeBox, setMazeBox] = useState(initialMeta.mazeBox ?? { x: 0, y: -235, width: 460, height: 320 });
  const [mazeDifficulty, setMazeDifficulty] = useState(initialMeta.mazeDifficulty ?? 'medium'); // 'easy' | 'medium' | 'hard'
  const [mazeSeed, setMazeSeed] = useState(initialMeta.mazeSeed ?? 1);
  const [mazeWallColor, setMazeWallColor] = useState(initialMeta.mazeWallColor ?? '#1e293b');
  const [mazeWallWidth, setMazeWallWidth] = useState(initialMeta.mazeWallWidth ?? 6);
  const [mazeCustomCells, setMazeCustomCells] = useState(initialMeta.mazeCustomCells ?? {});
  const [mazeDragState, setMazeDragState] = useState(null); // { pieceIdx, x, y, targetCell: { r, c } | null }
  const [pieceIntroStyle, setPieceIntroStyle] = useState(initialMeta.pieceIntroStyle ?? 'scatter'); // 'off' | 'scatter' | 'drop' | 'pop' | 'fade'
  const [introAnim, setIntroAnim] = useState(null); // null | { elapsedMs }
  const [introDone, setIntroDone] = useState(false);
  const introAnimRef = useRef(0);
  const [editingTarget, setEditingTarget] = useState(null); // null | 'left' | 'right' | 'blue' | 'custom' | 'maze'
  const [editBarPos, setEditBarPos] = useState(initialMeta.editBarPos ?? 'top'); // 'top' | 'bottom'
  const [wireColor, setWireColor] = useState(initialMeta.wireColor ?? '#dc2626');
  const [wireWidth, setWireWidth] = useState(initialMeta.wireWidth ?? 3);
  const [pullDurationMs, setPullDurationMs] = useState(initialMeta.pullDurationMs ?? 420);
  const [pullSliderCenter, setPullSliderCenter] = useState(initialMeta.pullDurationMs ?? 420);
  const [pullInputText, setPullInputText] = useState(String(initialMeta.pullDurationMs ?? 420));
  const [soundEnabled, setSoundEnabled] = useState(initialMeta.soundEnabled ?? true);
  const [correctFx, setCorrectFx] = useState(initialMeta.correctFx ?? { anim: true, icon: true, glow: true });
  const [wrongFx, setWrongFx] = useState(initialMeta.wrongFx ?? { anim: true, icon: true, glow: true });
  const [correctPopIdx, setCorrectPopIdx] = useState(null);

  // Hand / Tweezers / Finger settings (like PaperPivot)
  const [handType, setHandType] = useState(initialMeta.handType ?? 'finger'); // 'real' | 'cartoon' | 'finger' | 'tool' | 'custom' | 'off'
  const [handSize, setHandSize] = useState(initialMeta.handSize ?? 75);
  const [handTilt, setHandTilt] = useState(initialMeta.handTilt ?? 0);
  const [tipX, setTipX] = useState(initialMeta.tipX ?? 0);
  const [tipY, setTipY] = useState(initialMeta.tipY ?? 50);
  const [customHandUrl, setCustomHandUrl] = useState(null);
  const [previewHandVisible, setPreviewHandVisible] = useState(false);
  const customHandImgRef = useRef(null);
  const handPreviewTimerRef = useRef(null);

  // UI & Gameplay state
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta.pcStageRotation ?? 0);
  const [mobileTab, setMobileTab] = useState('stage');
  const [editingCuts, setEditingCuts] = useState(false);
  const [dragUpload, setDragUpload] = useState(false);
  const [dragSkeletonUpload, setDragSkeletonUpload] = useState(false);
  const [dragOrderIdx, setDragOrderIdx] = useState(null);
  const [dragOverOrderIdx, setDragOverOrderIdx] = useState(null);

  // Cropped pieces generated from sourceImage
  const [croppedData, setCroppedData] = useState({
    natW: 600,
    natH: 900,
    leftUrl: '',
    pieces: [], // [{ index, yStartRatio, yEndRatio, url, w, h }]
  });

  // Gameplay state
  const [shuffledOrder, setShuffledOrder] = useState(() =>
    shuffleAvoidAllSame(Array.from({ length: initialMeta.pieceCount ?? 4 }, (_, i) => i))
  );
  const [matchedIndices, setMatchedIndices] = useState([]); // indices of pieces correctly matched
  const [draggingWire, setDraggingWire] = useState(null); // { wireIdx, x, y }
  const [hoveredPieceIdx, setHoveredPieceIdx] = useState(null);
  const [draggingCustomPieceIdx, setDraggingCustomPieceIdx] = useState(null);
  const [pullAnim, setPullAnim] = useState(null);
  // pullAnim: { wireIdx, pieceIdx, isCorrect, phase: 'pull' | 'feedback' | 'return', progress, startPos, endPos }
  const [feedbackBadge, setFeedbackBadge] = useState(null); // { kind: 'correct' | 'wrong', x, y, key }
  const [cursorStage, setCursorStage] = useState(null);

  const stageWrapperRef = useRef(null);
  const stageBoardRef = useRef(null);
  const handCanvasRef = useRef(null);
  const animRef = useRef(null);
  const [stageScale, setStageScale] = useState(1);
  const [isPortraitStage, setIsPortraitStage] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      loadLocalImage(STORAGE_IMG_KEY),
      loadLocalImage(STORAGE_SKEL_KEY),
      loadLocalImage(STORAGE_HAND_KEY),
    ]).then(([savedImg, savedSkel, savedHand]) => {
      if (cancelled) return;
      if (savedImg) setSourceImage(savedImg);
      if (savedSkel) setCustomSkeletonImg(savedSkel);
      if (savedHand) setCustomHandUrl(savedHand);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!customHandUrl) {
      customHandImgRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      customHandImgRef.current = img;
    };
    img.src = customHandUrl;
  }, [customHandUrl]);

  useEffect(() => {
    try {
      setUserStorageItem(
        STORAGE_META_KEY,
        JSON.stringify({
          splitXPct,
          cutSide,
          pieceCount,
          cutRatios,
          skeletonMode,
          skeletonOpacity,
          leftScalePct,
          leftOffsetX,
          leftOffsetY,
          rightColX,
          rightOffsetY,
          rightGap,
          rightScalePct,
          pieceLayoutMode,
          rowOffsetX,
          rowOffsetY,
          customPiecePositions,
          bgMode,
          enableBluePanel,
          bluePanel,
          enableMaze,
          mazeBox,
          mazeDifficulty,
          mazeSeed,
          mazeWallColor,
          mazeWallWidth,
          mazeCustomCells,
          pieceIntroStyle,
          editBarPos,
          wireColor,
          wireWidth,
          pullDurationMs,
          soundEnabled,
          correctFx,
          wrongFx,
          handType,
          handSize,
          handTilt,
          tipX,
          tipY,
          pcStageRotation,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    splitXPct,
    cutSide,
    pieceCount,
    cutRatios,
    skeletonMode,
    skeletonOpacity,
    leftScalePct,
    leftOffsetX,
    leftOffsetY,
    rightColX,
    rightOffsetY,
    rightGap,
    rightScalePct,
    pieceLayoutMode,
    rowOffsetX,
    rowOffsetY,
    customPiecePositions,
    bgMode,
    enableBluePanel,
    bluePanel,
    enableMaze,
    mazeBox,
    mazeDifficulty,
    mazeSeed,
    mazeWallColor,
    mazeWallWidth,
    mazeCustomCells,
    pieceIntroStyle,
    editBarPos,
    wireColor,
    wireWidth,
    pullDurationMs,
    soundEnabled,
    correctFx,
    wrongFx,
    handType,
    handSize,
    handTilt,
    tipX,
    tipY,
    pcStageRotation,
  ]);

  // Responsive stage scale (540x960)
  React.useLayoutEffect(() => {
    const updateScale = () => {
      if (!stageWrapperRef.current) return;
      const rect = stageWrapperRef.current.getBoundingClientRect();
      const pad = is916Mode ? 0 : rect.width < 640 ? 12 : 28;
      const rawW = is916Mode ? window.visualViewport?.width || window.innerWidth || rect.width : rect.width;
      const rawH = is916Mode ? window.visualViewport?.height || window.innerHeight || rect.height : rect.height;
      const portraitMode = is916Mode ? rawH > rawW : rawW < 768 || pcStageRotation === 0;
      setIsPortraitStage(portraitMode);
      const baseW = portraitMode ? 540 : 960;
      const baseH = portraitMode ? 960 : 540;
      const scale = Math.min((rawW - pad) / baseW, (rawH - pad) / baseH);
      setStageScale(Math.max(0.2, Math.min(is916Mode ? 2.5 : 1.5, scale)));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [is916Mode, pcStageRotation, mobileTab]);

  // Crop left half and right-side pieces whenever sourceImage, splitXPct, or cutRatios change
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      const splitPx = Math.max(1, Math.min(natW - 1, Math.round((natW * splitXPct) / 100)));

      // Intact half & cut pieces (supports cutting right or left side)
      const intactX = cutSide === 'left' ? splitPx : 0;
      const intactW = cutSide === 'left' ? natW - splitPx : splitPx;
      const cutX = cutSide === 'left' ? 0 : splitPx;
      const cutW = cutSide === 'left' ? splitPx : natW - splitPx;

      const leftCanvas = document.createElement('canvas');
      leftCanvas.width = intactW;
      leftCanvas.height = natH;
      leftCanvas.getContext('2d').drawImage(img, intactX, 0, intactW, natH, 0, 0, intactW, natH);
      const leftUrl = leftCanvas.toDataURL('image/png');

      // Cut pieces
      const bounds = [0, ...cutRatios, 1];
      const pieces = [];
      for (let i = 0; i < bounds.length - 1; i++) {
        const y0 = Math.round(bounds[i] * natH);
        const y1 = Math.round(bounds[i + 1] * natH);
        const ph = Math.max(2, y1 - y0);
        const pc = document.createElement('canvas');
        pc.width = cutW;
        pc.height = ph;
        pc.getContext('2d').drawImage(img, cutX, y0, cutW, ph, 0, 0, cutW, ph);
        pieces.push({
          index: i,
          yStartRatio: bounds[i],
          yEndRatio: bounds[i + 1],
          url: pc.toDataURL('image/png'),
          w: cutW,
          h: ph,
        });
      }

      setCroppedData({ natW, natH, leftUrl, pieces });
      if (skeletonMode === 'auto_outline' || skeletonMode === 'auto_bw') {
        setAutoSkeletonUrl(buildAutoSkeletonUrl(img, skeletonMode));
      } else {
        setAutoSkeletonUrl('');
      }
    };
    img.src = sourceImage;
    return () => {
      cancelled = true;
    };
  }, [sourceImage, splitXPct, cutSide, cutRatios, skeletonMode]);

  const resetGame = useCallback(
    (reshuffle = true) => {
      cancelAnimationFrame(animRef.current);
      setPullAnim(null);
      setDraggingWire(null);
      setHoveredPieceIdx(null);
      setFeedbackBadge(null);
      setMatchedIndices([]);
      if (reshuffle) {
        setShuffledOrder(shuffleAvoidAllSame(Array.from({ length: pieceCount }, (_, i) => i)));
      }
    },
    [pieceCount]
  );

  const handleChangePieceCount = (nextCount) => {
    const clamped = Math.max(2, Math.min(8, nextCount));
    setPieceCount(clamped);
    setCutRatios(makeEvenCuts(clamped));
    setMatchedIndices([]);
    setPullAnim(null);
    setMazeCustomCells({});
    setShuffledOrder(shuffleAvoidAllSame(Array.from({ length: clamped }, (_, i) => i)));
  };

  const movePieceOrder = (fromIdx, toIdx) => {
    if (fromIdx === null || fromIdx === toIdx || toIdx < 0 || toIdx >= shuffledOrder.length) return;
    setShuffledOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const mazeData = useMemo(() => {
    if (!enableMaze) return null;
    const dims =
      mazeDifficulty === 'easy'
        ? { cols: 7, rows: 5 }
        : mazeDifficulty === 'hard'
          ? { cols: 13, rows: 9 }
          : { cols: 9, rows: 7 };
    const left = 270 - mazeBox.width / 2 + mazeBox.x;
    const top = 480 - mazeBox.height / 2 + mazeBox.y;
    const mazeCx = left + mazeBox.width / 2;
    const mazeCy = top + mazeBox.height / 2;
    const charCx = 175 + leftOffsetX;
    const charCy = 480 + leftOffsetY;
    let entrySide = 'bottom';
    if (mazeCy < charCy - mazeBox.height * 0.32) entrySide = 'bottom';
    else if (mazeCy > charCy + mazeBox.height * 0.32) entrySide = 'top';
    else if (mazeCx >= charCx) entrySide = 'left';
    else entrySide = 'right';

    return generateMazeData({
      left,
      top,
      width: mazeBox.width,
      height: mazeBox.height,
      cols: dims.cols,
      rows: dims.rows,
      entrySide,
      pieceCount: croppedData.pieces.length,
      seed: mazeSeed,
    });
  }, [enableMaze, mazeBox, mazeDifficulty, mazeSeed, croppedData.pieces.length, leftOffsetX, leftOffsetY]);

  // Compute exact geometry of full image on 540x960 stage
  const stageLayout = useMemo(() => {
    const { natW, natH, pieces } = croppedData;
    const fitScale = Math.min(290 / Math.max(1, natW), 680 / Math.max(1, natH)) * (leftScalePct / 100);
    const fullW = natW * fitScale;
    const fullH = natH * fitScale;
    const leftW = fullW * (splitXPct / 100);
    const rightW = fullW - leftW;
    const fullLeft = 175 + leftOffsetX - fullW / 2;
    const fullTop = 480 + leftOffsetY - fullH / 2;
    const seamX = fullLeft + leftW;
    const intactLeft = cutSide === 'left' ? seamX : fullLeft;
    const intactWidth = cutSide === 'left' ? rightW : leftW;
    const cutRatioW = cutSide === 'left' ? splitXPct / 100 : 1 - splitXPct / 100;

    // Piece slots layout ('right' | 'top' | 'bottom' | 'custom')
    const rScale = fitScale * (rightScalePct / 100);
    const orderedSlots = [];

    if (enableMaze && mazeData) {
      const maxCellW = mazeData.cellW * 0.78;
      const maxCellH = mazeData.cellH * 0.78;
      const validOrder = shuffledOrder.filter((idx) => Boolean(pieces[idx]));
      for (let i = 0; i < pieces.length; i += 1) {
        if (!validOrder.includes(i)) validOrder.push(i);
      }
      validOrder.forEach((idx, cellIdx) => {
        const p = pieces[idx];
        const baseCell = mazeData.pieceCells[cellIdx];
        if (!p || !baseCell) return;
        const custom = mazeCustomCells[idx];
        const useCustom =
          custom &&
          custom.r >= 0 &&
          custom.r < mazeData.rows &&
          custom.c >= 0 &&
          custom.c < mazeData.cols;
        const cellR = useCustom ? custom.r : baseCell.r;
        const cellC = useCustom ? custom.c : baseCell.c;
        const cx = mazeData.left + (cellC + 0.5) * mazeData.cellW;
        const cy = mazeData.top + (cellR + 0.5) * mazeData.cellH;
        const rawW = natW * cutRatioW * rScale;
        const rawH = p.h * rScale;
        const cellFit = Math.min(1, maxCellW / Math.max(1, rawW), maxCellH / Math.max(1, rawH));
        const w = rawW * cellFit;
        const h = rawH * cellFit;
        orderedSlots.push({
          pieceIdx: idx,
          r: cellR,
          c: cellC,
          x: cx - w / 2,
          y: cy - h / 2,
          w,
          h,
          cx,
          cy,
        });
      });
    } else if (pieceLayoutMode === 'top' || pieceLayoutMode === 'bottom') {
      const rawSlotW = natW * cutRatioW * rScale;
      const rawTotalW = pieces.length * rawSlotW + Math.max(0, pieces.length - 1) * rightGap;
      const rowFit = rawTotalW > 500 ? 500 / rawTotalW : 1;
      const slotW = rawSlotW * rowFit;
      const gap = rightGap * rowFit;
      const totalW = pieces.length * slotW + Math.max(0, pieces.length - 1) * gap;
      let curX = 270 + rowOffsetX - totalW / 2;
      const centerY = (pieceLayoutMode === 'top' ? 115 : 845) + rowOffsetY;
      for (const idx of shuffledOrder) {
        const p = pieces[idx];
        if (!p) continue;
        const sh = p.h * rScale * rowFit;
        orderedSlots.push({
          pieceIdx: idx,
          x: curX,
          y: centerY - sh / 2,
          w: slotW,
          h: sh,
          cx: curX + slotW / 2,
          cy: centerY,
        });
        curX += slotW + gap;
      }
    } else if (pieceLayoutMode === 'custom') {
      const slotW = natW * cutRatioW * rScale;
      const totalSlotsH =
        pieces.reduce((acc, p) => acc + p.h * rScale, 0) + Math.max(0, pieces.length - 1) * rightGap;
      let fallbackY = 480 + rightOffsetY - totalSlotsH / 2;
      for (const idx of shuffledOrder) {
        const p = pieces[idx];
        if (!p) continue;
        const sh = p.h * rScale;
        const saved = customPiecePositions[idx];
        const cx = saved ? saved.cx : rightColX;
        const cy = saved ? saved.cy : fallbackY + sh / 2;
        orderedSlots.push({
          pieceIdx: idx,
          x: cx - slotW / 2,
          y: cy - sh / 2,
          w: slotW,
          h: sh,
          cx,
          cy,
        });
        fallbackY += sh + rightGap;
      }
    } else {
      const slotW = natW * cutRatioW * rScale;
      const totalSlotsH =
        pieces.reduce((acc, p) => acc + p.h * rScale, 0) + Math.max(0, pieces.length - 1) * rightGap;
      let curY = 480 + rightOffsetY - totalSlotsH / 2;
      for (const idx of shuffledOrder) {
        const p = pieces[idx];
        if (!p) continue;
        const sh = p.h * rScale;
        orderedSlots.push({
          pieceIdx: idx,
          x: rightColX - slotW / 2,
          y: curY,
          w: slotW,
          h: sh,
          cx: rightColX,
          cy: curY + sh / 2,
        });
        curY += sh + rightGap;
      }
    }

    // Target positions (aligned seamlessly to seamX on the cut side)
    const targets = pieces.map((p) => {
      const ty = fullTop + p.yStartRatio * fullH;
      const th = (p.yEndRatio - p.yStartRatio) * fullH;
      return {
        index: p.index,
        x: cutSide === 'left' ? fullLeft : seamX,
        y: ty,
        w: cutSide === 'left' ? leftW : rightW,
        h: th,
        wireY: ty + th / 2,
      };
    });

    return { fullW, fullH, leftW, rightW, intactLeft, intactWidth, fullLeft, fullTop, seamX, orderedSlots, targets };
  }, [
    croppedData,
    leftScalePct,
    leftOffsetX,
    leftOffsetY,
    splitXPct,
    cutSide,
    rightColX,
    rightOffsetY,
    rightGap,
    rightScalePct,
    pieceLayoutMode,
    rowOffsetX,
    rowOffsetY,
    customPiecePositions,
    enableMaze,
    mazeData,
    mazeCustomCells,
    shuffledOrder,
  ]);

  const toStageCoords = useCallback(
    (clientX, clientY) => {
      const rect = stageBoardRef.current?.getBoundingClientRect();
      if (!rect) return { x: 270, y: 480 };
      const rx = (clientX - rect.left) / Math.max(1, rect.width);
      const ry = (clientY - rect.top) / Math.max(1, rect.height);
      if (!isPortraitStage) {
        return { x: (1 - ry) * 540, y: rx * 960 };
      }
      return { x: rx * 540, y: ry * 960 };
    },
    [isPortraitStage]
  );

  const findSlotAtPoint = (pt) => {
    return stageLayout.orderedSlots.find(
      (s) =>
        !matchedIndices.includes(s.pieceIdx) &&
        pt.x >= s.x - 14 &&
        pt.x <= s.x + s.w + 14 &&
        pt.y >= s.y - 12 &&
        pt.y <= s.y + s.h + 12
    );
  };

  // Start pulling a piece toward the wire anchor along the drawn thread path
  const startPullPiece = useCallback(
    (wireIdx, slot, wirePoints = []) => {
      const target = stageLayout.targets[wireIdx];
      if (!target || !slot) return;
      const isCorrect = slot.pieceIdx === wireIdx;
      const startPos = { x: slot.x, y: slot.y, w: slot.w, h: slot.h };
      const endPos = { x: target.x, y: target.y, w: target.w, h: target.h };
      const interior = wirePoints.length > 2 ? wirePoints.slice(1, -1) : [];
      const targetCenter = { x: target.x + target.w / 2, y: target.y + target.h / 2 };
      const slotCenter = { x: slot.cx, y: slot.cy };
      const seamAnchor = { x: stageLayout.seamX, y: target.wireY };
      const slotEdge = { x: cutSide === 'left' ? slot.x + slot.w : slot.x, y: slot.cy };
      const edgeSampler = buildPathSampler([seamAnchor, ...interior, slotEdge]);
      const startedAt = performance.now();
      const pathLenFactor = Math.max(40, edgeSampler.totalLen) / 260;
      const pullMs = Math.max(20, Math.round(pullDurationMs * pathLenFactor));

      const step = (now) => {
        const elapsed = now - startedAt;
        if (elapsed < pullMs) {
          const t = elapsed / pullMs;
          const progress = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const pathT = 1 - progress;
          const edgePt = edgeSampler.sample(pathT);
          const curW = startPos.w + (endPos.w - startPos.w) * progress;
          const cx = cutSide === 'left' ? edgePt.x - curW / 2 : edgePt.x + curW / 2;
          const cy = edgePt.y;
          const wireSlice = edgeSampler.sliceTo(pathT);

          setPullAnim({
            wireIdx,
            pieceIdx: slot.pieceIdx,
            isCorrect,
            phase: 'pull',
            progress,
            cx,
            cy,
            wireSlice,
            startPos,
            endPos,
          });
          animRef.current = requestAnimationFrame(step);
          return;
        }

        // Reached target!
        if (isCorrect) {
          const nextMatched = [...matchedIndices, wireIdx];
          setMatchedIndices(nextMatched);
          setPullAnim(null);
          setCorrectPopIdx(wireIdx);
          if (correctFx.icon) {
            setFeedbackBadge({
              kind: 'correct',
              x: target.x + target.w / 2,
              y: target.y + target.h / 2,
              key: Date.now(),
            });
          }
          if (soundEnabled) {
            playFeedbackTone(nextMatched.length === pieceCount ? 'win' : 'correct');
          }
          setTimeout(() => {
            setCorrectPopIdx((cur) => (cur === wireIdx ? null : cur));
            setFeedbackBadge((fb) => (fb?.kind === 'correct' ? null : fb));
          }, 750);
          return;
        }

        // Wrong piece -> show red X feedback then return directly at fixed speed
        const feedbackMs = 520;
        const returnMs = 360;
        if (elapsed < pullMs + feedbackMs) {
          if (elapsed - pullMs < 25) {
            if (wrongFx.icon) {
              setFeedbackBadge({
                kind: 'wrong',
                x: target.x + target.w / 2,
                y: target.y + target.h / 2,
                key: Date.now(),
              });
            }
            if (soundEnabled) playFeedbackTone('wrong');
          }
          setPullAnim({
            wireIdx,
            pieceIdx: slot.pieceIdx,
            isCorrect: false,
            phase: 'feedback',
            progress: 1,
            cx: wrongFx.anim ? targetCenter.x + Math.sin(elapsed * 0.055) * 7 : targetCenter.x,
            cy: wrongFx.anim ? targetCenter.y + Math.cos(elapsed * 0.04) * 3 : targetCenter.y,
            wireSlice: [seamAnchor],
            startPos,
            endPos,
          });
          animRef.current = requestAnimationFrame(step);
          return;
        }

        const returnElapsed = elapsed - (pullMs + feedbackMs);
        if (returnElapsed < returnMs) {
          const rt = returnElapsed / returnMs;
          const easeBack = rt * rt * (3 - 2 * rt);
          const progress = 1 - easeBack;
          const cx = targetCenter.x + (slotCenter.x - targetCenter.x) * easeBack;
          const cy = targetCenter.y + (slotCenter.y - targetCenter.y) * easeBack;
          setPullAnim({
            wireIdx,
            pieceIdx: slot.pieceIdx,
            isCorrect: false,
            phase: 'return',
            progress,
            cx,
            cy,
            wireSlice: [seamAnchor],
            startPos,
            endPos,
          });
          animRef.current = requestAnimationFrame(step);
          return;
        }

        setPullAnim(null);
        setFeedbackBadge(null);
      };

      cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(step);
    },
    [stageLayout, matchedIndices, pullDurationMs, soundEnabled, pieceCount, correctFx, wrongFx, cutSide]
  );

  // Quickly retract wire when released without reaching any piece
  const startRetractMissWire = useCallback(
    (wireIdx, wirePoints, tipPt) => {
      const target = stageLayout.targets[wireIdx];
      const seamAnchor = { x: stageLayout.seamX, y: target ? target.wireY : tipPt.y };
      const sampler = buildPathSampler(wirePoints.length >= 2 ? wirePoints : [seamAnchor, tipPt]);
      if (wrongFx.icon) {
        setFeedbackBadge({
          kind: 'wrong',
          x: tipPt.x,
          y: tipPt.y,
          key: Date.now(),
        });
      }
      if (soundEnabled) playFeedbackTone('wrong');

      const retractMs = 180;
      const startedAt = performance.now();
      const step = (now) => {
        const elapsed = now - startedAt;
        if (elapsed < retractMs) {
          const t = elapsed / retractMs;
          const ease = 1 - Math.pow(1 - t, 2);
          setPullAnim({
            wireIdx,
            pieceIdx: null,
            isCorrect: false,
            phase: 'miss',
            wireSlice: sampler.sliceTo(1 - ease),
          });
          animRef.current = requestAnimationFrame(step);
          return;
        }
        setPullAnim(null);
        setTimeout(() => {
          setFeedbackBadge((fb) => (fb?.kind === 'wrong' ? null : fb));
        }, 320);
      };
      cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(step);
    },
    [stageLayout, wrongFx.icon, soundEnabled]
  );

  // Wire pointer drag (records drawn thread path)
  const handleStartWireDrag = (e, wireIdx) => {
    if (pullAnim || editingCuts || matchedIndices.includes(wireIdx)) return;
    e.preventDefault();
    e.stopPropagation();
    const target = stageLayout.targets[wireIdx];
    const startAnchor = { x: stageLayout.seamX, y: target ? target.wireY : toStageCoords(e.clientX, e.clientY).y };
    const pt = toStageCoords(e.clientX, e.clientY);
    const pointsRef = [startAnchor, { x: pt.x, y: pt.y }];
    setDraggingWire({ wireIdx, x: pt.x, y: pt.y, points: [...pointsRef] });

    const onMove = (ev) => {
      const rawP = toStageCoords(ev.clientX, ev.clientY);
      const last = pointsRef[pointsRef.length - 1];
      let p = rawP;
      if (enableMaze && mazeData && last) {
        const hitRadius = Math.max(3, wireWidth / 2 + mazeWallWidth / 2 - 1);
        const resolved = resolveMazeMove(last.x, last.y, rawP.x, rawP.y, mazeData.wallSegments, hitRadius);
        p = { x: resolved.x, y: resolved.y };
      }
      setCursorStage(p);
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 6) {
        pointsRef.push({ x: p.x, y: p.y });
      }
      setDraggingWire({ wireIdx, x: p.x, y: p.y, points: [...pointsRef] });
      const hovered = findSlotAtPoint(p);
      setHoveredPieceIdx(hovered ? hovered.pieceIdx : null);
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const rawP = toStageCoords(ev.clientX, ev.clientY);
      const last = pointsRef[pointsRef.length - 1];
      let p = rawP;
      if (enableMaze && mazeData && last) {
        const hitRadius = Math.max(3, wireWidth / 2 + mazeWallWidth / 2 - 1);
        const resolved = resolveMazeMove(last.x, last.y, rawP.x, rawP.y, mazeData.wallSegments, hitRadius);
        p = { x: resolved.x, y: resolved.y };
      }
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 2) {
        pointsRef.push({ x: p.x, y: p.y });
      }
      const slot = findSlotAtPoint(p);
      setDraggingWire(null);
      setHoveredPieceIdx(null);
      if (slot) {
        startPullPiece(wireIdx, slot, pointsRef);
      } else if (Math.hypot(p.x - startAnchor.x, p.y - startAnchor.y) >= 18) {
        startRetractMissWire(wireIdx, pointsRef, p);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Dragging individual piece inside maze to move or swap cells
  const handleDragMazePiece = (e, slot) => {
    if (
      is916Mode ||
      !enableMaze ||
      !mazeData ||
      editingCuts ||
      editingTarget === 'left' ||
      editingTarget === 'blue' ||
      editingTarget === 'maze'
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const getCellAtPoint = (pt) => {
      if (
        pt.x < mazeData.left ||
        pt.x > mazeData.left + mazeData.width ||
        pt.y < mazeData.top ||
        pt.y > mazeData.top + mazeData.height
      ) {
        return null;
      }
      const c = Math.max(0, Math.min(mazeData.cols - 1, Math.floor((pt.x - mazeData.left) / mazeData.cellW)));
      const r = Math.max(0, Math.min(mazeData.rows - 1, Math.floor((pt.y - mazeData.top) / mazeData.cellH)));
      return { r, c };
    };
    const startPt = toStageCoords(e.clientX, e.clientY);
    setMazeDragState({ pieceIdx: slot.pieceIdx, x: startPt.x, y: startPt.y, targetCell: { r: slot.r, c: slot.c } });

    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      setMazeDragState({
        pieceIdx: slot.pieceIdx,
        x: pt.x,
        y: pt.y,
        targetCell: getCellAtPoint(pt),
      });
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const pt = toStageCoords(ev.clientX, ev.clientY);
      const targetCell = getCellAtPoint(pt);
      setMazeDragState(null);
      if (!targetCell) return;
      if (targetCell.r === slot.r && targetCell.c === slot.c) return;
      const occupant = stageLayout.orderedSlots.find(
        (s) => s.pieceIdx !== slot.pieceIdx && s.r === targetCell.r && s.c === targetCell.c
      );
      setMazeCustomCells((prev) => {
        const next = { ...prev, [slot.pieceIdx]: targetCell };
        if (occupant) {
          next[occupant.pieceIdx] = { r: slot.r, c: slot.c };
        }
        return next;
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Dragging individual piece in 'custom' layout mode
  const handleDragCustomPiece = (e, slot) => {
    if (is916Mode || editingCuts || editingTarget === 'left' || editingTarget === 'blue' || pieceLayoutMode !== 'custom') return;
    e.preventDefault();
    e.stopPropagation();
    setDraggingCustomPieceIdx(slot.pieceIdx);
    const startPt = toStageCoords(e.clientX, e.clientY);
    const initCx = slot.cx;
    const initCy = slot.cy;
    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      const nextCx = Math.max(25, Math.min(515, Math.round(initCx + (pt.x - startPt.x))));
      const nextCy = Math.max(25, Math.min(935, Math.round(initCy + (pt.y - startPt.y))));
      setCustomPiecePositions((prev) => ({
        ...prev,
        [slot.pieceIdx]: { cx: nextCx, cy: nextCy },
      }));
    };
    const onUp = () => {
      setDraggingCustomPieceIdx(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Dragging vertical cut line in setup mode
  const handleDragVerticalCutLine = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      const relPct = ((pt.x - stageLayout.fullLeft) / Math.max(1, stageLayout.fullW)) * 100;
      const clamped = Math.max(15, Math.min(85, Math.round(relPct)));
      setSplitXPct(clamped);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Dragging horizontal cut lines in setup mode
  const handleDragCutLine = (e, cutIdx) => {
    e.preventDefault();
    e.stopPropagation();
    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      const rel = (pt.y - stageLayout.fullTop) / Math.max(1, stageLayout.fullH);
      const minBound = cutIdx === 0 ? 0.08 : cutRatios[cutIdx - 1] + 0.08;
      const maxBound = cutIdx === cutRatios.length - 1 ? 0.92 : cutRatios[cutIdx + 1] - 0.08;
      const clamped = Math.max(minBound, Math.min(maxBound, rel));
      setCutRatios((prev) => prev.map((v, i) => (i === cutIdx ? Number(clamped.toFixed(3)) : v)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startPieceIntro = useCallback(() => {
    if (pieceIntroStyle === 'off') {
      setIntroAnim(null);
      setIntroDone(true);
      return;
    }
    cancelAnimationFrame(introAnimRef.current);
    const totalCount = Math.max(1, stageLayout.orderedSlots.length);
    const totalMs = totalCount * 780;
    const startedAt = performance.now();
    setIntroDone(false);
    setIntroAnim({ elapsedMs: 0 });

    const step = (now) => {
      const elapsedMs = now - startedAt;
      if (elapsedMs < totalMs) {
        setIntroAnim({ elapsedMs });
        introAnimRef.current = requestAnimationFrame(step);
        return;
      }
      setIntroAnim(null);
      setIntroDone(true);
    };
    introAnimRef.current = requestAnimationFrame(step);
  }, [pieceIntroStyle, stageLayout.orderedSlots.length]);

  useEffect(() => {
    if (!is916Mode) {
      cancelAnimationFrame(introAnimRef.current);
      const id = requestAnimationFrame(() => {
        setIntroAnim(null);
        setIntroDone(false);
      });
      return () => cancelAnimationFrame(id);
    }
    return undefined;
  }, [is916Mode]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && is916Mode) setIs916Mode(false);
      if (e.key.toLowerCase() === 'r' && is916Mode) resetGame(true);
      if (e.code === 'Space' && is916Mode && pieceIntroStyle !== 'off') {
        e.preventDefault();
        startPieceIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [is916Mode, setIs916Mode, resetGame, pieceIntroStyle, startPieceIntro]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(animRef.current);
      cancelAnimationFrame(introAnimRef.current);
    };
  }, []);

  const handleUploadImage = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(STORAGE_IMG_KEY, file);
    setSourceImage(url);
    resetGame(true);
  };

  const handleUploadSkeleton = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(STORAGE_SKEL_KEY, file);
    setCustomSkeletonImg(url);
    setSkeletonMode('custom');
  };

  const triggerHandPreview = useCallback(() => {
    setPreviewHandVisible(true);
    clearTimeout(handPreviewTimerRef.current);
    handPreviewTimerRef.current = setTimeout(() => {
      setPreviewHandVisible(false);
    }, 3000);
  }, []);

  useEffect(() => () => clearTimeout(handPreviewTimerRef.current), []);

  const handleUploadHand = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(STORAGE_HAND_KEY, file);
    setCustomHandUrl(url);
    setHandType('custom');
    triggerHandPreview();
  };

  // Draw tweezers / 2D finger cursor onto 1080x1920 overlay canvas
  useEffect(() => {
    const canvas = handCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (handType === 'off' || editingCuts) return;
    if (!is916Mode && !previewHandVisible) return;
    const pos = is916Mode ? (cursorStage || { x: 270, y: 480 }) : { x: 270, y: 480 };
    drawGrip(
      ctx,
      { x: pos.x * 2, y: pos.y * 2 },
      { hand: handType, handSize, tilt: handTilt, tipX, tipY },
      handType === 'custom' ? customHandImgRef.current : null,
      Boolean(draggingWire)
    );
  }, [handType, handSize, handTilt, tipX, tipY, cursorStage, draggingWire, editingCuts, is916Mode, previewHandVisible]);

  const activeSkeletonUrl =
    skeletonMode === 'off'
      ? ''
      : skeletonMode === 'custom'
        ? customSkeletonImg || autoSkeletonUrl
        : autoSkeletonUrl;

  const allCompleted = croppedData.pieces.length > 0 && matchedIndices.length === croppedData.pieces.length;

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-hidden relative select-none">
      {/* MOBILE TABS */}
      {!is916Mode && (
        <div className="flex md:hidden items-center gap-1.5 p-2 bg-slate-900 border-b border-slate-800 shrink-0 z-30">
          {[
            { id: 'stage', label: 'Sân khấu', icon: Eye },
            { id: 'image', label: 'Ảnh & Cắt', icon: ImageIcon },
            { id: 'wire', label: 'Dây & Quay', icon: Sliders },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMobileTab(t.id)}
                className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  mobileTab === t.id ? 'bg-sky-500 text-white shadow' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Icon size={13} /> {t.label}
              </button>
            );
          })}
        </div>
      )}

      {/* LEFT SIDEBAR: 1. ẢNH & CHIA MẢNH */}
      {!is916Mode && (
        <aside
          className={`${
            mobileTab === 'image' ? 'flex' : 'hidden md:flex'
          } w-full md:w-[355px] flex-1 md:flex-initial min-h-0 bg-slate-900/95 border-r border-slate-800 p-3.5 flex-col gap-3 overflow-y-auto custom-scrollbar shrink-0 z-20`}
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow text-white">
                <Cable size={16} />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white leading-tight">Nối Dây Ghép Ảnh</h2>
                <p className="text-[10px] text-slate-400">Kéo dây từ nửa trái chọn mảnh bên phải</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCuts(false);
                setEditingTarget(null);
                resetGame(false);
                setIs916Mode(true);
              }}
              className="py-1.5 px-3 rounded-lg bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Play size={13} /> Khởi chạy
            </button>
          </div>

          {/* SECTION 1: IMAGE & CUTS */}
          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0">
            <div className="p-3.5 pb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ImageIcon size={15} className="text-sky-400" /> 1. Ảnh & Chia Mảnh
              </span>
            </div>

            <div className="p-3.5 pt-1 flex flex-col gap-3 text-xs">
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragUpload(true);
                  }}
                  onDragLeave={() => setDragUpload(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragUpload(false);
                    handleUploadImage(e.dataTransfer?.files?.[0]);
                  }}
                  className={`p-2.5 rounded-xl border border-dashed flex items-center gap-3 cursor-pointer transition-colors ${
                    dragUpload ? 'bg-sky-500/20 border-sky-400' : 'bg-slate-950/60 border-slate-700 hover:border-sky-400'
                  }`}
                >
                  <img src={sourceImage} alt="Ảnh gốc" className="w-11 h-11 object-contain rounded-lg bg-slate-900 border border-slate-700" />
                  <div className="flex-1">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <Upload size={13} className="text-sky-400" /> Tải hoặc kéo thả ảnh gốc
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">Tự tách làm 2 nửa: trái nguyên bản, phải cắt rời</p>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleUploadImage(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>

                <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-200">Lớp khung xương bên dưới</span>
                    <span className="font-mono text-[10px] text-sky-300">{skeletonOpacity}%</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'auto_outline', label: 'Nét vẽ' },
                      { id: 'auto_bw', label: 'Trắng đen' },
                      { id: 'custom', label: 'Ảnh riêng' },
                      { id: 'off', label: 'Tắt' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSkeletonMode(m.id)}
                        className={`py-1 px-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          skeletonMode === m.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  {skeletonMode !== 'off' && (
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={skeletonOpacity}
                      onChange={(e) => setSkeletonOpacity(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer"
                    />
                  )}
                  <div
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setDragSkeletonUpload(true);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragSkeletonUpload(true);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                        setDragSkeletonUpload(false);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragSkeletonUpload(false);
                      handleUploadSkeleton(e.dataTransfer?.files?.[0]);
                    }}
                    className={`p-2 rounded-xl border border-dashed flex items-center gap-2.5 transition-colors ${
                      dragSkeletonUpload
                        ? 'bg-sky-500/20 border-sky-400 ring-1 ring-sky-400/50'
                        : 'border-slate-700 hover:border-sky-400 bg-slate-950/60'
                    }`}
                  >
                    <label className="flex-1 min-w-0 flex items-center gap-2.5 cursor-pointer">
                      {customSkeletonImg ? (
                        <img src={customSkeletonImg} alt="Khung xương" className="w-9 h-9 object-contain rounded bg-slate-900 border border-slate-700 shrink-0" />
                      ) : (
                        <Upload size={14} className="text-sky-400 shrink-0" />
                      )}
                      <span className="text-[11px] text-slate-200 truncate">
                        {customSkeletonImg ? 'Tải / kéo thả thay ảnh khung xương' : 'Tải hoặc kéo thả ảnh khung xương'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          handleUploadSkeleton(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {customSkeletonImg && (
                      <button
                        type="button"
                        title="Xóa ảnh khung xương riêng"
                        onClick={() => {
                          setCustomSkeletonImg(null);
                          removeLocalImage(STORAGE_SKEL_KEY);
                          if (skeletonMode === 'custom') setSkeletonMode('auto_outline');
                        }}
                        className="p-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                      >
                        <XIcon size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Đường cắt dọc (Trái / Phải)</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sky-300">{splitXPct}%</span>
                      {splitXPct !== 50 && (
                        <button
                          type="button"
                          onClick={() => setSplitXPct(50)}
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-slate-300 cursor-pointer"
                        >
                          50%
                        </button>
                      )}
                    </div>
                  </div>
                  <input type="range" min={15} max={85} value={splitXPct} onChange={(e) => setSplitXPct(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] text-slate-300">Chiều cắt ảnh dọc</span>
                  <div className="flex flex-col gap-1.5 rounded-xl bg-slate-800/50 border border-slate-700/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">✨ Hiệu ứng mảnh xuất hiện</span>
                    <span className="text-[9px] font-mono text-amber-300">Khởi chạy + Space</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: 'off', label: 'Tắt' },
                      { id: 'scatter', label: 'Tách từ ảnh' },
                      { id: 'drop', label: 'Rơi & nảy' },
                      { id: 'pop', label: 'Bật & xoay' },
                      { id: 'fade', label: 'Hiện sáng' },
                    ].map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => setPieceIntroStyle(fx.id)}
                        className={`py-1 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          pieceIntroStyle === fx.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        {fx.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'right', label: 'Nguyên trái • Cắt phải' },
                      { id: 'left', label: 'Cắt trái • Nguyên phải' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setCutSide(s.id);
                          setMatchedIndices([]);
                          setPullAnim(null);
                        }}
                        className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          cutSide === s.id
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-300">Số mảnh bên phải</span>
                    <span className="font-mono text-sky-300 font-bold">{pieceCount} mảnh</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handleChangePieceCount(n)}
                        className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          pieceCount === n ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTarget(null);
                      setEditingCuts((v) => !v);
                    }}
                    className={`flex-1 py-2 px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                      editingCuts ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                  >
                    {editingCuts ? '✓ Xong chỉnh đường cắt' : '✂️ Kéo đường cắt (Dọc & Ngang)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCutRatios(makeEvenCuts(pieceCount))}
                    className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer"
                  >
                    Chia đều
                  </button>
                </div>

                <div className="flex flex-col gap-2 rounded-xl bg-slate-800/60 border border-slate-700/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">🧩 Chế độ Mê Cung</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEnableMaze((v) => {
                          const next = !v;
                          if (!next && editingTarget === 'maze') setEditingTarget(null);
                          if (next && (editingTarget === 'right' || editingTarget === 'custom')) setEditingTarget(null);
                          return next;
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                        enableMaze
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-800 border-slate-600 text-slate-400'
                      }`}
                    >
                      {enableMaze ? 'Đang bật' : 'Đang tắt'}
                    </button>
                  </div>
                  {enableMaze && (
                    <div className="flex flex-col gap-2 pt-1 border-t border-slate-700/70">
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'easy', label: 'Dễ' },
                          { id: 'medium', label: 'Vừa' },
                          { id: 'hard', label: 'Khó' },
                        ].map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              setMazeDifficulty(d.id);
                              setMazeCustomCells({});
                            }}
                            className={`py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                              mazeDifficulty === d.id
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : 'bg-slate-900/70 border-slate-700 text-slate-300'
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-col gap-1.5 rounded-xl bg-slate-800/50 border border-slate-700/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">✨ Hiệu ứng mảnh xuất hiện</span>
                    <span className="text-[9px] font-mono text-amber-300">Khởi chạy + Space</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: 'off', label: 'Tắt' },
                      { id: 'scatter', label: 'Tách từ ảnh' },
                      { id: 'drop', label: 'Rơi & nảy' },
                      { id: 'pop', label: 'Bật & xoay' },
                      { id: 'fade', label: 'Hiện sáng' },
                    ].map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => setPieceIntroStyle(fx.id)}
                        className={`py-1 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          pieceIntroStyle === fx.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        {fx.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCuts(false);
                            setEditingTarget((t) => (t === 'maze' ? null : 'maze'));
                          }}
                          className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            editingTarget === 'maze'
                              ? 'bg-sky-500 text-slate-950 border-sky-400'
                              : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
                          }`}
                        >
                          {editingTarget === 'maze' ? '✓ Xong mê cung' : '✋ Kéo & cỡ mê cung'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMazeSeed((s) => s + 1);
                            setMazeCustomCells({});
                          }}
                          className="py-1.5 px-2 rounded-lg bg-slate-900/80 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-amber-300 cursor-pointer"
                        >
                          🎲 Đổi mê cung
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span>Kéo thả mảnh trực tiếp trong mê cung để đổi ô</span>
                        {Object.keys(mazeCustomCells).length > 0 && (
                          <button
                            type="button"
                            onClick={() => setMazeCustomCells({})}
                            className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold cursor-pointer shrink-0"
                          >
                            Đặt lại
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>Độ dày tường</span>
                          <span className="font-mono text-sky-300">{mazeWallWidth}px</span>
                        </div>
                        <input
                          type="range"
                          min={3}
                          max={12}
                          value={mazeWallWidth}
                          onChange={(e) => setMazeWallWidth(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-300">Màu tường</span>
                        <div className="flex items-center gap-1.5">
                          {['#1e293b', '#dc2626', '#2563eb', '#059669', '#ffffff'].map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setMazeWallColor(hex)}
                              className={`w-4 h-4 rounded-full border cursor-pointer ${
                                mazeWallColor === hex ? 'border-white ring-2 ring-sky-400' : 'border-slate-500'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                          <input
                            type="color"
                            value={mazeWallColor}
                            onChange={(e) => setMazeWallColor(e.target.value)}
                            className="w-5 h-5 rounded bg-transparent border border-slate-700 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {!enableMaze && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] text-slate-300">Vị trí hiển thị các mảnh</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'right', label: 'Bên phải' },
                      { id: 'top', label: 'Ở trên' },
                      { id: 'bottom', label: 'Ở dưới' },
                      { id: 'custom', label: 'Tự kéo thả' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (opt.id === 'custom') {
                            const seeded = { ...customPiecePositions };
                            stageLayout.orderedSlots.forEach((slot) => {
                              if (!seeded[slot.pieceIdx]) {
                                seeded[slot.pieceIdx] = { cx: Math.round(slot.cx), cy: Math.round(slot.cy) };
                              }
                            });
                            setCustomPiecePositions(seeded);
                            setEditingCuts(false);
                            setEditingTarget('custom');
                          } else if (editingTarget === 'custom') {
                            setEditingTarget(null);
                          }
                          setPieceLayoutMode(opt.id);
                        }}
                        className={`py-1.5 px-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          pieceLayoutMode === opt.id
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                )}

                <div className="flex flex-col gap-1.5 rounded-xl bg-slate-800/50 border border-slate-700/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">✨ Hiệu ứng mảnh xuất hiện</span>
                    <span className="text-[9px] font-mono text-amber-300">Khởi chạy + Space</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: 'off', label: 'Tắt' },
                      { id: 'scatter', label: 'Tách từ ảnh' },
                      { id: 'drop', label: 'Rơi & nảy' },
                      { id: 'pop', label: 'Bật & xoay' },
                      { id: 'fade', label: 'Hiện sáng' },
                    ].map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => setPieceIntroStyle(fx.id)}
                        className={`py-1 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          pieceIntroStyle === fx.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        {fx.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCuts(false);
                      setEditingTarget((t) => (t === 'left' ? null : 'left'));
                    }}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      editingTarget === 'left'
                        ? 'bg-sky-500 text-slate-950 border-sky-400'
                        : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
                    }`}
                  >
                    {editingTarget === 'left' ? '✓ Xong ảnh trái' : '✋ Kéo ảnh trái'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCuts(false);
                      const modeTarget = pieceLayoutMode === 'custom' ? 'custom' : 'right';
                      setEditingTarget((t) => (t === modeTarget ? null : modeTarget));
                    }}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      editingTarget === 'right' || editingTarget === 'custom'
                        ? 'bg-sky-500 text-slate-950 border-sky-400'
                        : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
                    }`}
                  >
                    {pieceLayoutMode === 'custom'
                      ? editingTarget === 'custom'
                        ? '✓ Xong từng mảnh'
                        : '✋ Kéo từng mảnh'
                      : editingTarget === 'right'
                        ? '✓ Xong cụm mảnh'
                        : '✋ Kéo cụm mảnh'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800">
                  <UnboundedScaleControl
                    label="Cỡ nửa trái"
                    value={leftScalePct}
                    onChange={setLeftScalePct}
                    compact
                  />
                  <UnboundedScaleControl
                    label="Cỡ các mảnh"
                    value={rightScalePct}
                    onChange={setRightScalePct}
                    compact
                  />
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-slate-300">
                      <span>Vị trí nửa trái (X)</span>
                      <span className="font-mono text-sky-300">{leftOffsetX}</span>
                    </div>
                    <input type="range" min={-120} max={120} value={leftOffsetX} onChange={(e) => setLeftOffsetX(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-slate-300">
                      <span>Vị trí nửa trái (Y)</span>
                      <span className="font-mono text-sky-300">{leftOffsetY}</span>
                    </div>
                    <input type="range" min={-180} max={180} value={leftOffsetY} onChange={(e) => setLeftOffsetY(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                  </div>
                  {pieceLayoutMode === 'right' && (
                    <div className="flex flex-col gap-1 col-span-2">
                      <div className="flex justify-between text-[10px] text-slate-300">
                        <span>Cột các mảnh (X)</span>
                        <span className="font-mono text-sky-300">{rightColX}</span>
                      </div>
                      <input type="range" min={50} max={490} value={rightColX} onChange={(e) => setRightColX(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                    </div>
                  )}
                  {(pieceLayoutMode === 'top' || pieceLayoutMode === 'bottom') && (
                    <>
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>Vị trí hàng mảnh (X)</span>
                          <span className="font-mono text-sky-300">{rowOffsetX}</span>
                        </div>
                        <input type="range" min={-160} max={160} value={rowOffsetX} onChange={(e) => setRowOffsetX(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                      </div>
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>Vị trí hàng mảnh (Y)</span>
                          <span className="font-mono text-sky-300">{rowOffsetY}</span>
                        </div>
                        <input type="range" min={-180} max={180} value={rowOffsetY} onChange={(e) => setRowOffsetY(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                      </div>
                    </>
                  )}
                  {pieceLayoutMode !== 'custom' && (
                    <div className="flex flex-col gap-1 col-span-2">
                      <div className="flex justify-between text-[10px] text-slate-300">
                        <span>Khoảng cách các mảnh</span>
                        <span className="font-mono text-sky-300">{rightGap}px</span>
                      </div>
                      <input type="range" min={4} max={50} value={rightGap} onChange={(e) => setRightGap(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                    </div>
                  )}
                  {pieceLayoutMode === 'custom' && (
                    <div className="col-span-2 flex items-center justify-between gap-2 rounded-lg bg-slate-800/70 border border-slate-700/80 px-2.5 py-1.5">
                      <span className="text-[10px] text-slate-300">Kéo trực tiếp từng mảnh trên sân khấu</span>
                      <button
                        type="button"
                        onClick={() => setCustomPiecePositions({})}
                        className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-semibold text-slate-200 cursor-pointer shrink-0"
                      >
                        Đặt lại
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => resetGame(true)}
                    className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-sky-300 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Shuffle size={13} /> Trộn lại mảnh
                  </button>
                  <button
                    type="button"
                    onClick={() => resetGame(false)}
                    className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} /> Chơi lại
                  </button>
                </div>

                {/* DRAG-AND-DROP PIECE ORDER LIST */}
                {croppedData.pieces.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
                    <span className="text-[11px] font-bold text-slate-200">
                      {enableMaze ? 'Sắp xếp vị trí mảnh trong mê cung (kéo thả)' : 'Sắp xếp vị trí các mảnh bên phải (kéo thả)'}
                    </span>
                    <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                      {shuffledOrder.map((pieceIdx, posIdx) => {
                        const p = croppedData.pieces[pieceIdx];
                        if (!p) return null;
                        return (
                          <div
                            key={`order-${pieceIdx}`}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = 'move';
                              setDragOrderIdx(posIdx);
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOrderIdx !== null && dragOrderIdx !== posIdx) {
                                setDragOverOrderIdx(posIdx);
                              }
                            }}
                            onDragLeave={() => {
                              setDragOverOrderIdx((v) => (v === posIdx ? null : v));
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (dragOrderIdx !== null && dragOrderIdx !== posIdx) {
                                movePieceOrder(dragOrderIdx, posIdx);
                              }
                              setDragOrderIdx(null);
                              setDragOverOrderIdx(null);
                            }}
                            onDragEnd={() => {
                              setDragOrderIdx(null);
                              setDragOverOrderIdx(null);
                            }}
                            className={`flex items-center gap-2 p-1.5 rounded-xl border cursor-grab active:cursor-grabbing transition-colors ${
                              dragOverOrderIdx === posIdx
                                ? 'bg-sky-500/20 border-sky-400'
                                : dragOrderIdx === posIdx
                                  ? 'opacity-50 bg-slate-800 border-slate-600'
                                  : 'bg-slate-800/70 border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            <GripVertical size={14} className="text-slate-500 shrink-0" />
                            <span className="text-[10px] font-mono font-bold text-sky-300 w-5 text-center shrink-0">
                              #{posIdx + 1}
                            </span>
                            <img
                              src={p.url}
                              alt=""
                              className="w-8 h-8 object-contain rounded bg-slate-900 border border-slate-700 shrink-0"
                            />
                            <span className="flex-1 text-[11px] font-semibold text-slate-200 truncate">
                              Mảnh phần {pieceIdx + 1}
                            </span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={posIdx === 0}
                                onClick={() => movePieceOrder(posIdx, posIdx - 1)}
                                className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:border-sky-400 disabled:opacity-30 cursor-pointer"
                                title="Đưa lên"
                              >
                                <ChevronUp size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={posIdx === shuffledOrder.length - 1}
                                onClick={() => movePieceOrder(posIdx, posIdx + 1)}
                                className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:border-sky-400 disabled:opacity-30 cursor-pointer"
                                title="Đưa xuống"
                              >
                                <ChevronDown size={12} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
          </div>
        </aside>
      )}

      {/* STAGE */}
      <div
        ref={stageWrapperRef}
        className={`${!is916Mode && mobileTab !== 'stage' ? 'hidden md:flex' : 'flex'} items-center justify-center overflow-hidden ${
          is916Mode ? 'fixed inset-0 w-full h-[100dvh] z-50 bg-slate-950' : 'flex-1 min-h-0 w-full relative bg-slate-950 p-2 sm:p-4'
        }`}
      >
        <div
          className="relative flex items-center justify-center overflow-hidden shadow-2xl rounded-xl"
          style={{
            ...(is916Mode
              ? {
                  width: `${Math.round((isPortraitStage ? 540 : 960) * stageScale)}px`,
                  height: `${Math.round((isPortraitStage ? 960 : 540) * stageScale)}px`,
                }
              : {
                  width: `${Math.round((isPortraitStage ? 540 : 960) * stageScale)}px`,
                  height: `${Math.round((isPortraitStage ? 960 : 540) * stageScale)}px`,
                }),
          }}
        >
          <div
            ref={stageBoardRef}
            onPointerMove={(e) => setCursorStage(toStageCoords(e.clientX, e.clientY))}
            onPointerLeave={() => setCursorStage(null)}
            className={`relative shrink-0 overflow-hidden ${is916Mode && handType !== 'off' && !editingCuts ? 'cursor-none' : ''}`}
            style={{
              width: '540px',
              height: '960px',
              backgroundColor: bgMode === 'paper' ? '#fafaf8' : '#020617',
              backgroundImage: bgMode === 'dark' ? `url(${darkTexture})` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              transform: `rotate(${isPortraitStage ? 0 : -90}deg) scale(${stageScale})`,
              transformOrigin: 'center center',
            }}
          >
            {bgMode === 'stage' && <StageBackgroundOverlay />}

            {/* BLUE PANEL BEHIND CHARACTER */}
            {enableBluePanel && (
              <div
                className="absolute pointer-events-none z-[2]"
                style={{
                  width: bluePanel.width,
                  height: bluePanel.height,
                  left: (540 - bluePanel.width) / 2 + bluePanel.x,
                  top: (960 - bluePanel.height) / 2 + bluePanel.y,
                  backgroundColor: bluePanel.color,
                }}
              />
            )}

            {/* LAYER 1 (BOTTOM): FULL SKELETON / OUTLINE UNDERLAY */}
            {activeSkeletonUrl && (
              <img
                src={activeSkeletonUrl}
                alt="Khung xương nền"
                draggable={false}
                className="absolute pointer-events-none select-none z-[5] max-w-none max-h-none"
                style={{
                  left: stageLayout.fullLeft,
                  top: stageLayout.fullTop,
                  width: stageLayout.fullW,
                  height: stageLayout.fullH,
                  maxWidth: 'none',
                  maxHeight: 'none',
                  opacity: skeletonOpacity / 100,
                }}
              />
            )}

            {/* LAYER 2 (TOP): INTACT HALF (ORIGINAL IMAGE) */}
            {croppedData.leftUrl && (
              <img
                src={croppedData.leftUrl}
                alt="Nửa nguyên bản"
                draggable={false}
                className="absolute pointer-events-none select-none z-10 max-w-none max-h-none"
                style={{
                  left: stageLayout.intactLeft,
                  top: stageLayout.fullTop,
                  width: stageLayout.intactWidth,
                  height: stageLayout.fullH,
                  maxWidth: 'none',
                  maxHeight: 'none',
                }}
              />
            )}

            {/* MATCHED RIGHT PIECES (snapped cleanly to seamX) */}
            {matchedIndices.map((idx) => {
              const p = croppedData.pieces[idx];
              const target = stageLayout.targets[idx];
              if (!p || !target) return null;
              const isJustMatched = correctPopIdx === idx;
              return (
                <img
                  key={`matched-${idx}`}
                  src={p.url}
                  alt=""
                  draggable={false}
                  className={`absolute pointer-events-none select-none z-10 max-w-none max-h-none transition-transform duration-200 ${
                    isJustMatched && correctFx.anim ? 'scale-[1.04]' : ''
                  }`}
                  style={{
                    left: target.x,
                    top: target.y,
                    width: target.w,
                    height: target.h,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    filter: isJustMatched && correctFx.glow ? 'drop-shadow(0 0 12px rgba(16,185,129,0.75))' : undefined,
                  }}
                />
              );
            })}

            {/* SHUFFLED PIECES */}
            {stageLayout.orderedSlots.map((slot, orderIdx) => {
              const p = croppedData.pieces[slot.pieceIdx];
              if (!p) return null;
              if (matchedIndices.includes(slot.pieceIdx)) return null;
              if (pullAnim && pullAnim.pieceIdx === slot.pieceIdx) return null;
              const isHovered = hoveredPieceIdx === slot.pieceIdx;
              const canDragCustom =
                !is916Mode &&
                !editingCuts &&
                !enableMaze &&
                editingTarget !== 'left' &&
                editingTarget !== 'blue' &&
                editingTarget !== 'maze' &&
                pieceLayoutMode === 'custom';
              const canDragMaze =
                !is916Mode &&
                enableMaze &&
                !editingCuts &&
                editingTarget !== 'left' &&
                editingTarget !== 'blue' &&
                editingTarget !== 'maze';
              const isDraggingCustom = draggingCustomPieceIdx === slot.pieceIdx;
              const isDraggingMaze = mazeDragState?.pieceIdx === slot.pieceIdx;

              // Piece intro animation (after launch + Spacebar)
              const waitingIntro = is916Mode && pieceIntroStyle !== 'off' && !introAnim && !introDone;
              let introLeft = isDraggingMaze ? mazeDragState.x - slot.w / 2 : slot.x;
              let introTop = isDraggingMaze ? mazeDragState.y - slot.h / 2 : slot.y;
              let introW = slot.w;
              let introH = slot.h;
              let introOpacity = 1;
              let introTransform = '';
              let introFilter = '';
              const target = stageLayout.targets[slot.pieceIdx];

              if (waitingIntro) {
                if (pieceIntroStyle === 'scatter' && target) {
                  introLeft = target.x;
                  introTop = target.y;
                  introW = target.w;
                  introH = target.h;
                  introOpacity = 1;
                } else {
                  introOpacity = 0;
                }
              } else if (is916Mode && introAnim && pieceIntroStyle !== 'off') {
                const perMs = 780;
                const staggerMs = 780;
                const rawT = Math.max(0, Math.min(1, (introAnim.elapsedMs - orderIdx * staggerMs) / perMs));
                const splitT = 0.62;
                const p1 = Math.min(1, rawT / splitT);
                const p2 = rawT <= splitT ? 0 : Math.min(1, (rawT - splitT) / (1 - splitT));
                const ease1InOut = p1 < 0.5 ? 2 * p1 * p1 : 1 - Math.pow(-2 * p1 + 2, 2) / 2;
                const ease1Out = 1 - Math.pow(1 - p1, 3);
                const c1 = 1.70158;
                const ease1Back = 1 + (c1 + 1) * Math.pow(p1 - 1, 3) + c1 * Math.pow(p1 - 1, 2);
                const shrinkEase = p2 < 0.5 ? 2 * p2 * p2 : 1 - Math.pow(-2 * p2 + 2, 2) / 2;

                const origW = target ? target.w : slot.w;
                const origH = target ? target.h : slot.h;
                introW = origW + (slot.w - origW) * shrinkEase;
                introH = origH + (slot.h - origH) * shrinkEase;

                const centerX = enableMaze && mazeData ? mazeData.left + mazeData.width / 2 : 270;
                const centerY = enableMaze && mazeData ? mazeData.top + mazeData.height / 2 : 480;
                const curCx = centerX + (slot.cx - centerX) * shrinkEase;
                const curCy = centerY + (slot.cy - centerY) * shrinkEase;

                if (rawT <= 0.001) {
                  if (pieceIntroStyle === 'scatter' && target) {
                    introLeft = target.x;
                    introTop = target.y;
                    introW = target.w;
                    introH = target.h;
                    introOpacity = 1;
                  } else {
                    introOpacity = 0;
                  }
                } else if (pieceIntroStyle === 'scatter') {
                  if (target) {
                    const startCx = target.x + target.w / 2;
                    const startCy = target.y + target.h / 2;
                    const scatterCx = startCx + (slot.cx - startCx) * ease1InOut;
                    const scatterCy = startCy + (slot.cy - startCy) * ease1InOut - Math.sin(Math.PI * p1) * 36;
                    introLeft = scatterCx - introW / 2;
                    introTop = scatterCy - introH / 2;
                  }
                  introOpacity = 1;
                  introTransform = `rotate(${(Math.sin(Math.PI * p1) * (orderIdx % 2 === 0 ? -12 : 12)).toFixed(2)}deg)`;
                } else if (pieceIntroStyle === 'drop') {
                  introLeft = curCx - introW / 2;
                  introTop = curCy - introH / 2 - (1 - ease1Back) * 90;
                  introOpacity = Math.min(1, p1 * 2.5);
                  const sc = 0.75 + 0.25 * ease1Back;
                  introTransform = `scale(${sc.toFixed(3)})`;
                } else if (pieceIntroStyle === 'pop') {
                  introLeft = curCx - introW / 2;
                  introTop = curCy - introH / 2;
                  const sc = Math.max(0.05, ease1Back);
                  introOpacity = Math.min(1, p1 * 3);
                  introTransform = `scale(${sc.toFixed(3)}) rotate(${((1 - ease1Out) * (orderIdx % 2 === 0 ? -18 : 18)).toFixed(2)}deg)`;
                } else if (pieceIntroStyle === 'fade') {
                  introLeft = curCx - introW / 2;
                  introTop = curCy - introH / 2;
                  introOpacity = ease1Out;
                  const glowAmt = Math.sin(Math.PI * p1);
                  if (glowAmt > 0.05) {
                    introFilter = `drop-shadow(0 0 ${(14 * glowAmt).toFixed(1)}px rgba(56,189,248,${(0.85 * glowAmt).toFixed(2)}))`;
                  }
                }
              }

              return (
                <div
                  key={`slot-${slot.pieceIdx}`}
                  onPointerDown={
                    canDragMaze
                      ? (e) => handleDragMazePiece(e, slot)
                      : canDragCustom
                        ? (e) => handleDragCustomPiece(e, slot)
                        : undefined
                  }
                  className={`absolute transition-transform duration-150 ${
                    isDraggingCustom || isDraggingMaze
                      ? 'z-[35] cursor-grabbing touch-none ring-2 ring-dashed ring-sky-300 rounded-md'
                      : introAnim
                        ? 'z-[30]'
                        : canDragCustom || canDragMaze
                          ? `z-30 cursor-grab active:cursor-grabbing touch-none ${
                              editingTarget === 'custom' ? 'ring-2 ring-dashed ring-sky-400 rounded-md' : ''
                            }`
                          : isHovered
                            ? 'z-[25]'
                            : 'z-10'
                  } ${isHovered ? 'scale-[1.04] ring-2 ring-sky-400 rounded-md' : ''}`}
                  style={{
                    left: introLeft,
                    top: introTop,
                    width: introW,
                    height: introH,
                    opacity: introOpacity,
                    transform: introTransform || undefined,
                    filter: introFilter || undefined,
                    pointerEvents: waitingIntro ? 'none' : undefined,
                  }}
                >
                  <img src={p.url} alt="" draggable={false} className="w-full h-full object-fill pointer-events-none select-none drop-shadow-md" />
                </div>
              );
            })}

            {/* ANIMATED PULLING PIECE */}
            {pullAnim && (() => {
              const p = croppedData.pieces[pullAnim.pieceIdx];
              if (!p) return null;
              const { startPos, endPos, progress, phase, cx, cy } = pullAnim;
              const w = startPos.w + (endPos.w - startPos.w) * progress;
              const h = startPos.h + (endPos.h - startPos.h) * progress;
              const x = cx - w / 2;
              const y = cy - h / 2;
              const isWrongFeedback = phase === 'feedback' && !pullAnim.isCorrect;
              return (
                <img
                  src={p.url}
                  alt=""
                  draggable={false}
                  className={`absolute z-[35] pointer-events-none select-none max-w-none max-h-none ${
                    isWrongFeedback && wrongFx.glow ? 'brightness-110' : ''
                  }`}
                  style={{
                    left: x,
                    top: y,
                    width: w,
                    height: h,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    filter: isWrongFeedback
                      ? wrongFx.glow
                        ? 'drop-shadow(0 0 12px rgba(239,68,68,0.75))'
                        : 'none'
                      : 'drop-shadow(0 8px 14px rgba(0,0,0,0.35))',
                  }}
                />
              );
            })()}

            {/* SVG LAYER: WIRE STUBS + ACTIVE DRAGGED WIRE + PULLING WIRE */}
            <svg viewBox="0 0 540 960" className="absolute inset-0 w-full h-full z-20 pointer-events-none overflow-visible">
              {stageLayout.targets.map((t, idx) => {
                if (matchedIndices.includes(idx)) return null;
                const isDraggingThis = draggingWire?.wireIdx === idx;
                const isPullingThis = pullAnim?.wireIdx === idx;

                if (isDraggingThis) {
                  const sx = stageLayout.seamX;
                  const sy = t.wireY;
                  const ex = draggingWire.x;
                  const ey = draggingWire.y;
                  const d = pointsToSmoothSvgPath(draggingWire.points || [{ x: sx, y: sy }, { x: ex, y: ey }]);
                  return (
                    <g key={`wire-${idx}`}>
                      <path
                        d={d}
                        fill="none"
                        stroke={wireColor}
                        strokeWidth={wireWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx={sx} cy={sy} r={4.5} fill={wireColor} />
                      <circle cx={ex} cy={ey} r={5.5} fill={wireColor} stroke="#ffffff" strokeWidth={1.5} />
                    </g>
                  );
                }

                if (isPullingThis) {
                  const d = pointsToSmoothSvgPath(pullAnim.wireSlice || [{ x: stageLayout.seamX, y: t.wireY }]);
                  return (
                    <g key={`wire-${idx}`}>
                      <path
                        d={d}
                        fill="none"
                        stroke={wireColor}
                        strokeWidth={wireWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx={stageLayout.seamX} cy={t.wireY} r={4} fill={wireColor} />
                    </g>
                  );
                }

                // Idle wire stub sticking out from seamX toward the cut side
                const sx = stageLayout.seamX;
                const sy = t.wireY;
                const dir = cutSide === 'left' ? -1 : 1;
                return (
                  <g key={`wire-${idx}`}>
                    <path
                      d={`M ${sx} ${sy} Q ${sx + 10 * dir} ${sy + 3} ${sx + 20 * dir} ${sy + 1}`}
                      fill="none"
                      stroke={wireColor}
                      strokeWidth={wireWidth}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </svg>

            {/* INTERACTIVE WIRE HIT HANDLES AT SEAM */}
            {!editingCuts &&
              stageLayout.targets.map((t, idx) => {
                if (matchedIndices.includes(idx)) return null;
                return (
                  <div
                    key={`hit-wire-${idx}`}
                    onPointerDown={(e) => handleStartWireDrag(e, idx)}
                    title="Kéo sợi dây này nối với mảnh ghép"
                    className="absolute z-30 -translate-y-1/2 cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
                    style={{
                      left: cutSide === 'left' ? stageLayout.seamX - 34 : stageLayout.seamX - 10,
                      top: t.wireY,
                      width: 44,
                      height: Math.max(28, Math.min(54, t.h * 0.7)),
                    }}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border-2 border-white shadow transition-transform hover:scale-125"
                      style={{ backgroundColor: wireColor, marginLeft: cutSide === 'left' ? -16 : 16 }}
                    />
                  </div>
                );
              })}

            {/* VERTICAL & HORIZONTAL CUT LINE EDITORS (SETUP MODE) */}
            {editingCuts && !is916Mode && (
              <div className="absolute inset-0 z-30">
                <div
                  onPointerDown={handleDragVerticalCutLine}
                  className="absolute top-0 bottom-0 -translate-x-1/2 w-6 flex justify-center cursor-ew-resize touch-none z-10"
                  style={{ left: stageLayout.seamX }}
                >
                  <div className="h-full border-l-2 border-dashed border-sky-400 shadow" />
                  <span
                    className="absolute px-2 py-0.5 rounded bg-sky-500 text-slate-950 text-[10px] font-extrabold shadow whitespace-nowrap"
                    style={{ top: Math.max(12, stageLayout.fullTop - 26) }}
                  >
                    ✂️ Dọc {splitXPct}%
                  </span>
                </div>
                {cutRatios.map((ratio, idx) => {
                  const y = stageLayout.fullTop + ratio * stageLayout.fullH;
                  return (
                    <div
                      key={`cut-${idx}`}
                      onPointerDown={(e) => handleDragCutLine(e, idx)}
                      className="absolute left-0 right-0 -translate-y-1/2 h-6 flex items-center cursor-ns-resize touch-none"
                      style={{ top: y }}
                    >
                      <div className="w-full border-t-2 border-dashed border-amber-400 shadow" />
                      <span className="absolute left-3 px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold shadow">
                        ✂️ Đường cắt {idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* MAZE OVERLAY (WALLS & CORRIDORS) */}
            {enableMaze && mazeData && (
              <svg
                viewBox="0 0 540 960"
                className="absolute inset-0 w-full h-full z-[15] pointer-events-none overflow-visible"
              >
                <rect
                  x={mazeData.left}
                  y={mazeData.top}
                  width={mazeData.width}
                  height={mazeData.height}
                  rx={10}
                  fill="rgba(255,255,255,0.06)"
                />
                {mazeDragState?.targetCell && (
                  <rect
                    x={mazeData.left + mazeDragState.targetCell.c * mazeData.cellW + 2}
                    y={mazeData.top + mazeDragState.targetCell.r * mazeData.cellH + 2}
                    width={Math.max(4, mazeData.cellW - 4)}
                    height={Math.max(4, mazeData.cellH - 4)}
                    rx={6}
                    fill="rgba(56,189,248,0.22)"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                )}
                {mazeData.wallSegments.map((s, idx) => (
                  <line
                    key={`mw-${idx}`}
                    x1={s.x1}
                    y1={s.y1}
                    x2={s.x2}
                    y2={s.y2}
                    stroke={mazeWallColor}
                    strokeWidth={mazeWallWidth}
                    strokeLinecap="round"
                  />
                ))}
              </svg>
            )}

            {/* FEEDBACK BADGE: GREEN CHECK OR RED X */}
            {feedbackBadge &&
              ((feedbackBadge.kind === 'correct' && correctFx.icon) ||
                (feedbackBadge.kind === 'wrong' && wrongFx.icon)) && (
              <div
                key={feedbackBadge.key}
                className="absolute z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: feedbackBadge.x, top: feedbackBadge.y }}
              >
                {feedbackBadge.kind === 'correct' ? (
                  <div
                    className={`w-16 h-16 rounded-full bg-emerald-500 text-white border-4 border-white shadow-2xl flex items-center justify-center ${
                      correctFx.anim ? 'animate-bounce' : ''
                    }`}
                  >
                    <Check size={36} strokeWidth={3.5} />
                  </div>
                ) : (
                  <div
                    className={`w-16 h-16 rounded-full bg-rose-600 text-white border-4 border-white shadow-2xl flex items-center justify-center ${
                      wrongFx.anim ? 'animate-pulse' : ''
                    }`}
                  >
                    <XIcon size={36} strokeWidth={3.5} />
                  </div>
                )}
              </div>
            )}

            {/* COMPLETION BANNER */}
            {allCompleted && !is916Mode && (
              <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full bg-emerald-500 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5">
                <Check size={14} strokeWidth={3} /> Hoàn thành ghép ảnh!
              </div>
            )}

            {/* STAGE DRAG & RESIZE OVERLAY (LEFT / RIGHT / BLUE PANEL) */}
            {editingTarget && !is916Mode && (() => {
              let box = null;
              if (editingTarget === 'blue' && enableBluePanel) {
                box = {
                  left: (540 - bluePanel.width) / 2 + bluePanel.x,
                  top: (960 - bluePanel.height) / 2 + bluePanel.y,
                  width: bluePanel.width,
                  height: bluePanel.height,
                };
              } else if (editingTarget === 'maze' && enableMaze) {
                box = {
                  left: 270 - mazeBox.width / 2 + mazeBox.x,
                  top: 480 - mazeBox.height / 2 + mazeBox.y,
                  width: mazeBox.width,
                  height: mazeBox.height,
                };
              } else if (editingTarget === 'left') {
                box = {
                  left: stageLayout.fullLeft,
                  top: stageLayout.fullTop,
                  width: stageLayout.fullW,
                  height: stageLayout.fullH,
                };
              } else if (editingTarget === 'right' && stageLayout.orderedSlots.length > 0) {
                const slots = stageLayout.orderedSlots;
                const minX = Math.min(...slots.map((s) => s.x));
                const minY = Math.min(...slots.map((s) => s.y));
                const maxX = Math.max(...slots.map((s) => s.x + s.w));
                const maxY = Math.max(...slots.map((s) => s.y + s.h));
                box = { left: minX, top: minY, width: maxX - minX, height: maxY - minY };
              }
              if (!box) return null;

              const startDragBox = (e, isResize) => {
                e.preventDefault();
                e.stopPropagation();
                const startClientX = e.clientX;
                const startClientY = e.clientY;
                const initBlue = { ...bluePanel };
                const initMaze = { ...mazeBox };
                const initLeft = { x: leftOffsetX, y: leftOffsetY, scale: leftScalePct };
                const initRight = {
                  x: rightColX,
                  y: rightOffsetY,
                  rowX: rowOffsetX,
                  rowY: rowOffsetY,
                  scale: rightScalePct,
                };
                const target = editingTarget;

                const onMove = (ev) => {
                  const dxRaw = (ev.clientX - startClientX) / Math.max(0.1, stageScale);
                  const dyRaw = (ev.clientY - startClientY) / Math.max(0.1, stageScale);
                  const dx = isPortraitStage ? dxRaw : -dyRaw;
                  const dy = isPortraitStage ? dyRaw : dxRaw;

                  if (target === 'blue') {
                    if (isResize) {
                      setBluePanel({
                        ...initBlue,
                        width: Math.max(20, Math.min(540, Math.round(initBlue.width + 2 * dx))),
                        height: Math.max(20, Math.min(960, Math.round(initBlue.height + 2 * dy))),
                      });
                    } else {
                      setBluePanel({
                        ...initBlue,
                        x: Math.max(-270, Math.min(270, Math.round(initBlue.x + dx))),
                        y: Math.max(-480, Math.min(480, Math.round(initBlue.y + dy))),
                      });
                    }
                  } else if (target === 'maze') {
                    if (isResize) {
                      setMazeBox({
                        ...initMaze,
                        width: Math.max(140, Math.min(520, Math.round(initMaze.width + 2 * dx))),
                        height: Math.max(120, Math.min(820, Math.round(initMaze.height + 2 * dy))),
                      });
                    } else {
                      setMazeBox({
                        ...initMaze,
                        x: Math.max(-240, Math.min(240, Math.round(initMaze.x + dx))),
                        y: Math.max(-420, Math.min(420, Math.round(initMaze.y + dy))),
                      });
                    }
                  } else if (target === 'left') {
                    if (isResize) {
                      const deltaScale = (200 * (dx * box.width + dy * box.height)) / Math.max(1, box.width * box.width + box.height * box.height);
                      setLeftScalePct(Math.max(1, Math.round(initLeft.scale + deltaScale * (initLeft.scale / 100))));
                    } else {
                      setLeftOffsetX(Math.max(-200, Math.min(200, Math.round(initLeft.x + dx))));
                      setLeftOffsetY(Math.max(-260, Math.min(260, Math.round(initLeft.y + dy))));
                    }
                  } else if (target === 'right') {
                    if (isResize) {
                      const deltaScale = (200 * (dx * box.width + dy * box.height)) / Math.max(1, box.width * box.width + box.height * box.height);
                      setRightScalePct(Math.max(1, Math.round(initRight.scale + deltaScale * (initRight.scale / 100))));
                    } else if (pieceLayoutMode === 'top' || pieceLayoutMode === 'bottom') {
                      setRowOffsetX(Math.max(-220, Math.min(220, Math.round(initRight.rowX + dx))));
                      setRowOffsetY(Math.max(-420, Math.min(420, Math.round(initRight.rowY + dy))));
                    } else {
                      setRightColX(Math.max(40, Math.min(510, Math.round(initRight.x + dx))));
                      setRightOffsetY(Math.max(-260, Math.min(260, Math.round(initRight.y + dy))));
                    }
                  }
                };
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              };

              return (
                <div
                  onPointerDown={(e) => startDragBox(e, false)}
                  className="absolute z-30 border-2 border-dashed border-sky-300 cursor-move touch-none"
                  style={box}
                >
                  <span
                    onPointerDown={(e) => startDragBox(e, true)}
                    className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize text-xs font-bold"
                  >
                    ↘
                  </span>
                </div>
              );
            })()}

            {/* FLOATING EDIT HEADER BAR (TOP / BOTTOM TOGGLEABLE) */}
            {!is916Mode && (editingCuts || editingTarget) && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className={`absolute left-3 right-3 z-50 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/92 backdrop-blur-md border border-slate-700/90 shadow-2xl ${
                  editBarPos === 'bottom' ? 'bottom-3' : 'top-3'
                }`}
              >
                <span className="text-[11px] font-bold text-slate-100 truncate">
                  {editingCuts
                    ? '✂️ Đang chỉnh đường cắt'
                    : editingTarget === 'left'
                      ? '✋ Đang kéo ảnh trái'
                      : editingTarget === 'right'
                        ? '✋ Đang kéo cụm mảnh'
                        : editingTarget === 'custom'
                          ? '✋ Kéo thả từng mảnh'
                          : editingTarget === 'maze'
                            ? '🧩 Đang chỉnh mê cung'
                            : '🟦 Đang chỉnh nền xanh'}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditBarPos((p) => (p === 'top' ? 'bottom' : 'top'))}
                    title="Chuyển vị trí thanh công cụ lên trên / xuống dưới"
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-semibold text-slate-200 cursor-pointer"
                  >
                    {editBarPos === 'top' ? '⬇ Dưới' : '⬆ Trên'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCuts(false);
                      setEditingTarget(null);
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shadow cursor-pointer"
                  >
                    ✓ Hoàn tất
                  </button>
                </div>
              </div>
            )}

            {/* TWEEZERS / 2D FINGER CURSOR OVERLAY */}
            <canvas
              ref={handCanvasRef}
              width={1080}
              height={1920}
              className="pointer-events-none absolute inset-0 w-full h-full z-40"
            />
          </div>
        </div>
      </div>

      {/* RIGHT SIDEBAR: 2. SỢI DÂY, ÂM THANH & NỀN */}
      {!is916Mode && (
        <aside
          className={`${
            mobileTab === 'wire' ? 'flex' : 'hidden md:flex'
          } w-full md:w-[355px] flex-1 md:flex-initial min-h-0 bg-slate-900/95 border-l border-slate-800 p-3.5 flex-col gap-3 overflow-y-auto custom-scrollbar shrink-0 z-20`}
        >
          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0">
            <div className="p-3.5 pb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Sliders size={15} className="text-amber-400" /> 2. Sợi Dây, Âm Thanh & Nền
              </span>
            </div>

            <div className="p-3.5 pt-1 flex flex-col gap-3 text-xs">
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-300">Màu sợi dây</span>
                <div className="flex items-center gap-2">
                  {WIRE_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.name}
                      onClick={() => setWireColor(c.hex)}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        wireColor === c.hex ? 'border-white ring-2 ring-sky-400' : 'border-white/30'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={wireColor}
                    onChange={(e) => setWireColor(e.target.value)}
                    className="w-7 h-7 rounded bg-transparent border border-slate-700 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Độ dày sợi dây</span>
                  <span className="font-mono text-sky-300">{wireWidth}px</span>
                </div>
                <input type="range" min={1} max={8} value={wireWidth} onChange={(e) => setWireWidth(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
              </div>

              {(() => {
                const pullHalfSpan = Math.min(400, Math.floor(Math.max(20, pullSliderCenter - 20) / 10) * 10);
                const pullSliderMin = pullSliderCenter - pullHalfSpan;
                const pullSliderMax = pullSliderCenter + pullHalfSpan;
                const commitPullCenter = (val) => {
                  const clamped = Math.max(20, Math.min(5000, Math.round(val)));
                  setPullDurationMs(clamped);
                  setPullSliderCenter(clamped);
                  setPullInputText(String(clamped));
                };
                return (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                      <span>Tốc độ dây kéo mảnh</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={20}
                          max={5000}
                          step={10}
                          value={pullInputText}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setPullInputText(raw);
                            const num = Number(raw);
                            if (raw.trim() !== '' && !Number.isNaN(num) && num >= 20 && num <= 5000) {
                              const rounded = Math.round(num);
                              setPullDurationMs(rounded);
                              setPullSliderCenter(rounded);
                            }
                          }}
                          onBlur={() => {
                            const num = Number(pullInputText);
                            const valid = pullInputText.trim() !== '' && !Number.isNaN(num) ? num : pullDurationMs;
                            commitPullCenter(valid);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            }
                          }}
                          className="w-16 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-right font-mono text-[11px] text-amber-300 focus:outline-none focus:border-amber-400"
                        />
                        <span className="font-mono text-[10px] text-slate-400">ms</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={pullSliderMin}
                      max={pullSliderMax}
                      step={10}
                      value={pullDurationMs}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setPullDurationMs(v);
                        setPullInputText(String(v));
                      }}
                      onPointerUp={(e) => commitPullCenter(Number(e.currentTarget.value))}
                      onTouchEnd={(e) => commitPullCenter(Number(e.currentTarget.value))}
                      onKeyUp={(e) => commitPullCenter(Number(e.currentTarget.value))}
                      className="accent-amber-400 cursor-pointer"
                    />
                    <div className="flex justify-between text-[9px] font-mono text-slate-500">
                      <span>{pullSliderMin}ms</span>
                      <span className="text-amber-400/80">{pullSliderCenter}ms</span>
                      <span>{pullSliderMax}ms</span>
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] text-slate-300">Nền sân khấu</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'stage', label: 'Ảnh nền' },
                    { id: 'dark', label: 'Đen vân dọc' },
                    { id: 'paper', label: 'Giấy trắng' },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBgMode(b.id)}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        bgMode === b.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* BLUE PANEL SETTINGS */}
              <div className="flex flex-col gap-2 p-2.5 rounded-xl border border-slate-700/80 bg-slate-950/50">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableBluePanel}
                      onChange={(e) => {
                        setEnableBluePanel(e.target.checked);
                        if (!e.target.checked && editingTarget === 'blue') setEditingTarget(null);
                      }}
                      className="accent-sky-400 cursor-pointer"
                    />
                    Nền xanh sau nhân vật
                  </label>
                  {enableBluePanel && (
                    <button
                      type="button"
                      onClick={() => setBluePanel(DEFAULT_BLUE_PANEL)}
                      className="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 cursor-pointer"
                    >
                      Đặt lại
                    </button>
                  )}
                </div>
                {enableBluePanel && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCuts(false);
                        setEditingTarget((t) => (t === 'blue' ? null : 'blue'));
                      }}
                      className={`w-full py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        editingTarget === 'blue'
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
                      }`}
                    >
                      {editingTarget === 'blue' ? '✓ Xong chỉnh nền xanh' : '✋ Kéo vị trí & cỡ nền xanh'}
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PANEL_COLORS.map(([name, hex]) => (
                        <button
                          key={hex}
                          type="button"
                          title={name}
                          onClick={() => setBluePanel((p) => ({ ...p, color: hex }))}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                            bluePanel.color === hex ? 'border-white ring-2 ring-sky-400' : 'border-white/25'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={bluePanel.color}
                        onChange={(e) => setBluePanel((p) => ({ ...p, color: e.target.value }))}
                        className="w-6 h-6 rounded bg-transparent border border-slate-700 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>Rộng</span>
                          <span className="font-mono text-sky-300">{bluePanel.width}</span>
                        </div>
                        <input type="range" min={20} max={540} value={bluePanel.width} onChange={(e) => setBluePanel((p) => ({ ...p, width: Number(e.target.value) }))} className="accent-sky-400 cursor-pointer" />
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>Cao</span>
                          <span className="font-mono text-sky-300">{bluePanel.height}</span>
                        </div>
                        <input type="range" min={20} max={960} value={bluePanel.height} onChange={(e) => setBluePanel((p) => ({ ...p, height: Number(e.target.value) }))} className="accent-sky-400 cursor-pointer" />
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>Vị trí X</span>
                          <span className="font-mono text-sky-300">{bluePanel.x}</span>
                        </div>
                        <input type="range" min={-270} max={270} value={bluePanel.x} onChange={(e) => setBluePanel((p) => ({ ...p, x: Number(e.target.value) }))} className="accent-sky-400 cursor-pointer" />
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>Vị trí Y</span>
                          <span className="font-mono text-sky-300">{bluePanel.y}</span>
                        </div>
                        <input type="range" min={-480} max={480} value={bluePanel.y} onChange={(e) => setBluePanel((p) => ({ ...p, y: Number(e.target.value) }))} className="accent-sky-400 cursor-pointer" />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className={`py-2 px-3 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-2 cursor-pointer ${
                  soundEnabled ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200' : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                {soundEnabled ? 'Âm thanh Đúng / Sai: Bật' : 'Âm thanh Đúng / Sai: Tắt'}
              </button>

              <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
                <span className="text-[11px] font-bold text-slate-200">Hiệu ứng khi ghép Đúng / Sai</span>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-emerald-300">Khi ghép đúng</span>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { key: 'anim', label: 'Hiệu ứng động' },
                      { key: 'icon', label: 'Tích xanh' },
                      { key: 'glow', label: 'Mờ xung quanh' },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setCorrectFx((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))}
                        className={`py-1.5 px-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          correctFx[opt.key]
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-rose-300">Khi ghép sai</span>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { key: 'anim', label: 'Hiệu ứng động' },
                      { key: 'icon', label: 'Dấu X đỏ' },
                      { key: 'glow', label: 'Mờ xung quanh' },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setWrongFx((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))}
                        className={`py-1.5 px-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          wrongFx[opt.key]
                            ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                            : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
                <span className="text-[11px] font-bold text-slate-200">Tay cầm nhíp / Ngón trỏ giữ</span>
                <div className="flex flex-col gap-1.5 rounded-xl bg-slate-800/50 border border-slate-700/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">✨ Hiệu ứng mảnh xuất hiện</span>
                    <span className="text-[9px] font-mono text-amber-300">Khởi chạy + Space</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: 'off', label: 'Tắt' },
                      { id: 'scatter', label: 'Tách từ ảnh' },
                      { id: 'drop', label: 'Rơi & nảy' },
                      { id: 'pop', label: 'Bật & xoay' },
                      { id: 'fade', label: 'Hiện sáng' },
                    ].map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => setPieceIntroStyle(fx.id)}
                        className={`py-1 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          pieceIntroStyle === fx.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        {fx.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'finger', label: '👆 Ngón trỏ 2D' },
                    { id: 'real', label: '🤏 Tay thật & nhíp' },
                    { id: 'cartoon', label: '✏️ Tay 2D & nhíp' },
                    { id: 'tool', label: '🥢 Chỉ nhíp' },
                    ...(customHandUrl ? [{ id: 'custom', label: '🖼️ Ảnh tay riêng' }] : []),
                    { id: 'off', label: '🚫 Ẩn tay' },
                  ].map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setHandType(h.id);
                        if (h.id !== 'off') triggerHandPreview();
                        else setPreviewHandVisible(false);
                      }}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        handType === h.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
                <label className="py-1.5 px-2.5 rounded-lg border border-dashed border-slate-700 hover:border-sky-400 bg-slate-950/50 text-[11px] font-semibold text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload size={12} /> {customHandUrl ? 'Thay ảnh tay riêng' : 'Tải ảnh tay riêng'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleUploadHand(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {handType !== 'off' && (
                  <>
                    <UnboundedScaleControl
                      label="Cỡ tay"
                      value={handSize}
                      onChange={(v) => {
                        setHandSize(v);
                        triggerHandPreview();
                      }}
                    />
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>Góc nghiêng tay</span>
                        <span className="font-mono text-sky-300">{handTilt}°</span>
                      </div>
                      <input type="range" min={-180} max={180} value={handTilt} onChange={(e) => { setHandTilt(Number(e.target.value)); triggerHandPreview(); }} className="accent-sky-400 cursor-pointer" />
                    </div>
                    {handType === 'custom' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[10px] text-slate-300">
                            <span>Đầu nhíp X</span>
                            <span className="font-mono text-sky-300">{tipX}%</span>
                          </div>
                          <input type="range" min={0} max={100} value={tipX} onChange={(e) => { setTipX(Number(e.target.value)); triggerHandPreview(); }} className="accent-sky-400 cursor-pointer" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[10px] text-slate-300">
                            <span>Đầu nhíp Y</span>
                            <span className="font-mono text-sky-300">{tipY}%</span>
                          </div>
                          <input type="range" min={0} max={100} value={tipY} onChange={(e) => { setTipY(Number(e.target.value)); triggerHandPreview(); }} className="accent-sky-400 cursor-pointer" />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="hidden md:flex items-center justify-between bg-slate-800/50 border border-slate-700/70 rounded-xl px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-slate-300">Chiều sân khấu PC</span>
                <button
                  type="button"
                  onClick={() => setPcStageRotation((r) => (r === 0 ? -90 : 0))}
                  className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-[11px] font-bold text-sky-300 cursor-pointer"
                >
                  {pcStageRotation === 0 ? '📱 Đứng (0°)' : '🖥️ Xoay ngang (-90°)'}
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
