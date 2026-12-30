import React, { useState, useEffect, useRef, useCallback } from 'react';
import { setUserStorageItem } from '../utils/userStorage';
import {
  Upload, RotateCcw, Sliders, Maximize2, Check,
  Sparkles, Columns2, Eye, Hand, MoveHorizontal, Lock, Unlock, Image as ImageIcon,
  Move, Minus, Plus, ArrowUp, ArrowDown
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import { BluePanelCornerTextOverlay, BluePanelCornerTextSettings, DEFAULT_CORNER_TEXT } from './BluePanelCornerText';
import { PanelBgPresetGrid } from './PanelBgPresetGrid';
import { BluePanelFrameSettings, getBluePanelFrameStyle } from './BluePanelFrameSettings';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';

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

// Build the gestures once per take. Time is in ms, travel in % of image width.
const TEASE_MS = 3360;
const CHOICE_KEYS = ['dual_bar_choice_left', 'dual_bar_choice_right'];
const STORAGE_BLUE_BG_IMG_KEY = 'dual_bar_blue_bg_img';
const HEART_EMOJIS = ['❤️', '🧡', '💛', '💚', '💙', '💜', '🤍', '🖤', '🤎', '💖', '💘'];

const TOP_ITEMS = [
  { name: 'Ảnh trái', x: 170, y: 127, w: 202, h: 211 },
  { name: 'Ảnh phải', x: 386, y: 127, w: 202, h: 211 },
  { name: 'Emoji trái', x: 170, y: 252, w: 44, h: 44, icon: '💙' },
  { name: 'Emoji phải', x: 386, y: 252, w: 44, h: 44, icon: '❤️' }
];
function defaultItem({ x, y, icon }) {
  return { x, y, size: 100, visible: true, ...(icon ? { icon } : {}) };
}
function itemStyle(i, item) {
  const width = TOP_ITEMS[i].w * item.size / 100;
  const height = TOP_ITEMS[i].h * item.size / 100;
  return { width, height, left: item.x - width / 2, top: item.y - height / 2 };
}
function createTake() {
  const jitter = (range) => (Math.random() * 2 - 1) * range;
  const lead = Math.random() < 0.5 ? 1 : -1;
  const beats = [
    [320, 0], [630, 2.1], [870, 0.1], [1210, 4.2], [1450, 0.4],
    [1660, 1.8], [1900, 0], [2340, 5.6], [2660, 0.2], [2990, 1.2],
    [3190, 0.15]
  ];
  const shared = beats.map(([time, x]) => [time + jitter(38), x]);
  function hand(side) {
    const horizontal = [[0, 0]];
    for (const [time, x] of shared) {
      const delay = side * lead * 32 + jitter(42);
      const travel = x * (1 + jitter(0.35));
      horizontal.push([time + delay, travel]);
    }
    // Wrist motion follows a separate rhythm, continuing through horizontal pauses.
    const vertical = [[0, 0]];
    const direction = Math.random() < 0.5 ? -1 : 1;
    for (let i = 1; i <= 7; i++) {
      vertical.push([i * 410 + jitter(110), direction * (-1) ** i * (6 + jitter(4))]);
    }
    horizontal.push([TEASE_MS, 0]);
    vertical.push([TEASE_MS, 0]);
    return { horizontal, vertical };
  }
  return [hand(-1), hand(1)];
}

function sampleTrack(track, ms) {
  for (let i = 1; i < track.length; i++) {
    const [end, b] = track[i];
    if (ms > end) continue;
    const [start, a] = track[i - 1];
    const t = (ms - start) / (end - start);
    return a + (b - a) * t * t * (3 - 2 * t);
  }
  return track.at(-1)[1];
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, Math.round(value)));

function clipRectHalfPlane(w, h, nx, ny, threshold, keepLess) {
  let poly = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const isInside = (x, y) => (keepLess ? x * nx + y * ny <= threshold : x * nx + y * ny >= threshold);
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const in1 = isInside(x1, y1);
    const in2 = isInside(x2, y2);
    const d1 = x1 * nx + y1 * ny - threshold;
    const d2 = x2 * nx + y2 * ny - threshold;
    if (in1) out.push([x1, y1]);
    if (in1 !== in2 && Math.abs(d1 - d2) > 1e-6) {
      const t = d1 / (d1 - d2);
      out.push([x1 + t * (x2 - x1), y1 + t * (y2 - y1)]);
    }
  }
  if (out.length < 3) return 'inset(0 0 100% 0)';
  return `polygon(${out.map(([px, py]) => `${px.toFixed(1)}px ${py.toFixed(1)}px`).join(', ')})`;
}

function RodControl({ label, value, onChange, min, unit = 'px', span }) {
  const [draft, setDraft] = useState(null);
  const [origin, setOrigin] = useState(null);
  const update = n => {
    if (Number.isFinite(n)) onChange(Math.max(min ?? -Infinity, Math.round(n)));
  };
  // A relative slider recenters on release, so repeated drags have no upper bound.
  const center = origin ?? value;
  const button = 'w-8 h-8 rounded-lg bg-slate-700 hover:bg-slate-600 text-base cursor-pointer disabled:opacity-30';
  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-slate-200">{label}</span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label={'Giảm ' + label} disabled={value <= min}
            className={button} onClick={e => update(value - (e.shiftKey ? 10 : 1))}>−</button>
          <label className="flex items-center bg-slate-950 border border-slate-700 focus-within:border-sky-400 rounded-lg h-8 px-2">
            <input type="number" aria-label={label} value={draft ?? value} min={min}
              className="w-16 bg-transparent text-center outline-none tabular-nums text-sky-200"
              onFocus={e => e.target.select()}
              onChange={e => {
                setDraft(e.target.value);
                if (e.target.value) update(e.target.valueAsNumber);
              }}
              onBlur={() => setDraft(null)}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            <span className="text-[10px] text-slate-400">{unit}</span>
          </label>
          <button type="button" aria-label={'Tăng ' + label} className={button}
            onClick={e => update(value + (e.shiftKey ? 10 : 1))}>+</button>
        </div>
      </div>
      <input type="range" aria-label={'Kéo chỉnh ' + label} aria-valuetext={value + unit}
        min={-span} max={span} value={value - center}
        onPointerDown={() => setOrigin(value)} onPointerUp={() => setOrigin(null)}
        onPointerCancel={() => setOrigin(null)} onBlur={() => setOrigin(null)}
        onChange={e => update(center + Number(e.target.value))}
        className="w-full accent-sky-400 cursor-ew-resize touch-none" />
    </div>
  );
}

