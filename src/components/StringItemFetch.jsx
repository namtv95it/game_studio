import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Upload, RotateCcw, Shuffle, Play, Sliders, Image as ImageIcon,
  Volume2, VolumeX, Check, X as XIcon, Cable, ChevronUp, ChevronDown, Gift, AlertTriangle
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import { drawGrip } from './skeletonPlay';
import { saveLocalImage, loadLocalImage } from '../utils/localImageStorage';
import darkTexture from '../assets/dual-bar/nen-den-van-doc.webp';
import heroImg from '../assets/hero.png';
import correctSoundUrl from '../assets/sound/pivot-correct.mp3';
import incorrectSoundUrl from '../assets/sound/pivot-incorrect.mp3';

const STORAGE_META_KEY = 'string_item_fetch_meta_v2';
const STORAGE_BASE_CHAR_KEY = 'string_item_fetch_base_char';
const STORAGE_HAND_KEY = 'string_item_fetch_hand_img';
const itemImgKey = (id) => `string_item_fetch_item_${id}`;
const resultCharKey = (id) => `string_item_fetch_result_${id}`;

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
        onPointerDown={() => setDragCenter(value)}
        onChange={(e) => onChange(Number(e.target.value))}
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

function generateMazeData({ left, top, width, height, cols, rows, entrySide, itemCount, seed }) {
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

  // Long isolated side-entrance corridor for the last item
  let sideTargetCell = null;
  if (itemCount >= 2 && cols >= 4 && rows >= 4) {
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

  const easyNeeded = sideTargetCell ? Math.max(0, itemCount - 1) : itemCount;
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

  const itemCells = chosen.map((cell) => ({
    r: cell.r,
    c: cell.c,
    cx: left + (cell.c + 0.5) * cellW,
    cy: top + (cell.r + 0.5) * cellH,
  }));

  return { left, top, width, height, cols, rows, cellW, cellH, wallSegments, itemCells };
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

const DEFAULT_ITEMS = [
  { id: 'item_1', label: 'Vật phẩm 1', kind: 'reward' },
  { id: 'item_2', label: 'Vật phẩm 2', kind: 'reward' },
  { id: 'item_3', label: 'Vật phẩm 3', kind: 'penalty' },
  { id: 'item_4', label: 'Vật phẩm 4', kind: 'reward' },
];

const DEFAULT_BLUE_PANEL = {
  color: '#0081c9',
  width: 490,
  height: 860,
  x: 0,
  y: 0,
};

const DEFAULT_MAZE_BOX = { x: 0, y: -235, width: 460, height: 360 };

const PANEL_COLORS = [
  ['Xanh dương', '#0081c9'],
  ['Xanh biển', '#0ea5e9'],
  ['Tím', '#7c3aed'],
  ['Hồng', '#db2777'],
  ['Đỏ', '#dc2626'],
  ['Xanh lá', '#059669'],
  ['Vàng', '#eab308'],
  ['Đen', '#0f172a'],
];

const WIRE_COLORS = [
  { name: 'Đỏ', hex: '#dc2626' },
  { name: 'Xanh dương', hex: '#0ea5e9' },
  { name: 'Cam', hex: '#f97316' },
  { name: 'Tím', hex: '#8b5cf6' },
  { name: 'Đen', hex: '#1e293b' },
];

let sharedAudioCtx = null;
const decodedBufferCache = new Map();

function getSharedAudioCtx() {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function getTrimmedStartOffset(audioBuffer) {
  const sampleRate = audioBuffer.sampleRate;
  const threshold = 0.015;
  let minIdx = audioBuffer.length;
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch += 1) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < data.length; i += 1) {
      if (Math.abs(data[i]) > threshold) {
        if (i < minIdx) minIdx = i;
        break;
      }
    }
  }
  return minIdx < audioBuffer.length ? Math.max(0, minIdx / sampleRate - 0.01) : 0;
}