function LayoutField({ label, value, min, max, onChange, unit = 'px', compact = false }) {
  const [draft, setDraft] = useState(null);
  return (
    <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
      <span className={compact ? 'shrink-0' : 'w-14 shrink-0'}>{label}</span>
      {!compact && <input type="range" aria-label={label} min={min} max={max} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="min-w-0 flex-1 w-full accent-sky-400 cursor-pointer" />}
      <label className="flex items-center shrink-0 rounded-lg bg-slate-950/70 border border-slate-700 focus-within:border-sky-400 px-2 py-1.5">
        <input type="number" aria-label={'Nhập ' + label} value={draft ?? value} min={min} max={max}
          className="w-12 text-white bg-transparent outline-none tabular-nums"
          onFocus={e => e.target.select()}
          onChange={e => {
            const raw = e.target.value;
            setDraft(raw);
            if (raw && Number(raw) >= min && Number(raw) <= max) onChange(Math.round(Number(raw)));
          }}
          onBlur={() => {
            if (draft) onChange(clamp(Number(draft), min, max));
            setDraft(null);
          }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <span className="text-slate-500 text-[10px]">{unit}</span>
      </label>
    </div>
  );
}

function frameHeight(width, aspect) {
  const [w, h] = aspect.split('/').map(Number);
  return width * h / w;
}

const STORAGE_META_KEY = 'game_studio_dual_bar_reveal_v2';
// Keep this preference out of the account-synced layout.
const HAND_OVERRIDE_KEY = 'game_studio_dual_bar_hands_local';

function defaultShowHands() {
  const { userAgent, userAgentData, maxTouchPoints } = navigator;
  if (userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(userAgent)) return false;
  // iPadOS can identify itself as a desktop Mac.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return false;
  if (/Windows NT|Macintosh/i.test(userAgent)) return true;
  return !(maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches);
}
const STORAGE_REVEAL_IMG_KEY = 'dual_bar_reveal_img';
const STORAGE_COVER_IMG_KEY = 'dual_bar_cover_img';
const STORAGE_ROD_IMG_KEY = 'dual_bar_rod_img';

const makeSvgUrl = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// Built-in demo pair: vibrant full-color character vs. clean blue-tinted line-art cover
const DEMO_REVEAL_SVG = makeSvgUrl(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 620">
    <!-- Boy -->
    <g stroke="#0f172a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="165" cy="510" rx="58" ry="18" fill="#075985" opacity="0.45" stroke="none"/>
      <path d="M105 320 Q165 290 225 320 L235 425 L95 425 Z" fill="#1e293b"/>
      <path d="M98 420 L232 420 L225 495 L182 495 L165 450 L148 495 L105 495 Z" fill="#facc15"/>
      <rect x="92" y="488" width="60" height="32" rx="12" fill="#f8fafc"/>
      <rect x="178" y="488" width="60" height="32" rx="12" fill="#f8fafc"/>
      <circle cx="165" cy="215" r="78" fill="#fde68a"/>
      <path d="M88 195 Q115 110 175 118 Q235 110 245 195 Q215 155 165 162 Q115 155 88 195 Z" fill="#b91c1c"/>
      <ellipse cx="138" cy="215" rx="11" ry="14" fill="#ffffff"/>
      <ellipse cx="192" cy="215" rx="11" ry="14" fill="#ffffff"/>
      <circle cx="140" cy="217" r="6" fill="#0284c7"/>
      <circle cx="190" cy="217" r="6" fill="#0284c7"/>
      <path d="M122 195 L154 202 M176 202 L208 195" stroke="#0f172a" stroke-width="6"/>
      <path d="M152 252 Q165 260 178 252" fill="none"/>
    </g>
    <!-- Girl -->
    <g stroke="#0f172a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="335" cy="510" rx="58" ry="18" fill="#075985" opacity="0.45" stroke="none"/>
      <path d="M355 125 Q435 125 435 235 Q435 320 390 365 Q365 300 370 215 Z" fill="#db2777"/>
      <path d="M282 325 Q335 300 388 325 L395 415 L275 415 Z" fill="#1e293b"/>
      <path d="M312 315 L358 315 L335 348 Z" fill="#ef4444"/>
      <path d="M278 415 L392 415 L385 485 L348 485 L335 445 L322 485 L285 485 Z" fill="#38bdf8"/>
      <rect x="274" y="482" width="56" height="30" rx="12" fill="#f8fafc"/>
      <rect x="342" y="482" width="56" height="30" rx="12" fill="#f8fafc"/>
      <circle cx="335" cy="215" r="74" fill="#fef3c7"/>
      <path d="M260 205 Q275 122 338 126 Q395 126 408 205 Q372 162 335 168 Q295 162 260 205 Z" fill="#db2777"/>
      <ellipse cx="308" cy="215" rx="11" ry="14" fill="#ffffff"/>
      <ellipse cx="362" cy="215" rx="11" ry="14" fill="#ffffff"/>
      <circle cx="310" cy="217" r="6" fill="#0284c7"/>
      <circle cx="360" cy="217" r="6" fill="#0284c7"/>
      <path d="M292 195 L324 202 M346 202 L378 195" stroke="#0f172a" stroke-width="6"/>
      <path d="M322 252 Q335 258 348 252" fill="none"/>
    </g>
  </svg>
`);

const DEMO_COVER_SVG = makeSvgUrl(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 620">
    <!-- Boy Outline -->
    <g fill="none" stroke="#082f49" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M105 320 Q165 290 225 320 L235 425 L95 425 Z"/>
      <path d="M98 420 L232 420 L225 495 L182 495 L165 450 L148 495 L105 495 Z"/>
      <rect x="92" y="488" width="60" height="32" rx="12"/>
      <rect x="178" y="488" width="60" height="32" rx="12"/>
      <circle cx="165" cy="215" r="78"/>
      <path d="M88 195 Q115 110 175 118 Q235 110 245 195 Q215 155 165 162 Q115 155 88 195 Z"/>
      <ellipse cx="138" cy="215" rx="11" ry="14"/>
      <ellipse cx="192" cy="215" rx="11" ry="14"/>
      <path d="M122 195 L154 202 M176 202 L208 195"/>
      <path d="M152 252 Q165 260 178 252"/>
    </g>
    <!-- Girl Outline -->
    <g fill="none" stroke="#082f49" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M355 125 Q435 125 435 235 Q435 320 390 365 Q365 300 370 215 Z"/>
      <path d="M282 325 Q335 300 388 325 L395 415 L275 415 Z"/>
      <path d="M312 315 L358 315 L335 348 Z"/>
      <path d="M278 415 L392 415 L385 485 L348 485 L335 445 L322 485 L285 485 Z"/>
      <rect x="274" y="482" width="56" height="30" rx="12"/>
      <rect x="342" y="482" width="56" height="30" rx="12"/>
      <circle cx="335" cy="215" r="74"/>
      <path d="M260 205 Q275 122 338 126 Q395 126 408 205 Q372 162 335 168 Q295 162 260 205 Z"/>
      <ellipse cx="308" cy="215" rx="11" ry="14"/>
      <ellipse cx="362" cy="215" rx="11" ry="14"/>
      <path d="M292 195 L324 202 M346 202 L378 195"/>
      <path d="M322 252 Q335 258 348 252"/>
    </g>
  </svg>
`);

const dualBarRodModules = import.meta.glob('../assets/dual-bar/rods/*.{webp,png,jpg,jpeg}', {
  eager: true,
  import: 'default',
});
const dualBarRollerModules = import.meta.glob('../assets/dual-bar/rollers/*.{webp,png,jpg,jpeg}', {
  eager: true,
  import: 'default',
});
const noHandModules = import.meta.glob('../assets/dual-bar/{rods-no-hand,rollers-no-hand}/*.{webp,png,jpg,jpeg}', {
  eager: true,
  import: 'default',
});

function presetSrc(preset, showHands) {
  return showHands ? preset.src : preset.noHandSrc ?? preset.src;
}

const ROD_CALIBRATION = {
  'rod-katana-jade': { width: 724, height: 2172, edge: 99 },
  'rod-katana-lava': { width: 724, height: 2172, edge: 82 },
  'rod-katana-mint': { width: 724, height: 2172, edge: 101 },
  'rod-katana-galaxy': { width: 724, height: 2172, edge: 91 },
  'rod-katana-vertical': { width: 724, height: 2172, edge: 110 },
  'rod-katana-thunder': { width: 724, height: 2172, edge: 111 },
  'rod-katana-ice': { width: 724, height: 2172, edge: 107 },
  'rod-katana-purple-candy': { width: 724, height: 2172, edge: 101 },
  'rod-katana-teal-candy': { width: 724, height: 2172, edge: 100 },
  'rod-katana-blue-candy': { width: 724, height: 2172, edge: 100 },
  'rod-katana-red-candy': { width: 724, height: 2172, edge: 100 },
  'rod-katana-xmas-gold': { width: 724, height: 2172, edge: 43 },
  'rod-katana-obsidian': { width: 724, height: 2172, edge: 75 },
  'rod-katana-emerald-gold': { width: 724, height: 2172, edge: 90 },
  'rod-katana-lightning-hand': { width: 724, height: 2172, edge: 104 },
  'rod-katana-vice-city': { width: 724, height: 2172, edge: 41 },
  'tay-that-cam-gay': { width: 725, height: 2169, edge: 54 },
};

const ROLLER_CALIBRATION = {
  'roller-bar-hand': { anchorPct: 5.55 },
  'roller-paint': { anchorPct: 7.85 },
  'roller-bar-real': { anchorPct: 5.48 },
  'roller-paint-real': { anchorPct: 7.8 },
  'roller-lava': { anchorPct: 4.42 },
  'roller-ice': { anchorPct: 4.37 },
  'roller-mint': { anchorPct: 4.47 },
  'roller-lightning': { anchorPct: 4.37 },
  'roller-jade': { anchorPct: 4.56 },
  'roller-galaxy': { anchorPct: 4.38 },
  'roller-xmas': { anchorPct: 4.01 },
  'roller-candy-blue': { anchorPct: 4.37 },
  'roller-candy-purple': { anchorPct: 4.42 },
  'roller-candy-red': { anchorPct: 4.47 },
  'roller-candy-teal': { anchorPct: 4.37 },
  'roller-xmas-gold': { anchorPct: 3.87 },
  'roller-emerald-gold': { anchorPct: 3.5 },
  'roller-lightning-black': { anchorPct: 4.33 },
  'roller-obsidian': { anchorPct: 4.28 },
  'roller-vice-city': { anchorPct: 4.28 },
};

const ROD_PRESETS = Object.entries(dualBarRodModules)
  .map(([filePath, src]) => {
    const fileName = filePath.split('/').pop() || filePath;
    const id = fileName.replace(/\.[^.]+$/, '');
    const cal = ROD_CALIBRATION[id] || {};
    return {
      id,
      fileName,
      src,
      noHandSrc: noHandModules[`../assets/dual-bar/rods-no-hand/${fileName}`],
      width: cal.width ?? 724,
      height: cal.height ?? 2172,
      edge: cal.edge ?? 100,
    };
  })
  .sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' }));

function RodGraphic({ preset, hand, showHands = true, side, glowColor, glowEnabled, customRodImg }) {
  const isRight = side === 'right';
  const isLeft = side === 'left';

  if (customRodImg) {
    return (
      <img
        src={customRodImg}
        alt={`Que ${side}`}
        className="w-full h-full object-contain pointer-events-none select-none"
        style={{
          transform: isRight ? 'scaleX(-1)' : undefined
        }}
      />
    );
  }

  if (hand) {
    return (
      <img
        src={presetSrc(hand, showHands)}
        alt={isLeft ? 'Que trái' : 'Que phải'}
        className="w-full h-full object-contain pointer-events-none select-none"
        style={{
          // Uploaded image is Right Hand (blade edge on left); mirror horizontally for Left Hand
          transform: isLeft ? 'scaleX(-1)' : undefined
        }}
      />
    );
  }

  if (preset === 'neon') {
    return (
      <svg viewBox="0 0 90 520" className="w-full h-full overflow-visible pointer-events-none select-none">
        <defs>
          <linearGradient id={`neonBlade-${side}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="50%" stopColor={glowColor} />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
        </defs>
        <rect
          x="32"
          y="8"
          width="26"
          height="365"
          rx="13"
          fill={`url(#neonBlade-${side})`}
          style={glowEnabled ? { filter: `drop-shadow(0 0 12px ${glowColor})` } : undefined}
        />
        <rect x="24" y="368" width="42" height="18" rx="6" fill="#334155" stroke="#0f172a" strokeWidth="3" />
        <rect x="28" y="386" width="34" height="120" rx="10" fill="#1e293b" stroke="#0f172a" strokeWidth="3" />
      </svg>
    );
  }

  if (preset === 'wood') {
    return (
      <svg viewBox="0 0 90 520" className="w-full h-full overflow-visible pointer-events-none select-none">
        <rect x="33" y="10" width="24" height="370" rx="10" fill="#d97706" stroke="#78350f" strokeWidth="3.5" />
        <line x1="41" y1="22" x2="41" y2="365" stroke="#fbbf24" strokeWidth="3" opacity="0.45" strokeLinecap="round" />
        <rect x="26" y="378" width="38" height="125" rx="10" fill="#92400e" stroke="#451a03" strokeWidth="3.5" />
      </svg>
    );
  }

  // Default: 'katana' (sleek black blade + hilt + hand grip)
  return (
    <svg
      viewBox="0 0 100 540"
      className="w-full h-full overflow-visible pointer-events-none select-none"
      style={{ transform: isRight ? 'scaleX(-1)' : undefined }}
    >
      {/* Blade */}
      <path
        d="M42 12 L68 4 L68 375 L34 375 L34 35 Z"
        fill="#1e293b"
        stroke="#020617"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M46 18 L54 15 L54 370 L44 370 Z" fill="#475569" opacity="0.55" />
      {/* Guard */}
      <rect x="22" y="372" width="58" height="16" rx="6" fill="#0f172a" stroke="#020617" strokeWidth="3" />
      {/* Handle */}
      <rect x="33" y="388" width="36" height="134" rx="8" fill="#1e293b" stroke="#020617" strokeWidth="3.5" />
      {/* Stylized Hand Grip */}
      <g display={showHands ? undefined : 'none'}>
        <path
          d="M0 538 L22 430 Q30 412 42 420 L48 485 L18 538 Z"
          fill="#fdba74"
          stroke="#7c2d12"
          strokeWidth="3"
        />
        <rect x="34" y="422" width="30" height="13" rx="6" fill="#fed7aa" stroke="#7c2d12" strokeWidth="2.5" />
        <rect x="34" y="438" width="32" height="13" rx="6" fill="#fed7aa" stroke="#7c2d12" strokeWidth="2.5" />
        <rect x="34" y="454" width="31" height="13" rx="6" fill="#fed7aa" stroke="#7c2d12" strokeWidth="2.5" />
        <rect x="34" y="470" width="28" height="13" rx="6" fill="#fed7aa" stroke="#7c2d12" strokeWidth="2.5" />
      </g>
    </svg>
  );
}

const ROLLER_PRESETS = Object.entries(dualBarRollerModules)
  .map(([filePath, src]) => {
    const fileName = filePath.split('/').pop() || filePath;
    const id = fileName.replace(/\.[^.]+$/, '');
    const cal = ROLLER_CALIBRATION[id] || {};
    return {
      id,
      fileName,
      src,
      noHandSrc: noHandModules[`../assets/dual-bar/rollers-no-hand/${fileName}`],
      anchorPct: cal.anchorPct ?? 4.5,
    };
  })
  .sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' }));

function RollerFrameGraphic({
  rollerLocalY,
  rollerLineOffsetYPx = 0,
  rollerScalePct,
  rollerOffsetXPx,
  rollerOffsetYPx,
  rollerAngleDeg,
  rollerPreset,
  showHands,
  glowEnabled,
  glowColor,
  showLineGuide,
  onDragStart,
}) {
  const activePreset = ROLLER_PRESETS.find((p) => p.id === rollerPreset) || ROLLER_PRESETS[0];

  return (
    <div
      className="absolute inset-0 pointer-events-none select-none"
      style={{
        transform: `rotate(${rollerAngleDeg}deg)`,
        transformOrigin: 'center center',
      }}
    >
      {/* Subtle glow line at the roller reveal edge */}
      {glowEnabled && (
        <div
          className="pointer-events-none absolute -left-24 -right-24 h-[3px] -translate-y-1/2 z-20"
          style={{
            top: `${rollerLocalY}px`,
            backgroundColor: glowColor,
            boxShadow: `0 0 14px 2px ${glowColor}`,
          }}
        />
      )}

      {/* Visual guide for the reveal cut line while adjusting roller */}
      {showLineGuide && (
        <div
          className="pointer-events-none absolute -left-12 -right-12 z-40 border-t-2 border-dashed border-amber-400"
          style={{ top: `${rollerLocalY}px` }}
        >
          <span className="absolute right-0 -top-5 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold whitespace-nowrap shadow">
            Đường lộ ảnh
          </span>
        </div>
      )}

      {/* Entire roller image moves as one unit along the rotated axis (independent of cut-line offset) */}
      <div
        onPointerDown={onDragStart}
        className="absolute z-30 pointer-events-auto cursor-grab active:cursor-grabbing"
        style={{
          left: `calc(50% + ${rollerOffsetXPx}px)`,
          top: `${rollerLocalY - rollerLineOffsetYPx}px`,
          width: `${rollerScalePct}%`,
          transform: `translate(-50%, calc(-${activePreset.anchorPct}% + ${rollerOffsetYPx}px))`,
        }}
      >
        <img
          src={presetSrc(activePreset, showHands)}
          alt="Con lăn"
          className="w-full h-auto block pointer-events-none select-none drop-shadow-xl"
        />
      </div>
    </div>
  );
}

export default function DualBarReveal({ is916Mode: propIs916Mode, setIs916Mode: propSetIs916Mode }) {
  const [internalIs916Mode, setInternalIs916Mode] = useState(false);
  const is916Mode = propIs916Mode !== undefined ? propIs916Mode : internalIs916Mode;
  const setIs916Mode = propSetIs916Mode || setInternalIs916Mode;

  const [initialMeta] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_META_KEY);
      const saved = raw ? JSON.parse(raw) : {};
      if (saved?.referenceLayout === 2) return saved;
      // Apply the reference layout once; subsequent edits keep their own positions.
      return {
        ...saved, imageWidthPct: 68, imageAspect: '3/4', imageOffset: { x: 3, y: 50 },
        blue: { width: 405, height: 554, x: 9, y: 41, color: saved?.blue?.color ?? DEFAULT_BLUE },
        darkStage: true, rodFrame: { width: 405, height: 534 },
        rodBase: { width: 340, height: 158 }, rodWidthPx: 340, rodHeightPct: 158,
        rodSizePct: 87, rodOffsetYPx: 26, rodSlitOffsetPx: 0, minGapPx: 6, rodPreset: saved?.rodPreset ?? 'real_hand'
      };
    } catch {
      return null;
    }
  });

  const [choices, setChoices] = useState([null, null]);
  const [showChoices, setShowChoices] = useState(initialMeta?.showChoices ?? true);
  const [enableBluePanel, setEnableBluePanel] = useState(initialMeta?.enableBluePanel ?? true);
  const [blueBgImage, setBlueBgImage] = useState(() => initialMeta?.blueBgPreset || null);
  const [blueBgOpacity, setBlueBgOpacity] = useState(initialMeta?.blueBgOpacity ?? 100);
  const [cornerText, setCornerText] = useState(() => initialMeta?.cornerText ?? DEFAULT_CORNER_TEXT);
  const [topItems, setTopItems] = useState(() => initialMeta?.topItems ?? TOP_ITEMS.map(defaultItem));
  const [selected, setSelected] = useState(0);
  const activeItem = topItems[selected];
  const updateItem = (i, patch) => setTopItems((prev) => {
    const yPairIdx = i < 2 ? 1 - i : 5 - i;
    const xPairIdx = (i + 2) % 4;
    const hasX = patch.x !== undefined;
    const dx = hasX ? patch.x - prev[i].x : 0;
    return prev.map((item, j) => {
      if (j === i) return { ...item, ...patch };
      let next = item;
      if (j === yPairIdx) {
        if (patch.y !== undefined) next = { ...next, y: patch.y };
        if (patch.size !== undefined) next = { ...next, size: patch.size };
      }
      if (hasX) {
        next = {
          ...next,
          x: j === xPairIdx ? patch.x : clamp(next.x - dx, 0, 540),
        };
      }
      return next;
    });
  });
  const resetChoiceToReveal = (index) => {
    // A null override follows the current color image, including future uploads.
    setChoices(prev => prev.map((src, i) => i === index ? null : src));
    return removeLocalImage(CHOICE_KEYS[index]);
  };
  const resetTopItem = (index) => {
    updateItem(index, defaultItem(TOP_ITEMS[index]));
    if (index < CHOICE_KEYS.length) return resetChoiceToReveal(index);
  };
  const resetAllTopItems = async () => {
    setTopItems(TOP_ITEMS.map(defaultItem));
    setChoices([null, null]);
    if (arrangingTop) setEditing(false);
    await Promise.all(CHOICE_KEYS.map((key) => removeLocalImage(key)));
  };
  const [revealImage, setRevealImage] = useState(DEMO_REVEAL_SVG);
  const [coverImage, setCoverImage] = useState(DEMO_COVER_SVG);
  const [customRodImage, setCustomRodImage] = useState(null);
  const [deviceShowsHands] = useState(defaultShowHands);
  const [showHands, setShowHands] = useState(() => {
    try {
      const saved = localStorage.getItem(HAND_OVERRIDE_KEY);
      return saved === null ? deviceShowsHands : saved === 'true';
    } catch {
      return deviceShowsHands;
    }
  });
  const toggleHands = () => {
    const next = !showHands;
    setShowHands(next);
    try {
      if (next === deviceShowsHands) localStorage.removeItem(HAND_OVERRIDE_KEY);
      else localStorage.setItem(HAND_OVERRIDE_KEY, String(next));
    } catch {
      // The switch still works if the browser blocks storage.
    }
  };
  const [coverMode, setCoverMode] = useState(initialMeta?.coverMode ?? 'custom'); // 'custom' | 'auto_dark' | 'auto_bw' | 'auto_tint'
  const [coverTintColor, setCoverTintColor] = useState(initialMeta?.coverTintColor ?? '#0284c7');

  const [imageWidthPct, setImageWidthPct] = useState(initialMeta?.imageWidthPct ?? 82);
  const [imageAspect, setImageAspect] = useState(initialMeta?.imageAspect ?? '3/4');
  // Preserve the existing composition when migrating from a single shared frame.
  const [rodFrame] = useState(() => initialMeta?.rodFrame ?? {
    width: 540 * imageWidthPct / 100,
    height: frameHeight(540 * imageWidthPct / 100, imageAspect)
  });
  const [imageOffset, setImageOffset] = useState(initialMeta?.imageOffset ?? { x: 0, y: 0 });
  const [blue, setBlue] = useState(initialMeta?.blue ?? {
    width: Math.round(rodFrame.width), height: Math.round(rodFrame.height), x: 0, y: 70
  });
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta?.pcStageRotation ?? 0); // 0 (Đứng) | -90 (Xoay ngang nét)

  const [editBlue, setEditBlue] = useState(false);
  const panelColor = (blue.color ?? DEFAULT_BLUE).toLowerCase();
  const setPanelColor = (color) => {
    setBlue(prev => ({ ...prev, color }));
    setBlueBgImage(null);
    removeLocalImage(STORAGE_BLUE_BG_IMG_KEY);
  };
  const [editing, setEditing] = useState(false);
  const arranging = editing && !is916Mode;
  const arrangingTopAll = arranging && editing === 'choices_all';
  const arrangingTop = arranging && (editing === 'choices' || arrangingTopAll);
  const arrangingRoller = arranging && editing === 'roller';
  const arrangingRods = arranging && editing === 'rods';
  const position = editBlue ? blue : imageOffset;
  const moveLayer = (x, y) => {
    const offset = { x: clamp(x, -270, 270), y: clamp(y, -480, 480) };
    if (editBlue) setBlue(prev => ({ ...prev, ...offset }));
    else setImageOffset(offset);
  };
  const [rodPreset, setRodPreset] = useState(() => {
    const savedId = initialMeta?.rodPreset;
    if (savedId === 'real_hand') return 'tay-that-cam-gay';
    if (ROD_PRESETS.some((p) => p.id === savedId)) return savedId;
    if (ROD_PRESETS.some((p) => p.id === `rod-${savedId}`)) return `rod-${savedId}`;
    return ROD_PRESETS[0]?.id || 'rod-katana-jade';
  });
  const [revealMode, setRevealMode] = useState(initialMeta?.revealMode ?? 'rods'); // 'rods' | 'roller'
  const [rollerPreset, setRollerPreset] = useState(() => {
    const legacy = { bar_hand: 'roller-bar-hand', paint_roller: 'roller-paint', bar_real: 'roller-bar-real', paint_real: 'roller-paint-real' };
    const savedId = legacy[initialMeta?.rollerPreset] || initialMeta?.rollerPreset;
    if (ROLLER_PRESETS.some((p) => p.id === savedId)) return savedId;
    return ROLLER_PRESETS[0]?.id || 'roller-bar-hand';
  });
  const [rollerPct, setRollerPct] = useState(0);
  const [rollerTeaseMaxPct, setRollerTeaseMaxPct] = useState(initialMeta?.rollerTeaseMaxPct ?? 8);
  const [rollerScalePct, setRollerScalePct] = useState(initialMeta?.rollerScalePct ?? 112);
  const [rollerOffsetXPx, setRollerOffsetXPx] = useState(initialMeta?.rollerOffsetXPx ?? 0);
  const [rollerOffsetYPx, setRollerOffsetYPx] = useState(initialMeta?.rollerOffsetYPx ?? 0);
  const [rollerLineOffsetYPx, setRollerLineOffsetYPx] = useState(initialMeta?.rollerLineOffsetYPx ?? 0);
  const [rollerAngleDeg, setRollerAngleDeg] = useState(initialMeta?.rollerAngleDeg ?? 0);
  // Use the user's last independent dimensions as the fixed 100% reference.
  const rodWidthPx = initialMeta?.rodWidthPx ?? 250;
  const rodHeightPct = initialMeta?.rodHeightPct ?? 132;
  const [rodSizePct, setRodSizePct] = useState(initialMeta?.rodSizePct ?? 100);
  const [rodOffsetYPx, setRodOffsetYPx] = useState(initialMeta?.rodOffsetYPx ?? -22);
  const [rodSlitOffsetPx, setRodSlitOffsetPx] = useState(initialMeta?.rodSlitOffsetPx ?? 0);
  const [rodBase] = useState(() => initialMeta?.rodBase ?? { width: rodWidthPx, height: rodHeightPct });
  const [minGapPx, setMinGapPx] = useState(initialMeta?.minGapPx ?? 2);
  const [maxGapPx, setMaxGapPx] = useState(initialMeta?.maxGapPx ?? 20);
  const [openDurationMs, setOpenDurationMs] = useState(initialMeta?.openDurationMs ?? 200);
  const [closeDurationMs, setCloseDurationMs] = useState(initialMeta?.closeDurationMs ?? 180);
  const [syncSymmetric, setSyncSymmetric] = useState(initialMeta?.syncSymmetric ?? true);
  const [ipadModePref, setIpadModePref] = useState(() => {
    if (initialMeta?.ipadModePref === 'on' || initialMeta?.ipadModePref === 'off' || initialMeta?.ipadModePref === 'auto') {
      return initialMeta.ipadModePref;
    }
    if (initialMeta?.ipadMode === true) return 'on';
    return 'auto';
  });
  const isTabletOrMobile =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches ||
      window.matchMedia?.('(hover: none)')?.matches ||
      /iPad|iPhone|iPod|Android|Mobile|Tablet/i.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
      (navigator.maxTouchPoints > 0 && window.innerWidth <= 1366));
  const ipadMode = ipadModePref === 'on' ? true : ipadModePref === 'off' ? false : isTabletOrMobile;
  const [glowEnabled, setGlowEnabled] = useState(initialMeta?.glowEnabled ?? false);
  const [glowColor, setGlowColor] = useState(initialMeta?.glowColor ?? '#38bdf8');
  const [dragUploadZone, setDragUploadZone] = useState(null);

  const makeImageDropProps = (zoneId, onFile) => ({
    onDragOver: (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (dragUploadZone !== zoneId) setDragUploadZone(zoneId);
      }
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget) && dragUploadZone === zoneId) {
        setDragUploadZone(null);
      }
    },
    onDrop: (e) => {
      const file = Array.from(e.dataTransfer?.files || []).find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        e.stopPropagation();
        setDragUploadZone(null);
        onFile(file);
      }
    }
  });

  // Position of Left and Right rods in percentage of image width:
  // leftPct: 0..50 (0 = far left edge, 50 = center)
  // rightPct: 50..100 (50 = center, 100 = far right edge)
  const [leftPct, setLeftPct] = useState(50);
  const [rightPct, setRightPct] = useState(50);

  const [activeSection, setActiveSection] = useState('images'); // 'images' | 'rods'
  const [mobileTab, setMobileTab] = useState('stage'); // 'stage' | 'images' | 'settings'
  const [mobileArrangePos, setMobileArrangePos] = useState('bottom'); // 'bottom' | 'top'

  const stageWrapperRef = useRef(null);
  const stageBoxRef = useRef(null);
  const imageAreaRef = useRef(null);
  const [stageScale, setStageScale] = useState(0.9);
  const [isPortraitStage, setIsPortraitStage] = useState(false);

  const dragInfoRef = useRef(null); // { mode: 'symmetric' | 'left' | 'right', startCoord, startLeft, startRight }

  // Hydrate saved images from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [rev, cov, rod, blueBg, ...savedChoices] = await Promise.all([
        loadLocalImage(STORAGE_REVEAL_IMG_KEY),
        loadLocalImage(STORAGE_COVER_IMG_KEY),
        loadLocalImage(STORAGE_ROD_IMG_KEY),
        loadLocalImage(STORAGE_BLUE_BG_IMG_KEY),
        ...CHOICE_KEYS.map(key => loadLocalImage(key))
      ]);
      if (cancelled) return;
      setChoices(savedChoices);
      if (rev) setRevealImage(rev);
      if (cov) setCoverImage(cov);
      if (rod) setCustomRodImage(rod);
      if (blueBg) setBlueBgImage(blueBg);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist settings
  useEffect(() => {
    try {
      setUserStorageItem(
        STORAGE_META_KEY,
        JSON.stringify({
          referenceLayout: 2, showChoices, topItems,
          coverMode,
          coverTintColor,
          imageWidthPct,
          imageAspect,
          rodFrame, imageOffset, blue, enableBluePanel, blueBgOpacity, blueBgPreset: blueBgImage?.startsWith('data:') ? null : blueBgImage, rodBase,
          cornerText,
          pcStageRotation,
          rodPreset,
          revealMode,
          rollerPreset,
          rollerTeaseMaxPct,
          rollerScalePct,
          rollerOffsetXPx,
          rollerOffsetYPx,
          rollerLineOffsetYPx,
          rollerAngleDeg,
          rodWidthPx,
          rodHeightPct,
          rodSizePct,
          rodOffsetYPx,
          rodSlitOffsetPx,
          minGapPx,
          maxGapPx,
          openDurationMs,
          closeDurationMs,
          syncSymmetric,
          ipadModePref,
          glowEnabled,
          glowColor
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    showChoices, topItems, coverMode,
    coverTintColor,
    imageWidthPct,
    imageAspect,
    rodFrame, imageOffset, blue, enableBluePanel, blueBgOpacity, blueBgImage, rodBase,
    cornerText,
    pcStageRotation,
    rodPreset,
    revealMode,
    rollerPreset,
    rollerTeaseMaxPct,
    rollerScalePct,
    rollerOffsetXPx,
    rollerOffsetYPx,
    rollerLineOffsetYPx,
    rollerAngleDeg,
    rodWidthPx,
    rodHeightPct,
    rodSizePct,
    rodOffsetYPx,
    rodSlitOffsetPx,
    minGapPx,
    maxGapPx,
    openDurationMs,
    closeDurationMs,
    syncSymmetric,
    ipadModePref,
    glowEnabled,
    glowColor
  ]);


  // Responsive 540x960 stage scaling
  React.useLayoutEffect(() => {
    const updateScale = () => {
      if (!stageWrapperRef.current) return;
      const rect = stageWrapperRef.current.getBoundingClientRect();
      const pad = is916Mode ? 0 : rect.width < 640 ? 12 : 32;
      const rawW = is916Mode ? window.visualViewport?.width || window.innerWidth || rect.width : rect.width;
      const rawH = is916Mode ? window.visualViewport?.height || window.innerHeight || rect.height : rect.height;
      const availW = Math.max(100, rawW - pad);
      const availH = Math.max(100, rawH - pad);

      const portraitMode = is916Mode ? availH > availW : rawW < 768 || pcStageRotation === 0;
      setIsPortraitStage(portraitMode);

      const baseW = portraitMode ? 540 : 960;
      const baseH = portraitMode ? 960 : 540;
      setStageScale(Math.min(availW / baseW, availH / baseH));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (stageWrapperRef.current) ro.observe(stageWrapperRef.current);
    window.addEventListener('resize', updateScale);
    window.visualViewport?.addEventListener('resize', updateScale);
    return () => {
      window.removeEventListener('resize', updateScale);
      window.visualViewport?.removeEventListener('resize', updateScale);
      ro.disconnect();
    };
  }, [is916Mode, mobileTab, pcStageRotation]);

  const frameRef = useRef(null);
  const [motion, setMotion] = useState(null);
  const stopTake = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    setMotion(null);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const playTake = useCallback(([left, right], tease = false) => {
    setEditing(false);
    stopTake();
    dragInfoRef.current = null;
    const peak = Math.max(left.horizontal.at(-1)[0], right.horizontal.at(-1)[0]);
    // Reverse together on the first frame where both hands reach the edges.
    let returnStart;
    let start = performance.now();
    function tick(now) {
      let ms = Math.max(0, now - start);
      if (tease && ms >= TEASE_MS) {
        [left, right] = createTake();
        start = now;
        ms = 0;
      }
      if (!tease && ms >= peak) {
        returnStart ??= now;
        const t = Math.min(1, (now - returnStart) / Math.max(50, closeDurationMs));
        const closed = 50 * t * t * (3 - 2 * t);
        setLeftPct(closed);
        setRightPct(100 - closed);
        if (t === 1) {
          // Resume with a fresh gesture in the same animation loop, at the closed pose.
          tease = true;
          [left, right] = createTake();
          start = now;
          ms = 0;
        }
      } else {
        setLeftPct(50 - sampleTrack(left.horizontal, ms));
        setRightPct(50 + sampleTrack(right.horizontal, ms));
      }
      setMotion({ left: sampleTrack(left.vertical, ms), right: sampleTrack(right.vertical, ms), teasing: tease });
      frameRef.current = requestAnimationFrame(tick);
    }
    tick(start);
  }, [stopTake, closeDurationMs]);

  const playRollerTake = useCallback((tease = false, startFrom = rollerPct) => {
    setEditing(false);
    stopTake();
    dragInfoRef.current = null;
    const teasePoints = [
      [0, 0],
      [260, 0.45],
      [520, 0.12],
      [820, 0.85],
      [1100, 0.25],
      [1420, 1.0],
      [1720, 0.15],
      [2050, 0.6],
      [2350, 0],
    ];
    const TEASE_CYCLE = 2350;
    const downMs = Math.max(50, openDurationMs);
    const upMs = Math.max(50, closeDurationMs);
    let phase = tease ? 'tease' : 'down';
    let start = performance.now();

    function tick(now) {
      const ms = Math.max(0, now - start);
      if (phase === 'down') {
        const t = Math.min(1, ms / downMs);
        const eased = 1 - (1 - t) * (1 - t);
        setRollerPct(startFrom + (100 - startFrom) * eased);
        if (t >= 1) {
          phase = 'up';
          start = now;
        }
      } else if (phase === 'up') {
        const t = Math.min(1, ms / upMs);
        const eased = t * t * (3 - 2 * t);
        setRollerPct(100 * (1 - eased));
        if (t >= 1) {
          phase = 'tease';
          start = now;
        }
      } else {
        const cycleMs = ms % TEASE_CYCLE;
        const maxTease = Math.max(1, Math.min(40, rollerTeaseMaxPct));
        setRollerPct(sampleTrack(teasePoints, cycleMs) * maxTease);
      }
      setMotion({ left: 0, right: 0, teasing: phase === 'tease' });
      frameRef.current = requestAnimationFrame(tick);
    }
    tick(start);
  }, [stopTake, openDurationMs, closeDurationMs, rollerPct, rollerTeaseMaxPct]);

  const toggleTake = useCallback(() => {
    if (frameRef.current !== null) {
      stopTake();
      if (revealMode === 'roller') {
        setRollerPct(0);
      } else {
        setLeftPct(50);
        setRightPct(50);
      }
    } else if (revealMode === 'roller') {
      playRollerTake(true);
    } else {
      playTake(createTake(), true);
    }
  }, [playTake, playRollerTake, revealMode, stopTake]);

  const openAndReturn = useCallback(() => {
    if (revealMode === 'roller') {
      playRollerTake(false, rollerPct);
      return;
    }
    const duration = Math.max(1, Math.max(50, openDurationMs) * Math.max(leftPct, 100 - rightPct) / 50);
    const hand = (x, y) => ({
      horizontal: [[0, x], [duration, 50]],
      vertical: [[0, y ?? 0], [duration + Math.max(50, closeDurationMs), 0]]
    });
    playTake([hand(50 - leftPct, motion?.left), hand(rightPct - 50, motion?.right)]);
  }, [revealMode, playRollerTake, rollerPct, leftPct, rightPct, motion, playTake, openDurationMs, closeDurationMs]);

  const setSymmetricOpen = useCallback((openPct) => {
    stopTake();
    const clamped = Math.max(0, Math.min(100, openPct));
    if (revealMode === 'roller') {
      setRollerPct(clamped);
    } else {
      const halfSpread = (clamped / 100) * 50;
      setLeftPct(50 - halfSpread);
      setRightPct(50 + halfSpread);
    }
  }, [revealMode, stopTake]);

  const startHoldTease = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    const [l, r] = createTake();
    const start = performance.now();
    function tick(now) {
      const cycleMs = (now - start) % TEASE_MS;
      setMotion({
        left: sampleTrack(l.vertical, cycleMs),
        right: sampleTrack(r.vertical, cycleMs),
        hLeft: sampleTrack(l.horizontal, cycleMs),
        hRight: sampleTrack(r.horizontal, cycleMs),
        teasing: false,
      });
      frameRef.current = requestAnimationFrame(tick);
    }
    tick(start);
  }, []);

  const handleReset = useCallback(() => setSymmetricOpen(0), [setSymmetricOpen]);

  const prevIs916Ref = useRef(false);
  React.useLayoutEffect(() => {
    const entered916 = is916Mode && !prevIs916Ref.current;
    prevIs916Ref.current = is916Mode;
    if (!entered916) return;
    dragInfoRef.current = null;
    setEditing(false);

    if (ipadMode) {
      requestAnimationFrame(() => handleReset());
    } else if (revealMode === 'roller') {
      playRollerTake(true, 0);
    } else {
      playTake(createTake(), true);
    }
  }, [is916Mode, ipadMode, revealMode, handleReset, playRollerTake, playTake, createTake]);

  const exitStage = useCallback(() => {
    handleReset();
    setIs916Mode(false);
  }, [handleReset, setIs916Mode]);

  const currentOpenPct = revealMode === 'roller' ? Math.round(rollerPct) : Math.round(((rightPct - leftPct) / 100) * 100);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.isContentEditable) return;
      const tag = e.target.tagName;
      const isTextInput =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'color', 'file'].includes(e.target.type));
      if (isTextInput) return;
      if (e.key === 'Escape') {
        setEditing(false);
        exitStage();
      } else if (e.code === 'KeyT' || e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) openAndReturn();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        if (!e.repeat) toggleTake();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      } else if (is916Mode) {
        return;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSymmetricOpen(currentOpenPct + 12);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSymmetricOpen(currentOpenPct - 12);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [currentOpenPct, handleReset, exitStage, is916Mode, openAndReturn, setSymmetricOpen, toggleTake]);

  const handleUploadReveal = async (file) => {
    if (!file) return;
    const url = await saveLocalImage(STORAGE_REVEAL_IMG_KEY, file);
    setRevealImage(url);
    setChoices([null, null]);
    await Promise.all(CHOICE_KEYS.map((key) => removeLocalImage(key)));
  };

  const handleUploadCover = async (file) => {
    if (!file) return;
    const url = await saveLocalImage(STORAGE_COVER_IMG_KEY, file);
    setCoverImage(url);
    setCoverMode('custom');
  };

  const handleUploadRod = async (file) => {
    if (!file) return;
    const url = await saveLocalImage(STORAGE_ROD_IMG_KEY, file);
    setCustomRodImage(url);
  };

  const handleRestoreDemo = async () => {
    await Promise.all([
      removeLocalImage(STORAGE_REVEAL_IMG_KEY),
      removeLocalImage(STORAGE_COVER_IMG_KEY),
      removeLocalImage(STORAGE_ROD_IMG_KEY),
      removeLocalImage(STORAGE_BLUE_BG_IMG_KEY),
      ...CHOICE_KEYS.map((key) => removeLocalImage(key)),
    ]);
    setRevealImage(DEMO_REVEAL_SVG);
    setCoverImage(DEMO_COVER_SVG);
    setCustomRodImage(null);
    setBlueBgImage(null);
    setChoices([null, null]);
    setCoverMode('custom');
    handleReset();
  };

  // Dragging rods horizontally (supports both 0° portrait and -90° PC rotated stage)
  const isRotated90 = !isPortraitStage;

  const startDrag = (e, mode) => {
    if (is916Mode && !ipadMode) return;
    stopTake();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (is916Mode && ipadMode && revealMode === 'rods') {
      startHoldTease();
    }
    if (revealMode === 'roller') {
      dragInfoRef.current = {
        mode: 'roller',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startRoller: rollerPct
      };
      return;
    }
    const coord = isRotated90 ? e.clientY : e.clientX;
    dragInfoRef.current = {
      mode,
      startCoord: coord,
      startLeft: leftPct,
      startRight: rightPct
    };
  };

  const getTopGroupBounds = (items) => {
    const boxes = items.map((it, i) => (it.visible ? itemStyle(i, it) : null)).filter(Boolean);
    if (boxes.length === 0) return null;
    const left = Math.min(...boxes.map(b => b.left));
    const top = Math.min(...boxes.map(b => b.top));
    const right = Math.max(...boxes.map(b => b.left + b.width));
    const bottom = Math.max(...boxes.map(b => b.top + b.height));
    return {
      left,
      top,
      width: right - left,
      height: bottom - top,
      cx: (left + right) / 2,
      cy: (top + bottom) / 2
    };
  };

  const beginLayoutDrag = (e, index, groupAll = false) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!groupAll && index !== undefined) setSelected(index);
    dragInfoRef.current = {
      mode: 'layout', resize: e.target.dataset.resize === 'true',
      rollerLine: e.target.closest('[data-roller-line="true"]') !== null,
      groupAll,
      groupBounds: groupAll ? getTopGroupBounds(topItems) : null,
      itemsSnapshot: groupAll ? topItems.map(it => ({ ...it })) : null,
      index, item: !groupAll ? topItems[index] : null,
      x: e.clientX, y: e.clientY, position, size: imageWidthPct,
      rollerScale: rollerScalePct, rollerX: rollerOffsetXPx, rollerY: rollerOffsetYPx,
      rollerLineY: rollerLineOffsetYPx,
      rodSize: rodSizePct, rodOffsetY: rodOffsetYPx, rodSlitOffset: rodSlitOffsetPx
    };
  };

  const shiftAllTopItems = (dx, dy) => {
    setTopItems(prev => prev.map(it => ({
      ...it,
      x: clamp(Math.round(it.x + dx), 0, 540),
      y: clamp(Math.round(it.y + dy), 0, 960)
    })));
  };

  const scaleAllTopItems = (factor) => {
    const bounds = getTopGroupBounds(topItems);
    if (!bounds) return;
    const { cx, cy } = bounds;
    setTopItems(prev => prev.map(it => ({
      ...it,
      x: clamp(Math.round(cx + (it.x - cx) * factor), 0, 540),
      y: clamp(Math.round(cy + (it.y - cy) * factor), 0, 960),
      size: clamp(Math.round(it.size * factor), 10, 300)
    })));
  };

  const scaleBluePanel = (factor) => {
    setBlue(prev => ({
      ...prev,
      width: clamp(Math.round(prev.width * factor), 20, 540),
      height: clamp(Math.round(prev.height * factor), 20, 960),
    }));
  };

  const handlePointerMove = (e) => {
    const info = dragInfoRef.current;
    if (!info || !imageAreaRef.current) return;

    if (info.mode === 'layout') {
      if (!arranging) return;
      const dx = (e.clientX - info.x) / stageScale;
      const dy = (e.clientY - info.y) / stageScale;
      const x = isRotated90 ? -dy : dx;
      const y = isRotated90 ? dx : dy;
      if (info.groupAll && info.itemsSnapshot) {
        if (info.resize && info.groupBounds) {
          const { width: bw, height: bh, cx, cy } = info.groupBounds;
          const scaleFactor = clamp(1 + 2 * (x * bw + y * bh) / Math.max(1, bw * bw + bh * bh), 0.25, 3);
          setTopItems(info.itemsSnapshot.map(it => ({
            ...it,
            x: clamp(cx + (it.x - cx) * scaleFactor, 0, 540),
            y: clamp(cy + (it.y - cy) * scaleFactor, 0, 960),
            size: clamp(it.size * scaleFactor, 10, 300)
          })));
        } else {
          setTopItems(info.itemsSnapshot.map(it => ({
            ...it,
            x: clamp(it.x + x, 0, 540),
            y: clamp(it.y + y, 0, 960)
          })));
        }
      } else if (info.item) {
        const { index, item } = info;
        if (info.resize) {
          const { w, h } = TOP_ITEMS[index];
          const delta = 200 * (x * w + y * h) / (w * w + h * h);
          updateItem(index, { size: clamp(item.size + delta, 10, 300) });
        } else {
          updateItem(index, { x: clamp(item.x + x, 0, 540), y: clamp(item.y + y, 0, 960) });
        }
      } else if (arrangingRods) {
        if (info.resize) {
          const deltaSize = (100 * (x + y)) / Math.max(100, rodBase.width + rodHeight);
          setRodSizePct(clamp(info.rodSize + deltaSize, 10, 200));
        } else {
          setRodSlitOffsetPx(clamp(info.rodSlitOffset - x, -150, 150));
          setRodOffsetYPx(clamp(info.rodOffsetY + y, -300, 300));
        }
      } else if (arrangingRoller) {
        const rad = (rollerAngleDeg * Math.PI) / 180;
        const localX = x * Math.cos(rad) + y * Math.sin(rad);
        const localY = -x * Math.sin(rad) + y * Math.cos(rad);
        if (info.rollerLine) {
          setRollerLineOffsetYPx(clamp(Math.round(info.rollerLineY + localY), -200, 200));
        } else if (info.resize) {
          const deltaScale = (200 * localX) / Math.max(80, imageWidth);
          setRollerScalePct(clamp(info.rollerScale + deltaScale, 50, 200));
        } else {
          setRollerOffsetXPx(clamp(info.rollerX + localX, -270, 270));
          setRollerOffsetYPx(clamp(info.rollerY + localY, -400, 400));
        }
      } else if (!info.resize) moveLayer(info.position.x + x, info.position.y + y);
      else if (editBlue) setBlue({
        ...info.position,
        width: clamp(info.position.width + 2 * x, 20, 540),
        height: clamp(info.position.height + 2 * y, 20, 960)
      });
      else {
        const ratio = imageHeight / imageWidth;
        setImageWidthPct(clamp(info.size + 2 * (x + y * ratio) / (5.4 * (1 + ratio * ratio)), 10, 150));
      }
      return;
    }
    const rect = imageAreaRef.current.getBoundingClientRect();
    if (info.mode === 'roller') {
      const rad = (rollerAngleDeg * Math.PI) / 180;
      const dx = -Math.sin(rad);
      const dy = Math.cos(rad);
      const screenDx = isRotated90 ? dy : dx;
      const screenDy = isRotated90 ? -dx : dy;
      const axisSpan = Math.max(80, Math.abs(screenDx) * rect.width + Math.abs(screenDy) * rect.height);
      const deltaPx = (e.clientX - info.startClientX) * screenDx + (e.clientY - info.startClientY) * screenDy;
      setRollerPct(Math.max(0, Math.min(100, info.startRoller + (deltaPx / axisSpan) * 100)));
      return;
    }
    const axisSpan = Math.max(80, isRotated90 ? rect.height : rect.width);
    const coord = isRotated90 ? e.clientY : e.clientX;
    // In -90° rotation, screen +Y maps to stage -X (left), so invert sign for natural feel
    const deltaPx = isRotated90 ? -(coord - info.startCoord) : coord - info.startCoord;
    const deltaPct = (deltaPx / axisSpan) * 100;

    if (syncSymmetric || info.mode === 'symmetric') {
      const sign = info.mode === 'left' ? -1 : 1;
      const nextLeft = Math.max(0, Math.min(50, info.startLeft - sign * deltaPct));
      const nextRight = Math.max(50, Math.min(100, info.startRight + sign * deltaPct));
      // Keep symmetric around 50%
      const spread = Math.max(50 - nextLeft, nextRight - 50);
      setLeftPct(50 - spread);
      setRightPct(50 + spread);
    } else if (info.mode === 'left') {
      setLeftPct(Math.max(0, Math.min(rightPct, info.startLeft + deltaPct)));
    } else if (info.mode === 'right') {
      setRightPct(Math.max(leftPct, Math.min(100, info.startRight + deltaPct)));
    }
  };

  const handlePointerEnd = () => {
    dragInfoRef.current = null;
    if (is916Mode && ipadMode) {
      stopTake();
    }
  };

  const handleWheel = (e) => {
    if (is916Mode) return;
    e.preventDefault();
    if (arranging) return;
    const step = e.deltaY < 0 ? 6 : -6;
    setSymmetricOpen(currentOpenPct + step);
  };

  // Compute CSS clip-path for the middle band between Left Rod and Right Rod
  const imageWidth = 540 * imageWidthPct / 100;
  const blueStyle = {
    width: blue.width, height: blue.height,
    left: (540 - blue.width) / 2 + blue.x, top: (960 - blue.height) / 2 + blue.y
  };
  const imageHeight = frameHeight(imageWidth, imageAspect);
  const imageStyle = {
    width: imageWidth, height: imageHeight,
    left: (540 - imageWidth) / 2 + imageOffset.x,
    top: (960 - imageHeight) / 2 + imageOffset.y
  };
  // Expand the travel only when necessary to reveal an off-center PNG completely.
  const rodCenter = 287;
  const travelWidth = Math.min(2 * rodCenter, Math.max(rodFrame.width,
    imageWidth + 2 * Math.abs(270 + imageOffset.x - rodCenter)));
  const minGapHalfPct = (Math.min(minGapPx, maxGapPx) / travelWidth) * 50;
  const maxGapHalfPct = (maxGapPx / travelWidth) * 50;
  const rawLeftPct = Math.min(50 - minGapHalfPct, leftPct);
  const rawRightPct = Math.max(50 + minGapHalfPct, rightPct);
  const holdHLeft = motion?.hLeft ? Math.min(maxGapHalfPct, motion.hLeft) : 0;
  const holdHRight = motion?.hRight ? Math.min(maxGapHalfPct, motion.hRight) : 0;
  const effectiveLeftPct = motion?.teasing
    ? Math.max(50 - maxGapHalfPct, rawLeftPct)
    : Math.max(0, rawLeftPct - holdHLeft);
  const effectiveRightPct = motion?.teasing
    ? Math.min(50 + maxGapHalfPct, rawRightPct)
    : Math.min(100, rawRightPct + holdHRight);
  // Measure the inner edge relative to the center after object-contain scaling.
  const hand = !customRodImage && (ROD_PRESETS.find(p => p.id === rodPreset && p.src) || ROD_PRESETS[0]);
  const rodHeight = rodFrame.height * rodBase.height / 100;
  const sizeFactor = rodSizePct / 100;
  const stretchX = sizeFactor * rodWidthPx / rodBase.width;
  const stretchY = sizeFactor * rodHeightPct / rodBase.height;
  const scale = hand ? Math.min(rodBase.width / hand.width, rodHeight / hand.height) : 0;
  const inset = rodBase.width / 2 - (hand ? (hand.width / 2 - hand.edge) * scale : 0) + rodSlitOffsetPx;
  const edge = pct => Math.max(0, Math.min(imageWidth, rodCenter + (pct - 50) * travelWidth / 100 - imageStyle.left));
  const leftEdge = edge(effectiveLeftPct);
  const rightEdge = edge(effectiveRightPct);
  const hasSlit = rightEdge > leftEdge;
  const rollerRad = (rollerAngleDeg * Math.PI) / 180;
  const rollerDx = -Math.sin(rollerRad);
  const rollerDy = Math.cos(rollerRad);
  const rollerCornerProj = [
    0,
    imageWidth * rollerDx,
    imageHeight * rollerDy,
    imageWidth * rollerDx + imageHeight * rollerDy,
  ];
  const rollerSMin = Math.min(...rollerCornerProj);
  const rollerSMax = Math.max(...rollerCornerProj);
  const rollerSpan = Math.max(1, rollerSMax - rollerSMin);
  const rollerSCenter = (imageWidth / 2) * rollerDx + (imageHeight / 2) * rollerDy;
  const rollerSCut = rollerSMin + (rollerPct / 100) * rollerSpan + rollerLineOffsetYPx;
  const rollerLocalY = imageHeight / 2 + (rollerSCut - rollerSCenter);
  const revealClipPath =
    revealMode === 'roller'
      ? clipRectHalfPlane(imageWidth, imageHeight, rollerDx, rollerDy, rollerSCut, true)
      : hasSlit
        ? `inset(0 ${imageWidth - rightEdge}px 0 ${leftEdge}px)`
        : 'inset(0 100% 0 0)';
  const coverClipPath =
    revealMode === 'roller'
      ? clipRectHalfPlane(imageWidth, imageHeight, rollerDx, rollerDy, rollerSCut, false)
      : hasSlit
        ? `polygon(0 0, 100% 0, 100% 100%, ${rightEdge}px 100%, ${rightEdge}px 0, ${leftEdge}px 0, ${leftEdge}px 100%, 0 100%)`
        : undefined;

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* MOBILE TOP TAB BAR */}
      {!is916Mode && (
        <div className="md:hidden flex items-center bg-slate-900 border-b border-slate-800 px-2 py-1.5 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('stage')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${mobileTab === 'stage'
              ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow'
              : 'bg-slate-800 text-slate-300'
              }`}
          >
            <Eye size={13} /> Sân khấu
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('images')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${mobileTab === 'images' ? 'bg-sky-600 text-white shadow' : 'bg-slate-800 text-slate-300'
              }`}
          >
            <ImageIcon size={13} /> Hình ảnh
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('settings')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${mobileTab === 'settings' ? 'bg-amber-500 text-white shadow' : 'bg-slate-800 text-slate-300'
              }`}
          >
            <Sliders size={13} /> Que & Hiệu ứng
          </button>
        </div>
      )}

      {/* LEFT SIDEBAR */}
      {!is916Mode && (
        <aside
          className={`${mobileTab === 'images' ? 'flex' : 'hidden md:flex'
            } w-full md:w-[355px] flex-1 md:flex-none min-h-0 bg-slate-900/95 border-r border-slate-800 flex-col overflow-y-auto p-3.5 gap-3 shrink-0 custom-scrollbar`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-sky-500/20">
                <Columns2 size={17} className="text-white" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white leading-tight">Tách Que Soi Ảnh</h2>
                <p className="text-[11px] text-slate-400">Tách 2 que để lộ vùng ảnh màu ở giữa</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRestoreDemo}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer"
            >
              Mẫu Demo
            </button>
          </div>

          {/* Quick Open Slider */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <MoveHorizontal size={14} className="text-sky-400" /> Độ mở khe giữa:
                <span className="text-sky-300 tabular-nums">{currentOpenPct}%</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2 py-0.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-[11px] font-semibold text-slate-200 cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw size={11} /> Khép (R)
                </button>
                <button
                  type="button"
                  onClick={openAndReturn}
                  className="px-2 py-0.5 rounded-lg bg-sky-600/80 hover:bg-sky-500 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Mở hết
                </button>
              </div>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={currentOpenPct}
              onChange={(e) => setSymmetricOpen(Number(e.target.value))}
              className="accent-sky-400 cursor-pointer"
            />
          </div>

          <p className="text-[11px] text-slate-300 leading-relaxed">
            Khi quay · P nhứ / dừng · T tách, khép rồi nhứ tiếp · Esc thoát
          </p>
          {/* SECTION 1: IMAGES */}
          <div
            className={`${mobileTab === 'settings' ? 'hidden md:block' : 'block'
              } bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0`}
          >
            <button
              type="button"
              onClick={() => setActiveSection(activeSection === 'images' ? null : 'images')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ImageIcon size={15} className="text-sky-400" /> 1. Ảnh Phủ & Ảnh Màu
              </span>
              <span className="text-xs text-slate-400">{activeSection === 'images' ? '▲' : '▼'}</span>
            </button>

            {(activeSection === 'images' || mobileTab === 'images') && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-3 text-xs">
                {/* Reveal Image */}
                <div
                  {...makeImageDropProps('reveal', handleUploadReveal)}
                  className={`flex items-center gap-2.5 border rounded-xl p-2 transition-colors ${dragUploadZone === 'reveal'
                    ? 'bg-sky-500/20 border-sky-400 border-dashed ring-1 ring-sky-400/50'
                    : 'bg-slate-800/50 border-slate-700/70'
                    }`}
                >
                  <img
                    src={revealImage}
                    alt="Ảnh màu bên dưới"
                    className="w-12 h-14 object-cover rounded-lg border border-slate-600 shrink-0 bg-slate-900"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-200">Ảnh màu (hiện ở giữa 2 que)</div>
                    <div className="text-[10px] text-slate-400">Kéo thả ảnh vào đây hoặc bấm tải lên</div>
                    <label className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/40 text-sky-200 text-[11px] font-semibold cursor-pointer">
                      <Upload size={11} /> Tải ảnh màu
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          handleUploadReveal(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Cover Mode */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Lớp ảnh phủ bên ngoài 2 que</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'custom', label: 'Ảnh phủ tải lên' },
                      { id: 'auto_tint', label: 'Tự phủ màu (từ ảnh màu)' },
                      { id: 'auto_dark', label: 'Làm tối ảnh màu' },
                      { id: 'auto_bw', label: 'Đen trắng mờ' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCoverMode(opt.id)}
                        className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${coverMode === opt.id
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {coverMode === 'custom' && (
                  <div
                    {...makeImageDropProps('cover', handleUploadCover)}
                    className={`flex items-center gap-2.5 border rounded-xl p-2 transition-colors ${dragUploadZone === 'cover'
                      ? 'bg-amber-500/20 border-amber-400 border-dashed ring-1 ring-amber-400/50'
                      : 'bg-slate-800/50 border-slate-700/70'
                      }`}
                  >
                    <img
                      src={coverImage}
                      alt="Ảnh phủ"
                      className="w-12 h-14 object-cover rounded-lg border border-slate-600 shrink-0 bg-slate-900"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-200">Ảnh phủ (nét vẽ / che ngoài)</div>
                      <div className="text-[10px] text-slate-400">Kéo thả ảnh vào đây hoặc bấm tải lên</div>
                      <label className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-[11px] font-semibold cursor-pointer">
                        <Upload size={11} /> Tải ảnh phủ
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            handleUploadCover(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {coverMode === 'auto_tint' && (
                  <div className="flex items-center justify-between bg-slate-800/50 border border-slate-700/70 rounded-xl px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold text-slate-300">Màu phủ lớp ngoài</span>
                    <input
                      type="color"
                      value={coverTintColor}
                      onChange={(e) => setCoverTintColor(e.target.value)}
                      className="w-7 h-6 rounded bg-transparent border border-slate-600 cursor-pointer"
                    />
                  </div>
                )}

                {/* Left & Right Choice Images */}
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: CHOICE_KEYS[0], idx: 0, label: 'Ảnh bên trái' },
                    { key: CHOICE_KEYS[1], idx: 1, label: 'Ảnh bên phải' },
                  ].map(({ key, idx, label }) => (
                    <div
                      key={key}
                      {...makeImageDropProps(`choice_${idx}`, async (file) => {
                        const url = await saveLocalImage(key, file);
                        setChoices(prev => prev.map((v, j) => idx === j ? url : v));
                      })}
                      className={`flex flex-col gap-1.5 border rounded-xl p-2 transition-colors min-w-0 ${dragUploadZone === `choice_${idx}`
                        ? 'bg-sky-500/20 border-sky-400 border-dashed ring-1 ring-sky-400/50'
                        : 'bg-slate-800/50 border-slate-700/70'
                        }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={choices[idx] || revealImage}
                          alt={label}
                          className="w-10 h-10 object-cover rounded-lg border border-slate-600 shrink-0 bg-slate-900"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-200 text-[11px] truncate">{label}</div>
                          <div className="text-[9px] text-slate-400 truncate">
                            {choices[idx] ? 'Ảnh riêng' : 'Theo ảnh màu'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <label className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/40 text-sky-200 text-[10px] font-semibold cursor-pointer truncate">
                          <Upload size={10} /> Tải ảnh
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              const url = await saveLocalImage(key, file);
                              setChoices(prev => prev.map((v, j) => idx === j ? url : v));
                            }}
                            className="hidden"
                          />
                        </label>
                        {choices[idx] && (
                          <button
                            type="button"
                            onClick={() => resetChoiceToReveal(idx)}
                            title="Dùng lại ảnh màu"
                            className="px-1.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 text-[10px] cursor-pointer shrink-0"
                          >
                            ↺
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-3 min-w-0 border-t border-slate-700 pt-3">
                  <div className="grid grid-cols-2 bg-slate-950/80 rounded-xl p-1 gap-1">
                    {['Ảnh PNG', 'Nền xanh'].map((name, i) => (
                      <button type="button" key={name} aria-pressed={editBlue === Boolean(i)}
                        onClick={() => { setEditBlue(Boolean(i)); if (arrangingTop) setEditing(false); }}
                        className="py-2 rounded-lg font-semibold text-slate-400 aria-pressed:bg-sky-600 aria-pressed:text-white cursor-pointer">
                        {name}
                      </button>
                    ))}
                  </div>
                  {editBlue ? (
                    <>
                      <label className="flex items-center gap-2 text-xs text-slate-200 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-sky-500 cursor-pointer"
                          checked={enableBluePanel}
                          onChange={(e) => setEnableBluePanel(e.target.checked)}
                        />
                        Hiện nền xanh phía sau
                      </label>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 flex-1">
                            Màu nền
                            <span className="ml-auto font-mono text-xs uppercase text-slate-300">{panelColor}</span>
                            <input type="color" aria-label="Màu nền tùy chỉnh" value={panelColor}
                              onChange={e => setPanelColor(e.target.value)} className="w-9 h-7 cursor-pointer rounded" />
                          </label>
                        </div>
                        <div role="group" aria-label="Màu nền có sẵn" className="grid grid-cols-8 gap-1.5">
                          {PANEL_COLORS.map(([name, color]) => (
                            <button key={color} type="button" title={name} aria-label={name}
                              aria-pressed={!blueBgImage && panelColor === color} onClick={() => setPanelColor(color)}
                              style={{ backgroundColor: color }}
                              className="flex h-8 items-center justify-center rounded-md cursor-pointer hover:ring-1 hover:ring-white aria-pressed:ring-2 aria-pressed:ring-white focus-visible:outline-offset-4">
                              {!blueBgImage && panelColor === color && <Check size={16} strokeWidth={3} className="text-slate-950" />}
                            </button>
                          ))}
                        </div>
                        <div
                          {...makeImageDropProps('blue_bg', async (file) => {
                            const url = await saveLocalImage(STORAGE_BLUE_BG_IMG_KEY, file);
                            if (url) setBlueBgImage(url);
                          })}
                          className={`flex items-center gap-2 p-1.5 rounded-xl border border-dashed transition-colors min-w-0 ${dragUploadZone === 'blue_bg' ? 'border-sky-400 bg-sky-500/15' : 'border-slate-700 bg-slate-900/50'
                            }`}
                        >
                          {blueBgImage && <img src={blueBgImage} alt="" className="w-8 h-8 object-cover rounded shrink-0 border border-slate-700" />}
                          <label className="flex-1 min-w-0 truncate py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-center text-[11px] font-semibold text-slate-200 cursor-pointer">
                            <Upload size={12} className="inline mr-1" /> Tải ảnh nền khung
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                const url = await saveLocalImage(STORAGE_BLUE_BG_IMG_KEY, file);
                                if (url) setBlueBgImage(url);
                              }}
                            />
                          </label>
                          {blueBgImage && (
                            <button
                              type="button"
                              title="Xóa ảnh nền khung"
                              onClick={() => {
                                setBlueBgImage(null);
                                removeLocalImage(STORAGE_BLUE_BG_IMG_KEY);
                              }}
                              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 text-slate-300 hover:text-rose-300 font-bold cursor-pointer shrink-0"
                            >
                              ×
                            </button>
                          )}
                        </div>
                        {blueBgImage && (
                          <LayoutField label="Độ mờ ảnh nền" min={0} max={100} unit="%" value={blueBgOpacity} onChange={setBlueBgOpacity} />
                        )}
                        <PanelBgPresetGrid
                          selectedUrl={blueBgImage}
                          onSelect={(url) => {
                            setBlueBgImage(url);
                            removeLocalImage(STORAGE_BLUE_BG_IMG_KEY);
                          }}
                        />
                      </div>
                      <LayoutField label="Rộng" min={20} max={540} value={blue.width} onChange={width => setBlue({ ...blue, width })} />
                      <LayoutField label="Cao" min={20} max={960} value={blue.height} onChange={height => setBlue({ ...blue, height })} />
                      <BluePanelFrameSettings value={blue} onChange={setBlue} />
                      <BluePanelCornerTextSettings value={cornerText} onChange={setCornerText} />
                    </>
                  ) : (
                    <>
                      <LayoutField label="Cỡ ảnh" min={10} max={150} unit="%" value={imageWidthPct} onChange={setImageWidthPct} />
                      <label className="flex items-center justify-between text-slate-300">Tỉ lệ khung ảnh
                        <select
                          value={imageAspect}
                          onChange={(e) => setImageAspect(e.target.value)}
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none cursor-pointer"
                        >
                          <option value="3/4">3:4 (Dọc)</option>
                          <option value="4/5">4:5 (Dọc vừa)</option>
                          <option value="1/1">1:1 (Vuông)</option>
                          <option value="4/3">4:3 (Ngang)</option>
                          <option value="9/16">9:16 (Toàn khung)</option>
                        </select>
                      </label>
                    </>
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <LayoutField compact label="X" min={-270} max={270} value={position.x} onChange={x => moveLayer(x, position.y)} />
                    <LayoutField compact label="Y" min={-480} max={480} value={position.y} onChange={y => moveLayer(position.x, y)} />
                    <button type="button" className="text-sky-300 cursor-pointer hover:underline" onClick={() => moveLayer(0, 0)}>Căn giữa</button>
                  </div>
                  <button type="button" className="rounded-lg py-2 bg-sky-500/15 text-sky-200 font-semibold hover:bg-sky-500/30 cursor-pointer"
                    onClick={() => { stopTake(); setEditing(editing !== true); setMobileTab('stage'); }}>
                    {editing === true ? 'Xong' : editBlue ? 'Kéo nền trực tiếp' : 'Kéo ảnh trực tiếp'}
                  </button>

                  <label className="flex items-center gap-2 cursor-pointer pt-2 border-t border-slate-700/80">
                    <input type="checkbox" className="accent-sky-500" checked={showChoices} onChange={e => {
                      setShowChoices(e.target.checked);
                      if (arrangingTop) setEditing(false);
                    }} />
                    Hiện hai ảnh và emoji
                  </label>
                  {showChoices && <details open onToggle={e => {
                    if (!e.currentTarget.open && arrangingTop) setEditing(false);
                  }}>
                    <summary className="cursor-pointer text-sky-300">Chỉnh ảnh và emoji phía trên</summary>
                    <div className="grid gap-3 mt-3 rounded-xl bg-slate-950/50 p-2.5">
                      <div className="grid grid-cols-2 gap-1">
                        {TOP_ITEMS.map((item, i) => (
                          <button key={item.name} type="button" aria-pressed={selected === i}
                            onClick={() => setSelected(i)}
                            className="py-2 cursor-pointer rounded-lg bg-slate-800 aria-pressed:bg-sky-600">
                            {topItems[i]?.icon || item.icon} {item.name}{!topItems[i].visible && ' (ẩn)'}
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-between items-center">
                        <label className="flex gap-2 items-center">
                          <input type="checkbox" checked={activeItem.visible} onChange={e => {
                            updateItem(selected, { visible: e.target.checked });
                            if (arrangingTop) setEditing(false);
                          }} />
                          Hiện {TOP_ITEMS[selected].name.toLowerCase()}
                        </label>
                        <button type="button" className="hidden text-sky-300 cursor-pointer"
                          title={selected < CHOICE_KEYS.length ? 'Dùng lại ảnh màu và đặt lại vị trí, kích thước' : 'Đặt lại vị trí và kích thước'}
                          onClick={() => resetTopItem(selected)}>Đặt lại</button>
                      </div>
                      {selected >= 2 && activeItem.visible && (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-300">Chọn emoji trái tim:</span>
                            <input
                              type="text"
                              value={activeItem.icon || TOP_ITEMS[selected].icon || ''}
                              onChange={e => updateItem(selected, { icon: e.target.value })}
                              placeholder="Emoji hoặc chữ..."
                              className="flex-1 min-w-0 max-w-[140px] bg-slate-900 border border-slate-700 rounded-lg px-2 py-0.5 text-center text-xs text-white focus:outline-none focus:border-sky-400"
                            />
                          </div>
                          <div className="grid grid-cols-6 gap-1">
                            {HEART_EMOJIS.map((em) => {
                              const currentIcon = activeItem.icon || TOP_ITEMS[selected].icon;
                              return (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => updateItem(selected, { icon: em })}
                                  className={`py-1 rounded-lg border text-base flex items-center justify-center cursor-pointer transition-all ${currentIcon === em
                                    ? 'bg-sky-500/25 border-sky-400 scale-105'
                                    : 'bg-slate-800/80 border-slate-700 hover:border-slate-500'
                                    }`}
                                >
                                  {em}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {activeItem.visible && <>
                        <LayoutField label="Cỡ" min={10} max={300} unit="%" value={activeItem.size}
                          onChange={size => updateItem(selected, { size })} />
                        <LayoutField label="Tâm X" min={0} max={540} value={activeItem.x}
                          onChange={x => updateItem(selected, { x })} />
                        <LayoutField label="Tâm Y" min={0} max={960} value={activeItem.y}
                          onChange={y => updateItem(selected, { y })} />
                        <div className="grid grid-cols-2 gap-1.5">
                          <button type="button" className="rounded-lg py-2 px-2 bg-sky-600 text-white font-semibold cursor-pointer text-xs"
                            onClick={() => { stopTake(); setEditing(editing === 'choices' ? false : 'choices'); setMobileTab('stage'); }}>
                            {editing === 'choices' ? 'Xong' : 'Kéo từng mục'}
                          </button>
                          <button type="button" className={`rounded-lg py-2 px-2 font-semibold cursor-pointer text-xs ${editing === 'choices_all' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600 text-white'
                            }`}
                            onClick={() => { stopTake(); setEditing(editing === 'choices_all' ? false : 'choices_all'); setMobileTab('stage'); }}>
                            {editing === 'choices_all' ? 'Xong' : 'Kéo cả cụm'}
                          </button>
                        </div>
                      </>}
                      <button
                        type="button"
                        onClick={resetAllTopItems}
                        className="hidden w-full py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                        title="Đặt lại cả 2 ảnh và 2 emoji về vị trí, kích thước và ảnh mặc định"
                      >
                        🔄 Đặt lại toàn bộ về mặc định
                      </button>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                        <span className="text-[11px] font-semibold text-slate-300">Dịch cả cụm:</span>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => shiftAllTopItems(-6, 0)} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer" title="Trái">←</button>
                          <button type="button" onClick={() => shiftAllTopItems(0, -6)} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer" title="Lên">↑</button>
                          <button type="button" onClick={() => shiftAllTopItems(0, 6)} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer" title="Xuống">↓</button>
                          <button type="button" onClick={() => shiftAllTopItems(6, 0)} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer" title="Phải">→</button>
                        </div>
                      </div>
                    </div>
                  </details>}
                </div>
              </div>
            )}
          </div>

        </aside>
      )}

      {/* RIGHT STAGE PREVIEW / 9:16 FULLSCREEN */}
      <div
        ref={stageWrapperRef}
        className={`${!is916Mode && mobileTab !== 'stage' ? 'hidden md:flex' : 'flex'
          } items-center justify-center overflow-hidden ${is916Mode
            ? 'fixed inset-0 w-full h-[100dvh] z-50 bg-slate-950'
            : 'flex-1 min-h-0 w-full relative bg-slate-950 p-2 sm:p-4'
          }`}
      >
        <div
          ref={stageBoxRef}
          onDoubleClick={is916Mode && !ipadMode ? exitStage : undefined}
          onPointerDown={(e) => {
            if (is916Mode && ipadMode) startDrag(e, 'symmetric');
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onWheel={handleWheel}
          className={`relative overflow-hidden flex items-center justify-center touch-none ${is916Mode
            ? 'w-full h-full'
            : 'transition-all duration-300 rounded-2xl border border-slate-700/90 shadow-2xl'
            }`}
          style={{
            backgroundColor: is916Mode ? '#000' : '#0f172a',
            touchAction: 'none',
            ...(is916Mode
              ? {}
              : {
                width: `${Math.round((isPortraitStage ? 540 : 960) * stageScale)}px`,
                height: `${Math.round((isPortraitStage ? 960 : 540) * stageScale)}px`
              })
          }}
        >
          <StageBackgroundOverlay />

          {is916Mode && ipadMode && (
            <button
              type="button"
              onClick={exitStage}
              title="Thoát chế độ toàn màn hình"
              className="absolute top-3 right-3 z-50 w-9 h-9 rounded-full bg-slate-900/40 hover:bg-slate-900/80 text-white/60 hover:text-white border border-white/15 flex items-center justify-center text-sm font-bold backdrop-blur-sm cursor-pointer"
            >
              ✕
            </button>
          )}

          {/* 540x960 CANVAS */}
          <div
            className={`relative z-10 shrink-0 flex items-center justify-center ${is916Mode ? 'overflow-visible' : 'overflow-hidden'}`}
            style={{
              width: '540px',
              height: '960px',
              transform: `rotate(${isPortraitStage ? 0 : -90}deg) scale(${stageScale})`,
              transformOrigin: 'center center'
            }}
          >
            <div className={`absolute overflow-hidden ${revealMode === 'roller' ? 'cursor-ns-resize' : 'cursor-ew-resize'}`}
              onPointerDown={e => startDrag(e, 'symmetric')}
              style={{ ...blueStyle, ...getBluePanelFrameStyle(blue, enableBluePanel), backgroundColor: enableBluePanel && !blueBgImage ? panelColor : 'transparent' }}>
              {enableBluePanel && blueBgImage && (
                <img
                  src={blueBgImage}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                  style={{ opacity: blueBgOpacity / 100 }}
                />
              )}
              <BluePanelCornerTextOverlay
                config={cornerText}
                zIndexClass="z-[15]"
                is916Mode={is916Mode}
                onStartEdit={() => {
                  setActiveSection('images');
                  setEditBlue(true);
                  setTimeout(() => {
                    document.getElementById('corner-text-settings')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 50);
                }}
                onChangeText={(text) => setCornerText((prev) => ({ ...prev, text }))}
              />
            </div>
            <div className={`absolute ${revealMode === 'roller' ? 'cursor-ns-resize' : 'cursor-ew-resize'}`} style={imageStyle}
              onPointerDown={e => startDrag(e, 'symmetric')}>
              {/* COVER LAYER (outside the 2 rods) */}
              <div className="absolute inset-0 overflow-hidden isolate" style={{ clipPath: arranging && !arrangingRoller && !arrangingRods ? 'inset(100%)' : coverClipPath }}>
                <img
                  src={coverMode === 'custom' ? coverImage : revealImage}
                  alt="Lớp phủ ngoài"
                  className="w-full h-full object-contain pointer-events-none select-none"
                  style={
                    coverMode === 'auto_dark'
                      ? { filter: 'brightness(0.28) contrast(1.15)' }
                      : coverMode === 'auto_bw'
                        ? { filter: 'grayscale(1) brightness(0.55) contrast(1.2)' }
                        : undefined
                  }
                />
                {coverMode === 'auto_tint' && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: coverTintColor,
                      opacity: 0.72,
                      mixBlendMode: 'multiply',
                      maskImage: `url("${revealImage}")`,
                      maskSize: 'contain',
                      maskPosition: 'center',
                      maskRepeat: 'no-repeat'
                    }}
                  />
                )}
              </div>

              {/* Both PNGs share the same geometry and expose the independent background. */}
              <div
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{
                  clipPath: arranging && !arrangingRoller && !arrangingRods ? 'none' : revealClipPath
                }}
              >
                <img
                  src={revealImage}
                  alt="Ảnh màu bên dưới"
                  className="w-full h-full object-contain pointer-events-none select-none"
                />
              </div>

            </div>
            {showChoices && topItems.map((item, i) => item.visible && (
              <div key={i} className="absolute z-[5] pointer-events-none grid place-items-center"
                style={itemStyle(i, item)}>
                {i < 2 ? <img className="absolute inset-0 w-full h-full object-contain"
                  src={choices[i] || revealImage} alt={TOP_ITEMS[i].name} /> :
                  <span
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-center"
                    style={{ fontSize: 37 * item.size / 100, lineHeight: 1 }}
                  >
                    {item.icon || TOP_ITEMS[i].icon}
                  </span>}
              </div>
            ))}
            <div
              ref={imageAreaRef}
              hidden={arranging && !arrangingRoller && !arrangingRods}
              className={revealMode === 'roller' ? 'absolute z-20 pointer-events-none' : 'relative z-20 shrink-0 pointer-events-none'}
              style={
                revealMode === 'roller'
                  ? imageStyle
                  : { width: travelWidth, height: rodFrame.height, left: rodCenter - 270 }
              }
            >
              {revealMode === 'roller' ? (
                <RollerFrameGraphic
                  rollerLocalY={rollerLocalY}
                  rollerLineOffsetYPx={rollerLineOffsetYPx}
                  rollerScalePct={rollerScalePct}
                  rollerOffsetXPx={rollerOffsetXPx}
                  rollerOffsetYPx={rollerOffsetYPx}
                  rollerAngleDeg={rollerAngleDeg}
                  rollerPreset={rollerPreset}
                  showHands={showHands}
                  glowEnabled={glowEnabled}
                  glowColor={glowColor}
                  showLineGuide={false}
                  onDragStart={(e) => startDrag(e, 'roller')}
                />
              ) : (
                <>
                  {/* Subtle inner glow edges along the reveal slit */}
                  {glowEnabled && (
                    <>
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 w-[3px] -translate-x-1/2 z-20"
                        style={{
                          left: `${effectiveLeftPct}%`,
                          backgroundColor: glowColor,
                          boxShadow: `0 0 14px 2px ${glowColor}`
                        }}
                      />
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 w-[3px] -translate-x-1/2 z-20"
                        style={{
                          left: `${effectiveRightPct}%`,
                          backgroundColor: glowColor,
                          boxShadow: `0 0 14px 2px ${glowColor}`
                        }}
                      />
                    </>
                  )}

                  {/* LEFT ROD */}
                  <div
                    onPointerDown={(e) => startDrag(e, 'left')}
                    className="absolute z-30 pointer-events-auto cursor-grab active:cursor-grabbing touch-none"
                    style={{
                      left: `${effectiveLeftPct}%`,
                      top: rodOffsetYPx + (motion?.left ?? 0),
                      width: rodBase.width,
                      height: rodHeight,
                      transformOrigin: `${rodBase.width - inset}px 0`,
                      transform: `translateX(${inset - rodBase.width}px) scale(${stretchX}, ${stretchY})`
                    }}
                  >
                    <RodGraphic
                      preset={rodPreset}
                      hand={hand}
                      showHands={showHands}
                      side="left"
                      glowColor={glowColor}
                      glowEnabled={glowEnabled}
                      customRodImg={customRodImage}
                    />
                  </div>

                  {/* RIGHT ROD */}
                  <div
                    onPointerDown={(e) => startDrag(e, 'right')}
                    className="absolute z-30 pointer-events-auto cursor-grab active:cursor-grabbing touch-none"
                    style={{
                      left: `${effectiveRightPct}%`,
                      top: rodOffsetYPx + (motion?.right ?? 0),
                      width: rodBase.width,
                      height: rodHeight,
                      transformOrigin: `${inset}px 0`,
                      transform: `translateX(${-inset}px) scale(${stretchX}, ${stretchY})`
                    }}
                  >
                    <RodGraphic
                      preset={rodPreset}
                      hand={hand}
                      showHands={showHands}
                      side="right"
                      glowColor={glowColor}
                      glowEnabled={glowEnabled}
                      customRodImg={customRodImage}
                    />
                  </div>
                </>
              )}
            </div>
            {arrangingTopAll && (() => {
              const gb = getTopGroupBounds(topItems);
              return (
                <div className="absolute inset-0 z-40 cursor-move touch-none" onPointerDown={e => beginLayoutDrag(e, undefined, true)}>
                  {topItems.map((item, i) => item.visible && (
                    <div key={i} className="absolute pointer-events-none"
                      style={{ ...itemStyle(i, item), outline: '1px dashed #34d39980' }} />
                  ))}
                  {gb && (
                    <div
                      className="absolute border-2 border-dashed border-emerald-400 outline outline-slate-900/50"
                      style={{ left: gb.left, top: gb.top, width: gb.width, height: gb.height }}
                    >
                      <span
                        data-resize="true"
                        className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-emerald-500 text-slate-950 font-bold border-2 border-white grid place-items-center cursor-nwse-resize"
                      >
                        ↘
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
            {arrangingTop && !arrangingTopAll && topItems.map((item, i) => item.visible && (
              <div key={i} className="absolute z-40 cursor-move touch-none"
                style={{ ...itemStyle(i, item), outline: selected === i ? '2px dashed #38bdf8' : '1px dashed #ffffff80' }}
                onPointerDown={e => beginLayoutDrag(e, i)}>
                {selected === i && <span data-resize="true"
                  className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize">↘</span>}
              </div>
            ))}
            {arranging && !arrangingTop && (
              <div className="absolute inset-0 z-40 cursor-move touch-none" onPointerDown={beginLayoutDrag}>
                {arrangingRods ? (() => {
                  const stageOffsetX = rodCenter - travelWidth / 2;
                  const stageOffsetY = (960 - rodFrame.height) / 2;
                  const slitLeftX = stageOffsetX + (effectiveLeftPct / 100) * travelWidth;
                  const slitRightX = stageOffsetX + (effectiveRightPct / 100) * travelWidth;
                  const boxW = rodBase.width * stretchX;
                  const boxH = rodHeight * stretchY;
                  const boxLeft = slitRightX - inset * stretchX;
                  const boxTop = stageOffsetY + rodOffsetYPx;
                  return (
                    <>
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 border-l-2 border-dashed border-rose-400/90"
                        style={{ left: slitLeftX }}
                      />
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 border-l-2 border-dashed border-rose-400/90"
                        style={{ left: slitRightX }}
                      />
                      <div
                        className="absolute border-2 border-dashed border-sky-300 outline outline-slate-900/50"
                        style={{ left: boxLeft, top: boxTop, width: boxW, height: boxH }}
                      >
                        <span
                          data-resize="true"
                          className="pointer-events-auto absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize"
                        >
                          ↘
                        </span>
                      </div>
                    </>
                  );
                })() : arrangingRoller ? (() => {
                  const activePreset = ROLLER_PRESETS.find((p) => p.id === rollerPreset) || ROLLER_PRESETS[0];
                  const boxW = (imageWidth * rollerScalePct) / 100;
                  const boxH = Math.round(boxW * (2000 / 666));
                  const boxLeft = imageStyle.left + imageWidth / 2 + rollerOffsetXPx - boxW / 2;
                  const boxTop = imageStyle.top + (rollerLocalY - rollerLineOffsetYPx) - (activePreset.anchorPct / 100) * boxH + rollerOffsetYPx;
                  return (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        transform: `rotate(${rollerAngleDeg}deg)`,
                        transformOrigin: `${imageStyle.left + imageWidth / 2}px ${imageStyle.top + imageHeight / 2}px`,
                      }}
                    >
                      <div
                        className="absolute border-2 border-dashed border-sky-300 outline outline-slate-900/50"
                        style={{ left: boxLeft, top: boxTop, width: boxW, height: boxH }}
                      >
                        <span
                          data-resize="true"
                          className="pointer-events-auto absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize"
                        >
                          ↘
                        </span>
                      </div>
                      <div
                        data-roller-line="true"
                        title="Kéo lên / xuống để chỉnh riêng vị trí đường lộ ảnh"
                        className="pointer-events-auto absolute z-40 py-2 -translate-y-1/2 cursor-ns-resize"
                        style={{
                          left: imageStyle.left - 36,
                          width: imageWidth + 72,
                          top: imageStyle.top + rollerLocalY,
                        }}
                      >
                        <div className="border-t-2 border-dashed border-amber-400 relative">
                          <span className="absolute right-0 -top-6 px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold whitespace-nowrap shadow">
                            ↕ Đường lộ ảnh
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })() : (
                  <div className="absolute border-2 border-dashed border-sky-300 outline outline-slate-900/50"
                    style={editBlue ? blueStyle : imageStyle}>
                    <span data-resize="true" className="absolute right-0 bottom-0 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize">↘</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {!arranging && !is916Mode && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => { stopTake(); setEditing(true); }}
              title="Chọn thành phần để di chuyển & tăng giảm kích thước"
              className="md:hidden absolute top-2.5 right-2.5 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 text-amber-300 border border-amber-400/40 shadow-lg text-xs font-bold cursor-pointer backdrop-blur-md"
            >
              <Move size={13} /> Chọn & Chỉnh
            </button>
          )}

          {arranging && (() => {
            const sizeConfig = arrangingTopAll
              ? {
                  label: 'Cả cụm',
                  onMinus: () => scaleAllTopItems(0.95),
                  onPlus: () => scaleAllTopItems(1.05),
                }
              : arrangingTop && activeItem
                ? {
                    label: `${Math.round(activeItem.size)}%`,
                    value: activeItem.size,
                    min: 10,
                    max: 300,
                    onChange: (val) => updateItem(selected, { size: clamp(Math.round(val), 10, 300) }),
                    onMinus: () => updateItem(selected, { size: clamp(Math.round(activeItem.size - 5), 10, 300) }),
                    onPlus: () => updateItem(selected, { size: clamp(Math.round(activeItem.size + 5), 10, 300) }),
                  }
                : arrangingRods
                  ? {
                      label: `${Math.round(rodSizePct)}%`,
                      value: rodSizePct,
                      min: 10,
                      max: 200,
                      onChange: (val) => setRodSizePct(clamp(Math.round(val), 10, 200)),
                      onMinus: () => setRodSizePct((v) => clamp(Math.round(v - 5), 10, 200)),
                      onPlus: () => setRodSizePct((v) => clamp(Math.round(v + 5), 10, 200)),
                    }
                  : arrangingRoller
                    ? {
                        label: `${Math.round(rollerScalePct)}%`,
                        value: rollerScalePct,
                        min: 50,
                        max: 200,
                        onChange: (val) => setRollerScalePct(clamp(Math.round(val), 50, 200)),
                        onMinus: () => setRollerScalePct((v) => clamp(Math.round(v - 5), 50, 200)),
                        onPlus: () => setRollerScalePct((v) => clamp(Math.round(v + 5), 50, 200)),
                      }
                    : editBlue
                      ? {
                          label: `${Math.round(blue.width)}×${Math.round(blue.height)}`,
                          onMinus: () => scaleBluePanel(0.95),
                          onPlus: () => scaleBluePanel(1.05),
                        }
                      : {
                          label: `${Math.round(imageWidthPct)}%`,
                          value: imageWidthPct,
                          min: 10,
                          max: 150,
                          onChange: (val) => setImageWidthPct(clamp(Math.round(val), 10, 150)),
                          onMinus: () => setImageWidthPct((v) => clamp(Math.round(v - 5), 10, 150)),
                          onPlus: () => setImageWidthPct((v) => clamp(Math.round(v + 5), 10, 150)),
                        };

            return (
              <>
                <div className="hidden md:flex absolute bottom-3 z-50 items-center gap-3 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs">
                  <span>Kéo {arrangingTop ? 'ảnh hoặc emoji' : arrangingRoller ? 'con lăn' : arrangingRods ? 'hai que' : editBlue ? 'nền' : 'ảnh'} để di chuyển · Kéo góc để đổi cỡ</span>
                  <button type="button" onClick={() => setEditing(false)} className="px-3 py-2 rounded-lg bg-sky-600 font-bold cursor-pointer">Xong</button>
                </div>

                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`flex md:hidden absolute ${mobileArrangePos === 'top' ? 'top-2' : 'bottom-2'} left-2 right-2 z-50 flex-col gap-2 p-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/90 text-white text-xs shadow-2xl backdrop-blur-md`}
                >
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => { setEditBlue(false); setEditing(true); }}
                      className={`px-2.5 py-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer shrink-0 ${editing === true && !editBlue ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                    >
                      Ảnh
                    </button>
                    {enableBluePanel && (
                      <button
                        type="button"
                        onClick={() => { setEditBlue(true); setEditing(true); }}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer shrink-0 ${editing === true && editBlue ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                      >
                        Nền
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditing(revealMode === 'roller' ? 'roller' : 'rods')}
                      className={`px-2.5 py-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer shrink-0 ${(arrangingRods || arrangingRoller) ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                    >
                      {revealMode === 'roller' ? 'Con lăn' : '2 Que'}
                    </button>
                    {showChoices && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditing('choices_all')}
                          className={`px-2.5 py-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer shrink-0 ${arrangingTopAll ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                        >
                          Cả cụm
                        </button>
                        {TOP_ITEMS.map((item, i) => topItems[i]?.visible && (
                          <button
                            key={item.name}
                            type="button"
                            onClick={() => { setSelected(i); setEditing('choices'); }}
                            className={`px-2.5 py-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer shrink-0 ${editing === 'choices' && selected === i ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                          >
                            {topItems[i]?.icon || item.icon} {item.name}
                          </button>
                        ))}
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={sizeConfig.onMinus}
                      title="Giảm kích thước"
                      className="w-8 h-8 rounded-lg bg-slate-800 active:bg-slate-700 border border-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Minus size={14} />
                    </button>
                    {typeof sizeConfig.value === 'number' ? (
                      <>
                        <input
                          type="range"
                          min={sizeConfig.min}
                          max={sizeConfig.max}
                          value={Math.round(sizeConfig.value)}
                          onChange={(e) => sizeConfig.onChange(Number(e.target.value))}
                          className="flex-1 min-w-0 accent-sky-400 cursor-pointer"
                        />
                        <span className="text-[11px] font-bold text-sky-300 tabular-nums w-11 text-right shrink-0">
                          {sizeConfig.label}
                        </span>
                      </>
                    ) : (
                      <span className="flex-1 text-center text-[11px] font-semibold text-slate-300 tabular-nums">
                        Cỡ: {sizeConfig.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={sizeConfig.onPlus}
                      title="Tăng kích thước"
                      className="w-8 h-8 rounded-lg bg-slate-800 active:bg-slate-700 border border-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileArrangePos((p) => (p === 'bottom' ? 'top' : 'bottom'))}
                      title={mobileArrangePos === 'bottom' ? 'Đưa thanh lên trên' : 'Đưa thanh xuống dưới'}
                      className="w-8 h-8 rounded-lg bg-slate-800 active:bg-slate-700 border border-slate-700 text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      {mobileArrangePos === 'bottom' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 font-bold cursor-pointer shrink-0"
                    >
                      Xong
                    </button>
                  </div>
                </div>
              </>
            );
          })()}
          {/* Floating Stage Controls */}
          {!arranging && !is916Mode && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 whitespace-nowrap bg-slate-900/85 backdrop-blur-md px-2 py-1.5 rounded-full border border-white/15 shadow-xl"
            >
              <button
                type="button"
                onClick={toggleTake}
                title="Nhứ liên tục hoặc dừng (P)"
                className="px-2 py-1 rounded-full bg-sky-600 text-white text-[11px] font-bold cursor-pointer"
              >
                {motion ? 'Dừng' : 'Nhứ (P)'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                title="Khép 2 que về giữa (R)"
              >
                <RotateCcw size={12} /> {revealMode === 'roller' ? 'Lăn lên' : 'Khép lại'}
              </button>
              <span className="text-[11px] font-bold text-sky-300 tabular-nums w-10 text-center">
                {currentOpenPct}%
              </span>
              <button
                type="button"
                onClick={openAndReturn}
                title="Tách hết rồi khép lại (Phím cách hoặc T)"
                className="px-3 py-1 rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white text-[11px] font-bold cursor-pointer shadow"
              >
                Tách hết (Phím cách)
              </button>
              <button
                type="button"
                onClick={() => setIs916Mode(true)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Khởi chạy để quay video"
              >
                <Maximize2 size={13} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT SIDEBAR (SECTION 2) */}
      {!is916Mode && (
        <aside
          className={`${mobileTab === 'settings' ? 'flex' : 'hidden md:flex'
            } w-full md:w-[355px] flex-1 md:flex-none min-h-0 bg-slate-900/95 border-l border-slate-800 flex-col overflow-y-auto p-3.5 gap-3 shrink-0 custom-scrollbar`}
        >
          {/* SECTION 2: RODS & BEHAVIOR */}
          <div
            className={`block bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0`}
          >
            <button
              type="button"
              onClick={() => setActiveSection(activeSection === 'rods' ? null : 'rods')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Sliders size={15} className="text-amber-400" /> 2. Tùy Chỉnh 2 Que & Hiệu Ứng
              </span>
              <span className="text-xs text-slate-400">{activeSection === 'rods' ? '▲' : '▼'}</span>
            </button>

            {true && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-3 text-xs">
                {/* Chọn kiểu tách: 2 Que Tách Ngang | Con Lăn Dọc */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-col gap-1 rounded-xl bg-slate-800/70 border border-slate-700/80 p-2">
                    <span className="text-[11px] font-bold text-slate-200">📱 Chế độ iPad / Mobile (Chỉ que, tự nhứ)</span>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        { id: 'auto', label: 'Tự động' },
                        { id: 'on', label: 'Luôn bật' },
                        { id: 'off', label: 'Tắt' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setIpadModePref(opt.id)}
                          className={`py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            ipadModePref === opt.id
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                              : 'bg-slate-900/70 border-slate-700 text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">Kiểu tách ảnh</span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/80 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        stopTake();
                        setRevealMode('rods');
                      }}
                      className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${revealMode === 'rods'
                        ? 'bg-amber-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:bg-slate-800'
                        }`}
                    >
                      🥢 2 Que Tách Ngang
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopTake();
                        setRevealMode('roller');
                        setRollerPct(0);
                      }}
                      className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${revealMode === 'roller'
                        ? 'bg-sky-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:bg-slate-800'
                        }`}
                    >
                      🗞️ Con Lăn Dọc
                    </button>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Hiển thị bàn tay"
                    aria-checked={showHands}
                    onClick={toggleHands}
                    className="w-full flex items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-2.5 text-left hover:border-slate-500 cursor-pointer"
                  >
                    <Hand size={17} className={showHands ? 'text-amber-300' : 'text-slate-400'} />
                    <span className="flex-1">
                      <span className="block font-semibold text-slate-100">Hiển thị bàn tay</span>
                      <span className="block mt-0.5 text-[11px] text-slate-400">Cả que và con lăn</span>
                    </span>
                    <span className="text-[11px] text-slate-300">{showHands ? 'Bật' : 'Tắt'}</span>
                    <span className={`w-10 h-6 rounded-full p-1 transition-colors ${showHands ? 'bg-amber-500' : 'bg-slate-600'}`}>
                      <span className={`block size-4 rounded-full bg-white transition-transform ${showHands ? 'translate-x-4' : ''}`} />
                    </span>
                  </button>
                  {revealMode === 'rods' && customRodImage && (
                    <p className="mt-1.5 text-[11px] text-slate-400">Ảnh que tải lên được giữ nguyên. Chọn mẫu có sẵn để bật hoặc tắt bàn tay.</p>
                  )}
                </div>

                {revealMode === 'roller' ? (
                  <div className="flex flex-col gap-3 min-w-0 border-t border-slate-700 pt-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-400">Mẫu con lăn ({ROLLER_PRESETS.length})</span>
                      <div className="grid grid-cols-4 gap-1.5 max-h-60 overflow-y-auto pr-1">
                        {ROLLER_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setRollerPreset(p.id)}
                            aria-label={p.id}
                            className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer transition-all bg-slate-800/80 ${rollerPreset === p.id
                              ? 'border-sky-400 ring-2 ring-sky-400/40 bg-sky-500/15'
                              : 'border-slate-700 hover:border-slate-500'
                              }`}
                          >
                            <img src={presetSrc(p, showHands)} alt="" className="absolute inset-x-0 top-0 w-full h-[175%] object-contain object-top" loading="lazy" />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <strong>Chỉnh con lăn</strong>
                      <button
                        type="button"
                        className="text-sky-300 hover:underline cursor-pointer"
                        onClick={() => {
                          setRollerScalePct(112);
                          setRollerOffsetXPx(0);
                          setRollerOffsetYPx(0);
                          setRollerLineOffsetYPx(0);
                          setRollerAngleDeg(0);
                          setRollerTeaseMaxPct(8);
                          setOpenDurationMs(200);
                          setCloseDurationMs(180);
                        }}
                      >
                        Đặt lại
                      </button>
                    </div>
                    <RodControl label="Cỡ con lăn" value={rollerScalePct} min={50} span={100} unit="%" onChange={(v) => setRollerScalePct(Math.max(50, Math.min(200, v)))} />
                    <RodControl label="Vị trí ngang (X)" value={rollerOffsetXPx} span={150} onChange={(v) => setRollerOffsetXPx(clamp(v, -270, 270))} />
                    <RodControl label="Vị trí dọc (Y)" value={rollerOffsetYPx} span={150} onChange={(v) => setRollerOffsetYPx(clamp(v, -400, 400))} />
                    <RodControl label="Đường lộ ảnh (Y)" value={rollerLineOffsetYPx} span={120} onChange={(v) => setRollerLineOffsetYPx(clamp(v, -200, 200))} />
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-400">Hướng lăn nhanh</span>
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { deg: 0, label: '0° ↓' },
                          { deg: -90, label: '-90° →' },
                          { deg: 90, label: '90° ←' },
                          { deg: 180, label: '180° ↑' },
                        ].map((opt) => (
                          <button
                            key={opt.deg}
                            type="button"
                            onClick={() => setRollerAngleDeg(opt.deg)}
                            className={`py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${rollerAngleDeg === opt.deg
                              ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                              : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                              }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <RodControl label="Xoay hướng lăn" value={rollerAngleDeg} min={-180} span={90} unit="°" onChange={(v) => setRollerAngleDeg(clamp(v, -180, 180))} />
                    <button
                      type="button"
                      onClick={() => {
                        stopTake();
                        setEditing(editing === 'roller' ? false : 'roller');
                        setMobileTab('stage');
                      }}
                      className={`w-full rounded-lg py-2 px-2.5 text-xs font-bold cursor-pointer transition-colors ${arrangingRoller
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-sky-500/15 text-sky-200 hover:bg-sky-500/30 border border-sky-500/30'
                        }`}
                    >
                      {arrangingRoller ? '✓ Xong chỉnh con lăn' : '✋ Kéo vị trí & cỡ con lăn'}
                    </button>
                    <RodControl label="Nhứ tối đa ở trên" value={rollerTeaseMaxPct} min={1} span={25} unit="%" onChange={(v) => setRollerTeaseMaxPct(Math.max(1, Math.min(40, v)))} />
                    <RodControl
                      label="Tốc độ lăn xuống"
                      value={openDurationMs}
                      min={50}
                      span={400}
                      unit="ms"
                      onChange={(v) => setOpenDurationMs(Math.max(50, v))}
                    />
                    <RodControl
                      label="Tốc độ lăn lên"
                      value={closeDurationMs}
                      min={50}
                      span={400}
                      unit="ms"
                      onChange={(v) => setCloseDurationMs(Math.max(50, v))}
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-400">
                        Mẫu que ({ROD_PRESETS.length})
                      </span>
                      <div className="grid grid-cols-4 gap-1.5 max-h-64 overflow-y-auto pr-1">
                          {ROD_PRESETS.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setRodPreset(p.id);
                                setCustomRodImage(null);
                                removeLocalImage(STORAGE_ROD_IMG_KEY);
                              }}
                              aria-label={p.id}
                              className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer transition-all bg-slate-800/80 ${!customRodImage && rodPreset === p.id
                                ? 'border-amber-400 ring-2 ring-amber-400/40 bg-amber-500/15'
                                : 'border-slate-700 hover:border-slate-500'
                                }`}
                            >
                              {p.src && (
                                <img
                                  src={presetSrc(p, showHands)}
                                  alt=""
                                  className={`absolute inset-x-0 top-0 w-full object-contain object-top ${p.id === 'tay-that-cam-gay' ? 'h-full' : 'h-[135%]'}`}
                                  loading="lazy"
                                />
                              )}
                            </button>
                          ))}
                      </div>

                      <label
                        {...makeImageDropProps('rod', handleUploadRod)}
                        className={`mt-0.5 py-1.5 px-2.5 rounded-xl border border-dashed text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${dragUploadZone === 'rod'
                          ? 'bg-sky-500/20 border-sky-400 ring-1 ring-sky-400/50'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-600'
                          }`}
                      >
                        <Upload size={12} /> Tải ảnh que riêng (tự lật đối xứng 2 bên)
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            handleUploadRod(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex flex-col gap-3 min-w-0 border-t border-slate-700 pt-3">
                      <div className="flex items-center justify-between">
                        <strong>Chỉnh hai que</strong>
                        <button type="button" className="text-sky-300 hover:underline cursor-pointer" onClick={() => {
                          setRodSizePct(87);
                          setRodOffsetYPx(26);
                          setRodSlitOffsetPx(0);
                          setMinGapPx(6);
                          setMaxGapPx(20);
                          setOpenDurationMs(200);
                          setCloseDurationMs(180);
                        }}>Đặt lại</button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          stopTake();
                          setEditing(editing === 'rods' ? false : 'rods');
                          setMobileTab('stage');
                        }}
                        className={`w-full rounded-lg py-2 px-2.5 text-xs font-bold cursor-pointer transition-colors ${arrangingRods
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-sky-500/15 text-sky-200 hover:bg-sky-500/30 border border-sky-500/30'
                          }`}
                      >
                        {arrangingRods ? '✓ Xong chỉnh hai que' : '✋ Kéo vị trí & cỡ hai que'}
                      </button>
                      <p className="text-[11px] text-slate-400">Nhập số hoặc kéo nhiều lần để chỉnh tiếp. Giữ Shift khi bấm − / + để đổi 10 đơn vị.</p>
                      <RodControl label="Kích thước que" value={rodSizePct} min={1} span={50} unit="%" onChange={setRodSizePct} />
                      <RodControl label="Lên / xuống" value={rodOffsetYPx} span={180} onChange={setRodOffsetYPx} />
                      <RodControl label="Lệch đường hở" value={rodSlitOffsetPx} span={120} onChange={setRodSlitOffsetPx} />
                      <RodControl
                        label="Khe tối thiểu"
                        value={minGapPx}
                        min={-200}
                        span={50}
                        onChange={(v) => {
                          setMinGapPx(v);
                          if (v > maxGapPx) setMaxGapPx(v);
                        }}
                      />
                      <RodControl
                        label="Khe tối đa"
                        value={maxGapPx}
                        min={-200}
                        span={200}
                        onChange={(v) => {
                          setMaxGapPx(v);
                          if (v < minGapPx) setMinGapPx(v);
                        }}
                      />
                      <RodControl
                        label="Tốc độ tách hết"
                        value={openDurationMs}
                        min={50}
                        span={400}
                        unit="ms"
                        onChange={(v) => setOpenDurationMs(Math.max(50, v))}
                      />
                      <RodControl
                        label="Tốc độ khép lại"
                        value={closeDurationMs}
                        min={50}
                        span={400}
                        unit="ms"
                        onChange={(v) => setCloseDurationMs(Math.max(50, v))}
                      />
                    </div>
                  </>
                )}

                <div className={`grid ${revealMode === 'roller' ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
                  {revealMode === 'rods' && (
                    <button
                      type="button"
                      onClick={() => setSyncSymmetric((v) => !v)}
                      className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${syncSymmetric
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}
                    >
                      {syncSymmetric ? <Lock size={13} /> : <Unlock size={13} />}
                      {syncSymmetric ? 'Tách đối xứng 2 bên' : 'Kéo từng que'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setGlowEnabled((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${glowEnabled
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                  >
                    <Sparkles size={13} /> {revealMode === 'roller' ? 'Ánh sáng con lăn' : 'Ánh sáng khe'}
                  </button>
                </div>

                {glowEnabled && (
                  <div className="flex items-center justify-between bg-slate-800/50 border border-slate-700/70 rounded-xl px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold text-slate-300">Màu viền sáng khe giữa</span>
                    <input
                      type="color"
                      value={glowColor}
                      onChange={(e) => setGlowColor(e.target.value)}
                      className="w-7 h-6 rounded bg-transparent border border-slate-600 cursor-pointer"
                    />
                  </div>
                )}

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
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