async function loadTrimmedBuffer(src) {
  if (decodedBufferCache.has(src)) return decodedBufferCache.get(src);
  const ctx = getSharedAudioCtx();
  if (!ctx) return null;
  const res = await fetch(src);
  const arr = await res.arrayBuffer();
  const buf = await ctx.decodeAudioData(arr);
  const entry = { buf, offset: getTrimmedStartOffset(buf) };
  decodedBufferCache.set(src, entry);
  return entry;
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

export default function StringItemFetch({ is916Mode, setIs916Mode }) {
  const initialMeta = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_META_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();

  // Base character & items
  const [baseCharImg, setBaseCharImg] = useState(heroImg);
  const [baseCharSize, setBaseCharSize] = useState({ w: 600, h: 900 });
  const [items, setItems] = useState(() =>
    Array.isArray(initialMeta.items) && initialMeta.items.length >= 2 ? initialMeta.items : DEFAULT_ITEMS
  );
  const [itemImgUrls, setItemImgUrls] = useState({}); // { [id]: url }
  const [resultCharUrls, setResultCharUrls] = useState({}); // { [id]: url }
  const [activeResultItemId, setActiveResultItemId] = useState(null);

  // Character & item layout on 540x960 stage
  const [charScalePct, setCharScalePct] = useState(initialMeta.charScalePct ?? 95);
  const [charOffsetX, setCharOffsetX] = useState(initialMeta.charOffsetX ?? 0);
  const [charOffsetY, setCharOffsetY] = useState(initialMeta.charOffsetY ?? 225);
  const [itemScalePct, setItemScalePct] = useState(initialMeta.itemScalePct ?? 100);
  const [itemLayoutMode, setItemLayoutMode] = useState(initialMeta.itemLayoutMode ?? 'top'); // 'top' | 'right' | 'bottom' | 'custom'
  const [rowOffsetX] = useState(initialMeta.rowOffsetX ?? 0);
  const [rowOffsetY] = useState(initialMeta.rowOffsetY ?? 0);
  const [itemGap, setItemGap] = useState(initialMeta.itemGap ?? 18);
  const [customItemPositions, setCustomItemPositions] = useState(initialMeta.customItemPositions ?? {});

  // Maze settings
  const [enableMaze, setEnableMaze] = useState(initialMeta.enableMaze ?? true);
  const [mazeBox, setMazeBox] = useState(initialMeta.mazeBox ?? DEFAULT_MAZE_BOX);
  const [mazeDifficulty, setMazeDifficulty] = useState(initialMeta.mazeDifficulty ?? 'medium'); // 'easy' | 'medium' | 'hard'
  const [mazeSeed, setMazeSeed] = useState(initialMeta.mazeSeed ?? 1);
  const [mazeWallColor, setMazeWallColor] = useState(initialMeta.mazeWallColor ?? '#1e293b');
  const [mazeWallWidth, setMazeWallWidth] = useState(initialMeta.mazeWallWidth ?? 6);
  const [mazeCustomCells, setMazeCustomCells] = useState(initialMeta.mazeCustomCells ?? {});
  const [mazeDragState, setMazeDragState] = useState(null);
  const [pieceIntroStyle, setPieceIntroStyle] = useState(initialMeta.pieceIntroStyle ?? 'drop'); // 'off' | 'scatter' | 'drop' | 'pop' | 'fade'
  const [introAnim, setIntroAnim] = useState(null);
  const [introDone, setIntroDone] = useState(false);
  const introAnimRef = useRef(0);

  // Visual & wire settings
  const [bgMode, setBgMode] = useState(initialMeta.bgMode ?? 'stage'); // 'stage' | 'dark' | 'paper'
  const [enableBluePanel, setEnableBluePanel] = useState(initialMeta.enableBluePanel ?? true);
  const [bluePanel, setBluePanel] = useState(initialMeta.bluePanel ?? DEFAULT_BLUE_PANEL);
  const [editingTarget, setEditingTarget] = useState(null); // null | 'char' | 'items' | 'blue' | 'custom' | 'maze'
  const [editBarPos, setEditBarPos] = useState(initialMeta.editBarPos ?? 'top');
  const [wireColor, setWireColor] = useState(initialMeta.wireColor ?? '#dc2626');
  const [wireWidth, setWireWidth] = useState(initialMeta.wireWidth ?? 3);
  const [pullDurationMs, setPullDurationMs] = useState(initialMeta.pullDurationMs ?? 420);
  const [pullSliderCenter, setPullSliderCenter] = useState(initialMeta.pullDurationMs ?? 420);
  const [pullInputText, setPullInputText] = useState(String(initialMeta.pullDurationMs ?? 420));
  const [soundEnabled, setSoundEnabled] = useState(initialMeta.soundEnabled ?? true);
  const [correctFx, setCorrectFx] = useState(initialMeta.correctFx ?? { anim: true, icon: true, glow: true });
  const [wrongFx, setWrongFx] = useState(initialMeta.wrongFx ?? { anim: true, icon: true, glow: true });
  const [charPopState, setCharPopState] = useState(null); // null | 'reward' | 'penalty'

  // Hand / Tweezers / Finger settings
  const [handType, setHandType] = useState(initialMeta.handType ?? 'finger');
  const [handSize, setHandSize] = useState(initialMeta.handSize ?? 75);
  const [handTilt, setHandTilt] = useState(initialMeta.handTilt ?? 0);
  const [tipX] = useState(initialMeta.tipX ?? 0);
  const [tipY] = useState(initialMeta.tipY ?? 50);
  const [customHandUrl, setCustomHandUrl] = useState(null);
  const [previewHandVisible, setPreviewHandVisible] = useState(false);
  const customHandImgRef = useRef(null);
  const handPreviewTimerRef = useRef(null);

  const triggerHandPreview = useCallback(() => {
    setPreviewHandVisible(true);
    if (handPreviewTimerRef.current) clearTimeout(handPreviewTimerRef.current);
    handPreviewTimerRef.current = setTimeout(() => {
      setPreviewHandVisible(false);
    }, 3000);
  }, []);

  useEffect(() => () => {
    if (handPreviewTimerRef.current) clearTimeout(handPreviewTimerRef.current);
  }, []);

  // Gameplay state
  const [collectedIds, setCollectedIds] = useState([]);
  const [draggingWire, setDraggingWire] = useState(null); // { x, y, points }
  const [hoveredItemId, setHoveredItemId] = useState(null);
  const [draggingCustomId, setDraggingCustomId] = useState(null);
  const [pullAnim, setPullAnim] = useState(null); // { itemId, cx, cy, w, h, wireSlice }
  const [feedbackBadge, setFeedbackBadge] = useState(null); // { kind: 'correct' | 'wrong', x, y, key }
  const [cursorStage, setCursorStage] = useState(null);
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta.pcStageRotation ?? 0);
  const [mobileTab, setMobileTab] = useState('play');

  const stageWrapRef = useRef(null);
  const stageBoardRef = useRef(null);
  const handCanvasRef = useRef(null);
  const animRef = useRef(0);
  const [stageScale, setStageScale] = useState(1);

  // Load persisted images from IndexedDB
  useEffect(() => {
    let active = true;
    loadLocalImage(STORAGE_BASE_CHAR_KEY).then((url) => {
      if (active && url) setBaseCharImg(url);
    });
    loadLocalImage(STORAGE_HAND_KEY).then((url) => {
      if (active && url) setCustomHandUrl(url);
    });
    items.forEach((it) => {
      loadLocalImage(itemImgKey(it.id)).then((url) => {
        if (active && url) setItemImgUrls((prev) => ({ ...prev, [it.id]: url }));
      });
      loadLocalImage(resultCharKey(it.id)).then((url) => {
        if (active && url) setResultCharUrls((prev) => ({ ...prev, [it.id]: url }));
      });
    });
    return () => {
      active = false;
    };
  }, [items]);

  // Save metadata
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_META_KEY,
        JSON.stringify({
          items,
          charScalePct,
          charOffsetX,
          charOffsetY,
          itemScalePct,
          itemLayoutMode,
          rowOffsetX,
          rowOffsetY,
          itemGap,
          customItemPositions,
          enableMaze,
          mazeBox,
          mazeDifficulty,
          mazeSeed,
          mazeWallColor,
          mazeWallWidth,
          mazeCustomCells,
          pieceIntroStyle,
          bgMode,
          enableBluePanel,
          bluePanel,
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
    items,
    charScalePct,
    charOffsetX,
    charOffsetY,
    itemScalePct,
    itemLayoutMode,
    rowOffsetX,
    rowOffsetY,
    itemGap,
    customItemPositions,
    enableMaze,
    mazeBox,
    mazeDifficulty,
    mazeSeed,
    mazeWallColor,
    mazeWallWidth,
    mazeCustomCells,
    pieceIntroStyle,
    bgMode,
    enableBluePanel,
    bluePanel,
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

  // Load custom hand image element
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

  // Measure base character image aspect ratio (kept fixed even when character transforms)
  const activeCharSrc = (activeResultItemId && resultCharUrls[activeResultItemId]) || baseCharImg;
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setBaseCharSize({
        w: Math.max(1, img.naturalWidth || img.width || 600),
        h: Math.max(1, img.naturalHeight || img.height || 900),
      });
    };
    img.src = baseCharImg;
    return () => {
      cancelled = true;
    };
  }, [baseCharImg]);

  // Responsive stage scale
  useEffect(() => {
    const updateScale = () => {
      if (!stageWrapRef.current) return;
      const rect = stageWrapRef.current.getBoundingClientRect();
      const rawW = rect.width || window.innerWidth;
      const rawH = rect.height || window.innerHeight;
      const pad = is916Mode ? 12 : 28;
      const portraitMode = pcStageRotation === 0 || pcStageRotation === 180;
      const baseW = portraitMode ? 540 : 960;
      const baseH = portraitMode ? 960 : 540;
      const scale = Math.min((rawW - pad) / baseW, (rawH - pad) / baseH);
      setStageScale(Math.max(0.2, Math.min(is916Mode ? 2.5 : 1.5, scale)));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [is916Mode, pcStageRotation, mobileTab]);

  const resetGame = useCallback(() => {
    cancelAnimationFrame(animRef.current);
    setPullAnim(null);
    setDraggingWire(null);
    setHoveredItemId(null);
    setFeedbackBadge(null);
    setCollectedIds([]);
    setActiveResultItemId(null);
    setCharPopState(null);
  }, []);

  const handleChangeItemCount = (nextCount) => {
    const clamped = Math.max(2, Math.min(6, nextCount));
    setItems((prev) => {
      if (prev.length === clamped) return prev;
      if (prev.length > clamped) return prev.slice(0, clamped);
      const next = [...prev];
      while (next.length < clamped) {
        const idx = next.length + 1;
        next.push({
          id: `item_${Date.now()}_${idx}`,
          label: `Vật phẩm ${idx}`,
          kind: idx % 3 === 0 ? 'penalty' : 'reward',
        });
      }
      return next;
    });
    setCollectedIds([]);
    setActiveResultItemId(null);
    setMazeCustomCells({});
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
    const charCx = 270 + charOffsetX;
    const charCy = 480 + charOffsetY;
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
      itemCount: items.length,
      seed: mazeSeed,
    });
  }, [enableMaze, mazeBox, mazeDifficulty, mazeSeed, items.length, charOffsetX, charOffsetY]);

  const stageLayout = useMemo(() => {
    const fitScale = Math.min(280 / Math.max(1, baseCharSize.w), 340 / Math.max(1, baseCharSize.h)) * (charScalePct / 100);
    const charW = baseCharSize.w * fitScale;
    const charH = baseCharSize.h * fitScale;
    const charCx = 270 + charOffsetX;
    const charCy = 480 + charOffsetY;
    const charLeft = charCx - charW / 2;
    const charTop = charCy - charH / 2;

    // Fixed wire anchor separated slightly above the top-center of the character
    const wireAnchor = { x: charCx, y: charTop - 18 };

    const baseItemSize = 72 * (itemScalePct / 100);
    const itemSlots = [];

    if (enableMaze && mazeData) {
      const maxCell = Math.min(mazeData.cellW, mazeData.cellH) * 0.78;
      const size = Math.min(baseItemSize, maxCell);
      items.forEach((it, idx) => {
        const baseCell = mazeData.itemCells[idx];
        if (!baseCell) return;
        const custom = mazeCustomCells[it.id];
        const useCustom =
          custom &&
          custom.r >= 0 &&
          custom.r < mazeData.rows &&
          custom.c >= 0 &&
          custom.c < mazeData.cols;
        const r = useCustom ? custom.r : baseCell.r;
        const c = useCustom ? custom.c : baseCell.c;
        const cx = mazeData.left + (c + 0.5) * mazeData.cellW;
        const cy = mazeData.top + (r + 0.5) * mazeData.cellH;
        itemSlots.push({
          item: it,
          r,
          c,
          x: cx - size / 2,
          y: cy - size / 2,
          w: size,
          h: size,
          cx,
          cy,
        });
      });
    } else if (itemLayoutMode === 'custom') {
      const totalW = items.length * baseItemSize + Math.max(0, items.length - 1) * itemGap;
      let fx = 270 - totalW / 2;
      items.forEach((it) => {
        const saved = customItemPositions[it.id];
        const cx = saved ? saved.cx : fx + baseItemSize / 2;
        const cy = saved ? saved.cy : 180;
        itemSlots.push({
          item: it,
          x: cx - baseItemSize / 2,
          y: cy - baseItemSize / 2,
          w: baseItemSize,
          h: baseItemSize,
          cx,
          cy,
        });
        fx += baseItemSize + itemGap;
      });
    } else if (itemLayoutMode === 'right') {
      const totalH = items.length * baseItemSize + Math.max(0, items.length - 1) * itemGap;
      let curY = 480 + rowOffsetY - totalH / 2;
      const cx = 420 + rowOffsetX;
      items.forEach((it) => {
        itemSlots.push({
          item: it,
          x: cx - baseItemSize / 2,
          y: curY,
          w: baseItemSize,
          h: baseItemSize,
          cx,
          cy: curY + baseItemSize / 2,
        });
        curY += baseItemSize + itemGap;
      });
    } else {
      const rawTotalW = items.length * baseItemSize + Math.max(0, items.length - 1) * itemGap;
      const rowFit = rawTotalW > 500 ? 500 / rawTotalW : 1;
      const size = baseItemSize * rowFit;
      const gap = itemGap * rowFit;
      const totalW = items.length * size + Math.max(0, items.length - 1) * gap;
      let curX = 270 + rowOffsetX - totalW / 2;
      const cy = (itemLayoutMode === 'top' ? 140 : 830) + rowOffsetY;
      items.forEach((it) => {
        itemSlots.push({
          item: it,
          x: curX,
          y: cy - size / 2,
          w: size,
          h: size,
          cx: curX + size / 2,
          cy,
        });
        curX += size + gap;
      });
    }

    return { charLeft, charTop, charW, charH, charCx, charCy, wireAnchor, itemSlots };
  }, [
    baseCharSize,
    charScalePct,
    charOffsetX,
    charOffsetY,
    itemScalePct,
    itemLayoutMode,
    rowOffsetX,
    rowOffsetY,
    itemGap,
    customItemPositions,
    enableMaze,
    mazeData,
    mazeCustomCells,
    items,
  ]);

  const isPortraitStage = pcStageRotation === 0 || pcStageRotation === 180;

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
    return stageLayout.itemSlots.find(
      (s) =>
        !collectedIds.includes(s.item.id) &&
        pt.x >= s.x - 14 &&
        pt.x <= s.x + s.w + 14 &&
        pt.y >= s.y - 12 &&
        pt.y <= s.y + s.h + 12
    );
  };

  // Pull selected item back along drawn wire path -> transform character!
  const startPullItem = useCallback(
    (slot, wirePoints = []) => {
      const anchor = stageLayout.wireAnchor;
      const item = slot.item;
      const isReward = item.kind !== 'penalty';
      const interior = wirePoints.length > 2 ? wirePoints.slice(1, -1) : [];
      const slotEdge = { x: slot.cx, y: slot.y + slot.h };
      const sampler = buildPathSampler([anchor, ...interior, slotEdge]);
      const startedAt = performance.now();
      const pathLenFactor = Math.max(40, sampler.totalLen) / 260;
      const pullMs = Math.max(20, Math.round(pullDurationMs * pathLenFactor));

      const step = (now) => {
        const elapsed = now - startedAt;
        if (elapsed < pullMs) {
          const t = elapsed / pullMs;
          const progress = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const pathT = 1 - progress;
          const pt = sampler.sample(pathT);
          const wireSlice = sampler.sliceTo(pathT);
          setPullAnim({
            itemId: item.id,
            cx: pt.x,
            cy: pt.y - (slot.h * (1 - progress * 0.25)) / 2,
            w: slot.w * (1 - progress * 0.25),
            h: slot.h * (1 - progress * 0.25),
            wireSlice,
          });
          animRef.current = requestAnimationFrame(step);
          return;
        }

        // Arrived at character -> collect & transform!
        setPullAnim(null);
        setCollectedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
        setActiveResultItemId(item.id);
        setCharPopState(isReward ? 'reward' : 'penalty');

        const showIcon = isReward ? correctFx.icon : wrongFx.icon;
        if (showIcon) {
          setFeedbackBadge({
            kind: isReward ? 'correct' : 'wrong',
            x: stageLayout.charCx,
            y: stageLayout.charTop + stageLayout.charH * 0.35,
            key: Date.now(),
          });
        }
        if (soundEnabled) {
          playFeedbackTone(isReward ? 'correct' : 'wrong');
        }
        setTimeout(() => {
          setCharPopState(null);
          setFeedbackBadge(null);
        }, 780);
      };

      cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(step);
    },
    [stageLayout, pullDurationMs, soundEnabled, correctFx.icon, wrongFx.icon]
  );

  const startRetractMissWire = useCallback(
    (wirePoints, tipPt) => {
      const anchor = stageLayout.wireAnchor;
      const sampler = buildPathSampler(wirePoints.length >= 2 ? wirePoints : [anchor, tipPt]);
      if (wrongFx.icon) {
        setFeedbackBadge({ kind: 'wrong', x: tipPt.x, y: tipPt.y, key: Date.now() });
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
            itemId: null,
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
    [stageLayout.wireAnchor, wrongFx.icon, soundEnabled]
  );

  const handleStartWireDrag = (e) => {
    if (pullAnim || editingTarget) return;
    if (collectedIds.length >= items.length) return;
    e.preventDefault();
    e.stopPropagation();
    const startAnchor = stageLayout.wireAnchor;
    const pt = toStageCoords(e.clientX, e.clientY);
    const pointsRef = [startAnchor, { x: pt.x, y: pt.y }];
    setDraggingWire({ x: pt.x, y: pt.y, points: [...pointsRef] });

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
      setDraggingWire({ x: p.x, y: p.y, points: [...pointsRef] });
      const hovered = findSlotAtPoint(p);
      setHoveredItemId(hovered ? hovered.item.id : null);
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
      setHoveredItemId(null);
      if (slot) {
        startPullItem(slot, pointsRef);
      } else if (Math.hypot(p.x - startAnchor.x, p.y - startAnchor.y) >= 18) {
        startRetractMissWire(pointsRef, p);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleDragMazeItem = (e, slot) => {
    if (is916Mode || !enableMaze || !mazeData || editingTarget) return;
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
    setMazeDragState({ itemId: slot.item.id, x: startPt.x, y: startPt.y, targetCell: { r: slot.r, c: slot.c } });

    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      setMazeDragState({ itemId: slot.item.id, x: pt.x, y: pt.y, targetCell: getCellAtPoint(pt) });
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const pt = toStageCoords(ev.clientX, ev.clientY);
      const targetCell = getCellAtPoint(pt);
      setMazeDragState(null);
      if (!targetCell) return;
      if (targetCell.r === slot.r && targetCell.c === slot.c) return;
      const occupant = stageLayout.itemSlots.find(
        (s) => s.item.id !== slot.item.id && s.r === targetCell.r && s.c === targetCell.c
      );
      setMazeCustomCells((prev) => {
        const next = { ...prev, [slot.item.id]: targetCell };
        if (occupant) next[occupant.item.id] = { r: slot.r, c: slot.c };
        return next;
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleDragCustomItem = (e, slot) => {
    if (is916Mode || enableMaze || editingTarget === 'char' || editingTarget === 'blue' || itemLayoutMode !== 'custom') return;
    e.preventDefault();
    e.stopPropagation();
    setDraggingCustomId(slot.item.id);
    const startPt = toStageCoords(e.clientX, e.clientY);
    const initCx = slot.cx;
    const initCy = slot.cy;
    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      const nextCx = Math.max(25, Math.min(515, Math.round(initCx + (pt.x - startPt.x))));
      const nextCy = Math.max(25, Math.min(935, Math.round(initCy + (pt.y - startPt.y))));
      setCustomItemPositions((prev) => ({ ...prev, [slot.item.id]: { cx: nextCx, cy: nextCy } }));
    };
    const onUp = () => {
      setDraggingCustomId(null);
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
    const totalCount = Math.max(1, stageLayout.itemSlots.length);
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
  }, [pieceIntroStyle, stageLayout.itemSlots.length]);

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
      if (e.key.toLowerCase() === 'r' && is916Mode) resetGame();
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

  const handleUploadBaseChar = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(STORAGE_BASE_CHAR_KEY, file);
    setBaseCharImg(url);
    resetGame();
  };

  const handleUploadItemImg = async (id, file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(itemImgKey(id), file);
    setItemImgUrls((prev) => ({ ...prev, [id]: url }));
  };

  const handleUploadResultCharImg = async (id, file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(resultCharKey(id), file);
    setResultCharUrls((prev) => ({ ...prev, [id]: url }));
  };

  const handleUploadHand = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(STORAGE_HAND_KEY, file);
    setCustomHandUrl(url);
    setHandType('custom');
    triggerHandPreview();
  };

  // Draw tweezers / finger overlay
  useEffect(() => {
    const canvas = handCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (handType === 'off') return;
    if (!is916Mode && !previewHandVisible) return;
    const pos = is916Mode ? (cursorStage || { x: 270, y: 480 }) : { x: 270, y: 480 };
    const gripPx = 540;
    const isGripping = Boolean(draggingWire);
    drawGrip(
      ctx,
      pos.x * 2,
      pos.y * 2,
      isGripping ? -0.15 : 0,
      isGripping ? 0.55 : 0,
      gripPx,
      { hand: handType, handSize, tilt: handTilt, tipX, tipY },
      customHandImgRef.current
    );
  }, [handType, handSize, handTilt, tipX, tipY, cursorStage, draggingWire, is916Mode, previewHandVisible]);

  const moveItemOrder = (idx, dir) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-hidden relative select-none">
      {/* MOBILE TABS */}
      {!is916Mode && (
        <div className="flex md:hidden border-b border-slate-800 bg-slate-900/95 shrink-0 z-30">
          {[
            { id: 'setup', label: '1. Nhân vật & Vật phẩm' },
            { id: 'play', label: 'Sân khấu' },
            { id: 'wire', label: '2. Dây & Giao diện' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileTab(t.id)}
              className={`flex-1 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                mobileTab === t.id ? 'border-sky-400 text-sky-300 bg-sky-500/10' : 'border-transparent text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* LEFT SIDEBAR: 1. NHÂN VẬT & VẬT PHẨM */}
      {!is916Mode && (
        <aside
          className={`${
            mobileTab === 'setup' ? 'flex' : 'hidden md:flex'
          } w-full md:w-[360px] flex-1 md:flex-initial min-h-0 bg-slate-900/95 border-r border-slate-800 p-3.5 flex-col gap-3 overflow-y-auto custom-scrollbar shrink-0 z-20`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-500 flex items-center justify-center shadow-lg shrink-0">
                <Cable size={16} className="text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-white leading-tight">Nối Dây Lấy Vật Phẩm</h2>
                <p className="text-[10px] text-slate-400 truncate">Kéo dây qua mê cung để lấy vật phẩm & biến hình</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingTarget(null);
                setIs916Mode(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer shrink-0"
            >
              <Play size={13} fill="currentColor" /> Khởi chạy
            </button>
          </div>

          <button
            type="button"
            onClick={resetGame}
            className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-sky-300 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <RotateCcw size={13} /> Chơi lại
          </button>

          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0">
            <div className="p-3.5 pb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ImageIcon size={15} className="text-sky-400" /> 1. Nhân Vật & Vật Phẩm
              </span>
            </div>

            <div className="p-3.5 pt-1 flex flex-col gap-3 text-xs">
              {/* Base Character Upload */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleUploadBaseChar(e.dataTransfer.files?.[0]);
                }}
                className="relative flex items-center gap-2.5 rounded-xl bg-slate-800/80 border border-dashed border-slate-600 hover:border-sky-400 p-2.5 transition-colors cursor-pointer"
              >
                <img src={baseCharImg} alt="Nhân vật gốc" className="w-12 h-12 rounded-lg object-contain bg-slate-950/60 border border-slate-700 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-bold text-sky-300 flex items-center gap-1">
                    <Upload size={12} /> Ảnh nhân vật ban đầu
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Tải lên hoặc kéo thả ảnh nhân vật gốc</div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  onChange={(e) => {
                    handleUploadBaseChar(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Character Position & Scale */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingTarget((t) => (t === 'char' ? null : 'char'))}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    editingTarget === 'char'
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
                  }`}
                >
                  {editingTarget === 'char' ? '✓ Xong nhân vật' : '✋ Kéo nhân vật'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCharScalePct(95);
                    setCharOffsetX(0);
                    setCharOffsetY(225);
                    setMazeBox(DEFAULT_MAZE_BOX);
                    setMazeCustomCells({});
                    resetGame();
                  }}
                  className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={12} /> Đặt lại vị trí
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <UnboundedScaleControl label="Cỡ nhân vật" value={charScalePct} onChange={setCharScalePct} compact />
                <UnboundedScaleControl label="Cỡ vật phẩm" value={itemScalePct} onChange={setItemScalePct} compact />
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-slate-300">
                    <span>Vị trí nhân vật (X)</span>
                    <span className="font-mono text-sky-300">{charOffsetX}</span>
                  </div>
                  <input type="range" min={-200} max={200} value={charOffsetX} onChange={(e) => setCharOffsetX(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] text-slate-300">
                    <span>Vị trí nhân vật (Y)</span>
                    <span className="font-mono text-sky-300">{charOffsetY}</span>
                  </div>
                  <input type="range" min={-300} max={360} value={charOffsetY} onChange={(e) => setCharOffsetY(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                </div>
              </div>

              {/* Item Count */}
              <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-300 font-semibold">Số lượng vật phẩm</span>
                  <span className="font-mono text-sky-300 font-bold">{items.length} vật phẩm</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => handleChangeItemCount(n)}
                      className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        items.length === n ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Items List: Upload Item Image + Result Character Image + Reward/Penalty */}
              <div className="flex flex-col gap-2">
                {items.map((it, idx) => {
                  const isReward = it.kind !== 'penalty';
                  const itemUrl = itemImgUrls[it.id];
                  const resUrl = resultCharUrls[it.id];
                  return (
                    <div
                      key={it.id}
                      className="rounded-xl bg-slate-800/70 border border-slate-700/80 p-2 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold text-slate-200">
                          #{idx + 1} • {it.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.map((x) =>
                                  x.id === it.id ? { ...x, kind: isReward ? 'penalty' : 'reward' } : x
                                )
                              )
                            }
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                              isReward
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                : 'bg-rose-500/20 border-rose-400 text-rose-200'
                            }`}
                          >
                            {isReward ? <Gift size={10} /> : <AlertTriangle size={10} />}
                            {isReward ? 'Thưởng' : 'Phạt'}
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItemOrder(idx, -1)}
                            disabled={idx === 0}
                            className="p-0.5 rounded bg-slate-700/70 hover:bg-slate-600 text-slate-200 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronUp size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItemOrder(idx, 1)}
                            disabled={idx === items.length - 1}
                            className="p-0.5 rounded bg-slate-700/70 hover:bg-slate-600 text-slate-200 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronDown size={12} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {/* Upload Item Image */}
                        <div
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleUploadItemImg(it.id, e.dataTransfer.files?.[0]);
                          }}
                          className="relative flex items-center gap-1.5 rounded-lg bg-slate-900/80 border border-dashed border-slate-600 hover:border-sky-400 p-1.5 cursor-pointer"
                        >
                          {itemUrl ? (
                            <img src={itemUrl} alt="" className="w-8 h-8 rounded object-contain bg-slate-950 shrink-0" />
                          ) : (
                            <div className="w-8 h-8 rounded bg-slate-800 grid place-items-center text-[10px] font-bold text-slate-400 shrink-0">
                              ?
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] font-bold text-sky-300 truncate">Ảnh vật phẩm</div>
                            <div className="text-[9px] text-slate-400 truncate">{itemUrl ? 'Bấm để đổi' : 'Tải / kéo ảnh'}</div>
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            onChange={(e) => {
                              handleUploadItemImg(it.id, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </div>

                        {/* Upload Transformed Character Image */}
                        <div
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleUploadResultCharImg(it.id, e.dataTransfer.files?.[0]);
                          }}
                          className="relative flex items-center gap-1.5 rounded-lg bg-slate-900/80 border border-dashed border-slate-600 hover:border-amber-400 p-1.5 cursor-pointer"
                        >
                          {resUrl ? (
                            <img src={resUrl} alt="" className="w-8 h-8 rounded object-contain bg-slate-950 shrink-0" />
                          ) : (
                            <div className="w-8 h-8 rounded bg-slate-800 grid place-items-center text-[10px] font-bold text-slate-400 shrink-0">
                              🎭
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] font-bold text-amber-300 truncate">Nhân vật đổi</div>
                            <div className="text-[9px] text-slate-400 truncate">{resUrl ? 'Bấm để đổi' : 'Tải / kéo ảnh'}</div>
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            onChange={(e) => {
                              handleUploadResultCharImg(it.id, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Maze Settings */}
              <div className="flex flex-col gap-2 rounded-xl bg-slate-800/60 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-200">🧩 Chế độ Mê Cung</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEnableMaze((v) => {
                        const next = !v;
                        if (!next && editingTarget === 'maze') setEditingTarget(null);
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
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingTarget((t) => (t === 'maze' ? null : 'maze'))}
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
                      <span>Kéo thả vật phẩm trong mê cung để đổi ô</span>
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
                  <span className="text-[11px] text-slate-300">Vị trí hiển thị vật phẩm</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'top', label: 'Ở trên' },
                      { id: 'right', label: 'Bên phải' },
                      { id: 'bottom', label: 'Ở dưới' },
                      { id: 'custom', label: 'Tự kéo thả' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (opt.id === 'custom') {
                            const seeded = { ...customItemPositions };
                            stageLayout.itemSlots.forEach((s) => {
                              if (!seeded[s.item.id]) seeded[s.item.id] = { cx: Math.round(s.cx), cy: Math.round(s.cy) };
                            });
                            setCustomItemPositions(seeded);
                            setEditingTarget('custom');
                          } else if (editingTarget === 'custom') {
                            setEditingTarget(null);
                          }
                          setItemLayoutMode(opt.id);
                        }}
                        className={`py-1.5 px-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          itemLayoutMode === opt.id
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {itemLayoutMode !== 'custom' && (
                    <div className="flex flex-col gap-1 pt-1">
                      <div className="flex justify-between text-[10px] text-slate-300">
                        <span>Khoảng cách vật phẩm</span>
                        <span className="font-mono text-sky-300">{itemGap}px</span>
                      </div>
                      <input type="range" min={4} max={50} value={itemGap} onChange={(e) => setItemGap(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                    </div>
                  )}
                </div>
              )}

              {/* Item Intro Animation */}
              <div className="flex flex-col gap-1.5 rounded-xl bg-slate-800/50 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-200">✨ Hiệu ứng vật phẩm xuất hiện</span>
                  <span className="text-[9px] font-mono text-amber-300">Khởi chạy + Space</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'off', label: 'Tắt' },
                    { id: 'scatter', label: 'Tỏa từ nhân vật' },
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

              <button
                type="button"
                onClick={() => {
                  setItems((prev) => {
                    const copy = [...prev];
                    for (let i = copy.length - 1; i > 0; i -= 1) {
                      const j = Math.floor(Math.random() * (i + 1));
                      [copy[i], copy[j]] = [copy[j], copy[i]];
                    }
                    return copy;
                  });
                  resetGame();
                }}
                className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-sky-300 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Shuffle size={13} /> Trộn vị trí vật phẩm
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* CENTER STAGE */}
      <div
        ref={stageWrapRef}
        className={`${
          mobileTab === 'play' || is916Mode ? 'flex' : 'hidden md:flex'
        } flex-1 min-w-0 min-h-0 items-center justify-center relative overflow-hidden bg-slate-950`}
      >
        <div
          className="relative flex items-center justify-center transition-transform duration-200"
          style={{
            width: isPortraitStage ? 540 * stageScale : 960 * stageScale,
            height: isPortraitStage ? 960 * stageScale : 540 * stageScale,
          }}
        >
          <div
            ref={stageBoardRef}
            onPointerMove={(e) => setCursorStage(toStageCoords(e.clientX, e.clientY))}
            onPointerLeave={() => {
              if (!draggingWire) setCursorStage(null);
            }}
            className={`relative shrink-0 overflow-hidden ${is916Mode && handType !== 'off' ? 'cursor-none' : ''}`}
            style={{
              width: 540,
              height: 960,
              transform: `scale(${stageScale}) rotate(${pcStageRotation}deg)`,
              transformOrigin: 'center center',
              backgroundColor: bgMode === 'dark' ? '#111111' : bgMode === 'paper' ? '#ffffff' : '#0f172a',
              backgroundImage: bgMode === 'dark' ? `url(${darkTexture})` : undefined,
              backgroundSize: bgMode === 'dark' ? 'cover' : undefined,
              backgroundPosition: bgMode === 'dark' ? 'center' : undefined,
              borderRadius: is916Mode ? 0 : 18,
              boxShadow: is916Mode ? 'none' : '0 24px 60px rgba(0,0,0,0.65)',
            }}
          >
            {bgMode === 'stage' && <StageBackgroundOverlay />}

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

            {/* CHARACTER IMAGE */}
            <img
              src={activeCharSrc}
              alt="Nhân vật"
              draggable={false}
              className={`absolute pointer-events-none select-none z-10 max-w-none max-h-none object-contain object-bottom transition-transform duration-200 ${
                charPopState === 'reward' && correctFx.anim ? 'scale-[1.06]' : ''
              }`}
              style={{
                left: stageLayout.charLeft,
                top: stageLayout.charTop,
                width: stageLayout.charW,
                height: stageLayout.charH,
                maxWidth: 'none',
                maxHeight: 'none',
                filter:
                  charPopState === 'reward' && correctFx.glow
                    ? 'drop-shadow(0 0 14px rgba(16,185,129,0.8))'
                    : charPopState === 'penalty' && wrongFx.glow
                      ? 'drop-shadow(0 0 14px rgba(239,68,68,0.8))'
                      : undefined,
              }}
            />

            {/* ITEMS IN MAZE / STAGE */}
            {stageLayout.itemSlots.map((slot, orderIdx) => {
              const it = slot.item;
              if (collectedIds.includes(it.id)) return null;
              if (pullAnim && pullAnim.itemId === it.id) return null;
              const isHovered = hoveredItemId === it.id;
              const canDragMaze = !is916Mode && enableMaze && !editingTarget;
              const canDragCustom =
                !is916Mode && !enableMaze && itemLayoutMode === 'custom' && editingTarget !== 'char' && editingTarget !== 'blue';
              const isDraggingMaze = mazeDragState?.itemId === it.id;
              const isDraggingCustom = draggingCustomId === it.id;

              const waitingIntro = is916Mode && pieceIntroStyle !== 'off' && !introAnim && !introDone;
              let introLeft = isDraggingMaze ? mazeDragState.x - slot.w / 2 : slot.x;
              let introTop = isDraggingMaze ? mazeDragState.y - slot.h / 2 : slot.y;
              let introW = slot.w;
              let introH = slot.h;
              let introOpacity = 1;
              let introTransform = '';
              let introFilter = '';

              if (waitingIntro) {
                introOpacity = 0;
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

                const origSize = Math.min(110, Math.max(slot.w * 1.45, 92));
                introW = origSize + (slot.w - origSize) * shrinkEase;
                introH = origSize + (slot.h - origSize) * shrinkEase;

                const centerX = enableMaze && mazeData ? mazeData.left + mazeData.width / 2 : 270;
                const centerY = enableMaze && mazeData ? mazeData.top + mazeData.height / 2 : 480;
                const curCx = centerX + (slot.cx - centerX) * shrinkEase;
                const curCy = centerY + (slot.cy - centerY) * shrinkEase;

                if (rawT <= 0.001) {
                  introOpacity = 0;
                } else if (pieceIntroStyle === 'scatter') {
                  const scx = stageLayout.charCx + (slot.cx - stageLayout.charCx) * ease1InOut;
                  const scy = stageLayout.charCy + (slot.cy - stageLayout.charCy) * ease1InOut - Math.sin(Math.PI * p1) * 36;
                  introLeft = scx - introW / 2;
                  introTop = scy - introH / 2;
                  introOpacity = 1;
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

              const imgUrl = itemImgUrls[it.id];
              const isReward = it.kind !== 'penalty';

              return (
                <div
                  key={it.id}
                  onPointerDown={
                    canDragMaze
                      ? (e) => handleDragMazeItem(e, slot)
                      : canDragCustom
                        ? (e) => handleDragCustomItem(e, slot)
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
                  } ${isHovered ? 'scale-[1.06] ring-2 ring-sky-400 rounded-lg' : ''}`}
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
                  {imgUrl ? (
                    <img src={imgUrl} alt={it.label} draggable={false} className="w-full h-full object-contain pointer-events-none select-none drop-shadow-md" />
                  ) : (
                    <div
                      className={`w-full h-full rounded-xl border-2 flex flex-col items-center justify-center text-center p-1 pointer-events-none select-none shadow ${
                        isReward
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                          : 'bg-rose-500/20 border-rose-400 text-rose-100'
                      }`}
                    >
                      <span className="text-base">{isReward ? '🎁' : '💣'}</span>
                      <span className="text-[9px] font-bold leading-tight truncate w-full">{it.label}</span>
                    </div>
                  )}
                </div>
              );
            })}

            {/* ANIMATED PULLING ITEM */}
            {pullAnim && pullAnim.itemId && (() => {
              const slot = stageLayout.itemSlots.find((s) => s.item.id === pullAnim.itemId);
              if (!slot) return null;
              const imgUrl = itemImgUrls[slot.item.id];
              const isReward = slot.item.kind !== 'penalty';
              return imgUrl ? (
                <img
                  src={imgUrl}
                  alt=""
                  draggable={false}
                  className="absolute z-[35] pointer-events-none select-none max-w-none max-h-none"
                  style={{
                    left: pullAnim.cx - pullAnim.w / 2,
                    top: pullAnim.cy - pullAnim.h / 2,
                    width: pullAnim.w,
                    height: pullAnim.h,
                    filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.35))',
                  }}
                />
              ) : (
                <div
                  className={`absolute z-[35] pointer-events-none select-none rounded-xl border-2 flex items-center justify-center ${
                    isReward ? 'bg-emerald-500/25 border-emerald-400' : 'bg-rose-500/25 border-rose-400'
                  }`}
                  style={{
                    left: pullAnim.cx - pullAnim.w / 2,
                    top: pullAnim.cy - pullAnim.h / 2,
                    width: pullAnim.w,
                    height: pullAnim.h,
                  }}
                >
                  <span className="text-lg">{isReward ? '🎁' : '💣'}</span>
                </div>
              );
            })()}

            {/* SVG LAYER: ACTIVE WIRE + PULLING WIRE + IDLE WIRE STUB */}
            <svg viewBox="0 0 540 960" className="absolute inset-0 w-full h-full z-20 pointer-events-none overflow-visible">
              {collectedIds.length < items.length && (() => {
                const ax = stageLayout.wireAnchor.x;
                const ay = stageLayout.wireAnchor.y;
                if (draggingWire) {
                  const d = pointsToSmoothSvgPath(draggingWire.points || [{ x: ax, y: ay }, { x: draggingWire.x, y: draggingWire.y }]);
                  return (
                    <g>
                      <path d={d} fill="none" stroke={wireColor} strokeWidth={wireWidth} strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx={ax} cy={ay} r={4.5} fill={wireColor} />
                      <circle cx={draggingWire.x} cy={draggingWire.y} r={5.5} fill={wireColor} stroke="#ffffff" strokeWidth={1.5} />
                    </g>
                  );
                }
                if (pullAnim) {
                  const d = pointsToSmoothSvgPath(pullAnim.wireSlice || [{ x: ax, y: ay }]);
                  return (
                    <g>
                      <path d={d} fill="none" stroke={wireColor} strokeWidth={wireWidth} strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx={ax} cy={ay} r={4} fill={wireColor} />
                    </g>
                  );
                }
                return null;
              })()}
            </svg>

            {/* INTERACTIVE WIRE HANDLE FIXED ABOVE CHARACTER */}
            {!editingTarget && collectedIds.length < items.length && (
              <div
                onPointerDown={handleStartWireDrag}
                title="Kéo sợi dây này để lấy vật phẩm"
                className="absolute z-30 -translate-x-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
                style={{
                  left: stageLayout.wireAnchor.x,
                  top: stageLayout.wireAnchor.y,
                  width: 46,
                  height: 46,
                }}
              >
                <span
                  className="w-4 h-4 rounded-full border-2 border-white shadow transition-transform hover:scale-125"
                  style={{ backgroundColor: wireColor }}
                />
              </div>
            )}

            {/* MAZE OVERLAY */}
            {enableMaze && mazeData && (
              <svg viewBox="0 0 540 960" className="absolute inset-0 w-full h-full z-[15] pointer-events-none overflow-visible">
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

            {/* FEEDBACK BADGE */}
            {feedbackBadge && (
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

            {/* STAGE DRAG & RESIZE OVERLAY */}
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
              } else if (editingTarget === 'char') {
                box = {
                  left: stageLayout.charLeft,
                  top: stageLayout.charTop,
                  width: stageLayout.charW,
                  height: stageLayout.charH,
                };
              }
              if (!box) return null;

              const startDragBox = (e, isResize) => {
                e.preventDefault();
                e.stopPropagation();
                const startClientX = e.clientX;
                const startClientY = e.clientY;
                const initBlue = { ...bluePanel };
                const initMaze = { ...mazeBox };
                const initChar = { x: charOffsetX, y: charOffsetY, scale: charScalePct };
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
                  } else if (target === 'char') {
                    if (isResize) {
                      const deltaScale = (200 * (dx * box.width + dy * box.height)) / Math.max(1, box.width * box.width + box.height * box.height);
                      setCharScalePct(Math.max(1, Math.round(initChar.scale + deltaScale * (initChar.scale / 100))));
                    } else {
                      setCharOffsetX(Math.max(-220, Math.min(220, Math.round(initChar.x + dx))));
                      setCharOffsetY(Math.max(-360, Math.min(360, Math.round(initChar.y + dy))));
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

            {/* FLOATING EDIT HEADER BAR */}
            {!is916Mode && editingTarget && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className={`absolute left-3 right-3 z-50 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/92 backdrop-blur-md border border-slate-700/90 shadow-2xl ${
                  editBarPos === 'bottom' ? 'bottom-3' : 'top-3'
                }`}
              >
                <span className="text-[11px] font-bold text-slate-100 truncate">
                  {editingTarget === 'char'
                    ? '✋ Đang kéo nhân vật'
                    : editingTarget === 'maze'
                      ? '🧩 Đang chỉnh mê cung'
                      : editingTarget === 'custom'
                        ? '✋ Kéo thả từng vật phẩm'
                        : '🟦 Đang chỉnh nền xanh'}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditBarPos((p) => (p === 'top' ? 'bottom' : 'top'))}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-semibold text-slate-200 cursor-pointer"
                  >
                    {editBarPos === 'top' ? '⬇ Dưới' : '⬆ Trên'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTarget(null)}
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
                      <span>Tốc độ dây kéo vật phẩm</span>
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
                            if (e.key === 'Enter') e.currentTarget.blur();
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

              <div className="flex flex-col gap-2 rounded-xl bg-slate-800/60 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableBluePanel}
                      onChange={(e) => {
                        setEnableBluePanel(e.target.checked);
                        if (!e.target.checked && editingTarget === 'blue') setEditingTarget(null);
                      }}
                      className="accent-sky-400 w-3.5 h-3.5 cursor-pointer"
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
                      onClick={() => setEditingTarget((t) => (t === 'blue' ? null : 'blue'))}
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
                {soundEnabled ? 'Âm thanh Thưởng / Phạt: Bật' : 'Âm thanh Thưởng / Phạt: Tắt'}
              </button>

              <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
                <span className="text-[11px] font-bold text-slate-200">Hiệu ứng khi nhận Thưởng / Phạt</span>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-emerald-300">Khi nhận Thưởng</span>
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
                  <span className="text-[10px] font-semibold text-rose-300">Khi nhận Phạt</span>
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
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'finger', label: '👆 Ngón trỏ 2D' },
                    { id: 'real', label: '🤏 Tay thật & nhíp' },
                    { id: 'cartoon', label: '✏️ Tay 2D & nhíp' },
                    { id: 'tool', label: '🥢 Chỉ nhíp' },
                    ...(customHandUrl ? [{ id: 'custom', label: '🖼️ Tay tải lên' }] : []),
                    { id: 'off', label: '🚫 Ẩn tay' },
                  ].map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setHandType(h.id);
                        if (h.id === 'off') setPreviewHandVisible(false);
                        else triggerHandPreview();
                      }}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        handType === h.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
                <label className="w-full py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload size={12} /> Tải ảnh tay riêng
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
                  </>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                <span className="text-[11px] text-slate-300">Chiều sân khấu PC</span>
                <button
                  type="button"
                  onClick={() => setPcStageRotation((r) => (r + 90) % 360)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-sky-300 cursor-pointer"
                >
                  {pcStageRotation === 0 ? '📱 Đứng (0°)' : pcStageRotation === 90 ? '🖥️ Ngang (90°)' : pcStageRotation === 180 ? '🙃 Ngược (180°)' : '🖥️ Ngang (270°)'}
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
