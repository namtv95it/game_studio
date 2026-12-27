import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Upload, RotateCcw, Shuffle, Play, Sliders, Image as ImageIcon,
  Volume2, VolumeX, Check, X as XIcon, Cable, ChevronUp, ChevronDown, Gift, AlertTriangle
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import { drawGrip } from './skeletonPlay';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';
import darkTexture from '../assets/dual-bar/nen-den-van-doc.webp';
import heroImg from '../assets/hero.png';
import applePencilCursor from '../assets/apple-pencil-cursor.png';
import {
  MARIO_AUDIO_BY_ID,
  MARIO_BGM_TRACKS,
  DEFAULT_MARIO_BGM_ID,
  MARIO_LEVEL_CLEAR_URL,
  MARIO_GAME_OVER_URL,
  MARIO_HURRY_OVERWORLD_ID,
  MARIO_HURRY_UNDERGROUND_ID,
  playMarioClip,
  playMarioLevelUpSound,
  playMarioHealSound,
  playMarioLoseLevelSound,
  playMarioLoseHeartSound,
  playMarioBossBattleSound,
  playMarioIntroItemsSound,
  playMarioIntroRescueSound,
  playMarioIntroBossSound,
  playMarioDialogueBlip,
} from '../utils/superMarioAudio';
const mazeRescueModules = import.meta.glob('../assets/maze-rescue/*.{webp,png,jpg,jpeg}', { eager: true, import: 'default' });
const mazeRescueByName = Object.fromEntries(
  Object.entries(mazeRescueModules).map(([fp, url]) => [fp.split('/').pop().replace(/\.[^.]+$/, ''), url])
);

const mrHeroBase = mazeRescueByName['baseCharImg'] || heroImg;
const mrHeroMini = mazeRescueByName['miniCharImg_lv0'] || null;
const mrHeroDefeated = mazeRescueByName['defeatedCharImg'] || null;
const mrRescueBunny = mazeRescueByName['rescueTargetImg'] || null;
const mrBossOgre = mazeRescueByName['bossImg_ogre'] || null;
const mrOutcomeWin = mazeRescueByName['winImg'] || null;
const mrOutcomeLose = mazeRescueByName['loseImg'] || null;
const mrYouWinBanner = mazeRescueByName['YouWin'] || null;
const mrYouLoseBanner = mazeRescueByName['YouLose'] || null;

const DEFAULT_RESCUE_ITEMS = [
  { id: 'mr_trap_1', label: 'Bẫy trừ máu', kind: 'penalty', trapEffect: 'hp' },
  { id: 'mr_trap_2', label: 'Bẫy trừ Lv', kind: 'penalty', trapEffect: 'lv' },
  { id: 'mr_boss_1', label: 'Quái vật', kind: 'boss', requiredLv: 3 },
  { id: 'mr_boss_2', label: 'Rồng đỏ', kind: 'boss', requiredLv: 5 },
  { id: 'mr_reward_1', label: 'Tăng Lv', kind: 'reward', rewardEffect: 'lv' },
  { id: 'mr_reward_2', label: 'Hồi máu', kind: 'reward', rewardEffect: 'hp' },
];

const DEFAULT_RESCUE_ITEM_IMGS = Object.fromEntries(
  [
    ['mr_trap_1', mazeRescueByName['trap_healthDown']],
    ['mr_trap_2', mazeRescueByName['trap_levelDown']],
    ['mr_boss_1', mazeRescueByName['bossImg_ogre']],
    ['mr_boss_2', mazeRescueByName['bossImg_dragon']],
    ['mr_reward_1', mazeRescueByName['reward_levelUp']],
    ['mr_reward_2', mazeRescueByName['reward_healthUp']],
  ].filter(([, url]) => Boolean(url))
);

const DEFAULT_RESCUE_LV_IMGS = Object.fromEntries(
  [
    ['lv1', mazeRescueByName['lvCharSlots_lv1_woodenSword']],
    ['lv2', mazeRescueByName['lvCharSlots_lv2_silverKnight']],
    ['lv3', mazeRescueByName['lvCharSlots_lv3_goldenKnight']],
    ['lv4', mazeRescueByName['lvCharSlots_lv4_iceKnight']],
    ['lv5', mazeRescueByName['lvCharSlots_lv5_phoenixKnight']],
  ].filter(([, url]) => Boolean(url))
);

const MAZE_RESCUE_PRESETS = Object.entries(mazeRescueByName)
  .map(([id, url]) => ({ id, url, label: id }))
  .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' }));

const RESCUE_TRAP_PRESETS = ['trap_healthDown', 'trap_levelDown'].map((k) => mazeRescueByName[k]).filter(Boolean);
const RESCUE_BOSS_PRESETS = ['bossImg_ogre', 'bossImg_dragon'].map((k) => mazeRescueByName[k]).filter(Boolean);
const RESCUE_REWARD_PRESETS = ['reward_levelUp', 'reward_healthUp'].map((k) => mazeRescueByName[k]).filter(Boolean);
const DEFAULT_SUBTYPE_PRESET_IDS = {
  trap_hp: 'trap_healthDown',
  trap_lv: 'trap_levelDown',
  reward_lv: 'reward_levelUp',
  reward_hp: 'reward_healthUp',
};

const DEFAULT_SUBTYPE_IMGS = {
  trap_hp: mazeRescueByName['trap_healthDown'] || null,
  trap_lv: mazeRescueByName['trap_levelDown'] || null,
  reward_lv: mazeRescueByName['reward_levelUp'] || null,
  reward_hp: mazeRescueByName['reward_healthUp'] || null,
};

const RESCUE_LV_PRESETS = [
  'lvCharSlots_lv1_woodenSword',
  'lvCharSlots_lv2_silverKnight',
  'lvCharSlots_lv3_goldenKnight',
  'lvCharSlots_lv4_iceKnight',
  'lvCharSlots_lv5_phoenixKnight',
].map((k) => mazeRescueByName[k]).filter(Boolean);
import correctSoundUrl from '../assets/sound/pivot-correct.mp3';
import incorrectSoundUrl from '../assets/sound/pivot-incorrect.mp3';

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

function generateMazeData({ left, top, width, height, cols, rows, entrySide, itemCount, seed, connectSideToMain = false, singleWideFrontGate = false, mazeStyle = 'side_gate' }) {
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

  // Long isolated side-entrance corridor for the last item / hostage (+ boss guard cell right before it)
  let sideTargetCell = null;
  let sideGuardCell = null;
  let sidePocket = [];
  if (mazeStyle === 'side_gate' && itemCount >= 2 && cols >= 4 && rows >= 4) {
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
      if (!connectSideToMain) grid[gateR][gateC].right = false;
    } else if (sideDir === 'left') {
      gateR = entrySide === 'top' ? Math.max(1, rows - 2) : Math.min(rows - 2, 1);
      gateC = 0;
      if (!connectSideToMain) grid[gateR][gateC].left = false;
    } else if (sideDir === 'top') {
      gateR = 0;
      gateC = entrySide === 'left' ? cols - 1 : entrySide === 'right' ? 0 : Math.floor(cols / 2);
      if (!connectSideToMain) grid[gateR][gateC].top = false;
    } else {
      gateR = rows - 1;
      gateC = entrySide === 'left' ? cols - 1 : entrySide === 'right' ? 0 : Math.floor(cols / 2);
      if (!connectSideToMain) grid[gateR][gateC].bottom = false;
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

    sidePocket = pocket;
    const lastCell = pocket[pocket.length - 1];
    sideTargetCell = { r: lastCell[0], c: lastCell[1] };
    if (pocket.length >= 2) {
      const guard = pocket[pocket.length - 2];
      sideGuardCell = { r: guard[0], c: guard[1] };
    }
  }

  let spiralGateIdx = 0;
  if (mazeStyle === 'spiral_multi') {
    // Diagonal opposite: entrance at one corner (e.g. bottom-right), goal at opposite corner (top-left) and vice versa
    const diagA = rng() < 0.5;
    let cornerR = 0;
    let cornerC = 0;
    if (entrySide === 'bottom') {
      spiralGateIdx = diagA ? cols - 1 : 0;
      cornerR = 0;
      cornerC = diagA ? 0 : cols - 1;
    } else if (entrySide === 'top') {
      spiralGateIdx = diagA ? cols - 1 : 0;
      cornerR = rows - 1;
      cornerC = diagA ? 0 : cols - 1;
    } else if (entrySide === 'left') {
      spiralGateIdx = diagA ? rows - 1 : 0;
      cornerR = diagA ? 0 : rows - 1;
      cornerC = cols - 1;
    } else {
      spiralGateIdx = diagA ? rows - 1 : 0;
      cornerR = diagA ? 0 : rows - 1;
      cornerC = 0;
    }
    sideTargetCell = { r: cornerR, c: cornerC };
    const guardR = cornerR;
    const guardC = cols >= 2 ? (cornerC === 0 ? 1 : cornerC - 1) : cornerC;
    sideGuardCell = { r: guardR, c: guardC };

    // Seal corner goal so the ONLY way into it is through the Boss guard cell
    grid[cornerR][cornerC].visited = true;
    grid[cornerR][cornerC].isSide = true;
    openWallBetween(cornerR, cornerC, guardR, guardC);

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

    // Add strategic loop openings (~14% of walls) outside the sealed goal corner so multiple routes lead up to the Boss guard cell
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (grid[r][c].isSide) continue;
      if (sideGuardCell && r === sideGuardCell.r && c === sideGuardCell.c) continue;
        if (r + 1 < rows && !grid[r + 1][c].isSide && grid[r][c].bottom && rng() < 0.14) openWallBetween(r, c, r + 1, c);
        if (c + 1 < cols && !grid[r][c + 1].isSide && grid[r][c].right && rng() < 0.14) openWallBetween(r, c, r, c + 1);
      }
    }
  } else {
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

    // In Boss mode, connect the dead-end corridor's entry to the main maze so the mini character can walk in from the bottom entrance while keeping Rescue in a dead-end behind Boss
    if (connectSideToMain && sidePocket.length >= 2) {
      let connected = false;
      for (let i = 0; i < sidePocket.length - 1 && !connected; i += 1) {
        const [pr, pc] = sidePocket[i];
        const mainAdj = [
          [pr - 1, pc],
          [pr + 1, pc],
          [pr, pc - 1],
          [pr, pc + 1],
        ].filter(([nr, nc]) => nr >= 0 && nr < rows && nc >= 0 && nc < cols && !grid[nr][nc].isSide);
        if (mainAdj.length > 0) {
          const [nr, nc] = mainAdj[Math.floor(rng() * mainAdj.length)];
          openWallBetween(pr, pc, nr, nc);
          connected = true;
        }
      }
    }
  }

  const span = entrySide === 'top' || entrySide === 'bottom' ? cols : rows;
  if (mazeStyle === 'spiral_multi' || singleWideFrontGate) {
    const idx = mazeStyle === 'spiral_multi' ? spiralGateIdx : Math.floor(span / 2);
    if (entrySide === 'bottom' && !grid[rows - 1][idx].isSide) grid[rows - 1][idx].bottom = false;
    else if (entrySide === 'top' && !grid[0][idx].isSide) grid[0][idx].top = false;
    else if (entrySide === 'left' && !grid[idx][0].isSide) grid[idx][0].left = false;
    else if (entrySide === 'right' && !grid[idx][cols - 1].isSide) grid[idx][cols - 1].right = false;
  } else {
    const gateCount = Math.max(2, Math.min(3, Math.floor(span / 2)));
    for (let g = 0; g < gateCount; g += 1) {
      const idx = Math.min(span - 1, Math.floor(((g + 0.5) * span) / gateCount));
      if (entrySide === 'bottom' && !grid[rows - 1][idx].isSide) grid[rows - 1][idx].bottom = false;
      else if (entrySide === 'top' && !grid[0][idx].isSide) grid[0][idx].top = false;
      else if (entrySide === 'left' && !grid[idx][0].isSide) grid[idx][0].left = false;
      else if (entrySide === 'right' && !grid[idx][cols - 1].isSide) grid[idx][cols - 1].right = false;
    }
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
      const keepNarrowStub = cell.isSide || !singleWideFrontGate;
      if (r === 0) {
        if (cell.top) wallSegments.push({ x1: x0, y1: y0, x2: x1, y2: y0 });
        else if (keepNarrowStub) pushNarrowGateH(x0, x1, y0);
      }
      if (c === 0) {
        if (cell.left) wallSegments.push({ x1: x0, y1: y0, x2: x0, y2: y1 });
        else if (keepNarrowStub) pushNarrowGateV(x0, y0, y1);
      }
      if (cell.bottom) wallSegments.push({ x1: x0, y1: y1, x2: x1, y2: y1 });
      else if (r === rows - 1 && keepNarrowStub) pushNarrowGateH(x0, x1, y1);

      if (cell.right) wallSegments.push({ x1: x1, y1: y0, x2: x1, y2: y1 });
      else if (c === cols - 1 && keepNarrowStub) pushNarrowGateV(x1, y0, y1);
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

  const bossCell = sideGuardCell
    ? {
        r: sideGuardCell.r,
        c: sideGuardCell.c,
        cx: left + (sideGuardCell.c + 0.5) * cellW,
        cy: top + (sideGuardCell.r + 0.5) * cellH,
      }
    : null;

  let entrancePoint = { x: left + width / 2, y: top + height + 10 };
  if (mazeStyle === 'spiral_multi' || singleWideFrontGate) {
    const idx = mazeStyle === 'spiral_multi' ? spiralGateIdx : Math.floor(span / 2);
    if (entrySide === 'bottom') entrancePoint = { x: left + (idx + 0.5) * cellW, y: top + height + 14 };
    else if (entrySide === 'top') entrancePoint = { x: left + (idx + 0.5) * cellW, y: top - 14 };
    else if (entrySide === 'left') entrancePoint = { x: left - 14, y: top + (idx + 0.5) * cellH };
    else entrancePoint = { x: left + width + 14, y: top + (idx + 0.5) * cellH };
  }

  return { left, top, width, height, cols, rows, cellW, cellH, wallSegments, itemCells, bossCell, entrancePoint };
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
  if (dist < 0.01) return { x: x0, y: y0, hit: false, trail: [] };
  const steps = Math.max(1, Math.ceil(dist / 2));
  const stepX = dx / steps;
  const stepY = dy / steps;
  let curX = x0;
  let curY = y0;
  let hit = false;
  const trail = [];
  for (let s = 1; s <= steps; s += 1) {
    const nx = curX + stepX;
    const ny = curY + stepY;
    if (!isStepBlocked(curX, curY, nx, ny, wallSegments, radius)) {
      curX = nx;
      curY = ny;
    } else {
      hit = true;
      if (Math.abs(stepX) > 0.05 && !isStepBlocked(curX, curY, nx, curY, wallSegments, radius)) {
        curX = nx;
      } else if (Math.abs(stepY) > 0.05 && !isStepBlocked(curX, curY, curX, ny, wallSegments, radius)) {
        curY = ny;
      }
    }
    const prev = trail[trail.length - 1];
    if (!prev || Math.hypot(curX - prev.x, curY - prev.y) >= 3) {
      trail.push({ x: curX, y: curY });
    }
  }
  return { x: curX, y: curY, hit, trail };
}

const DEFAULT_ITEMS = [
  { id: 'item_1', label: 'Item 1', kind: 'reward' },
  { id: 'item_2', label: 'Item 2', kind: 'reward' },
  { id: 'item_3', label: 'Item 3', kind: 'penalty' },
  { id: 'item_4', label: 'Item 4', kind: 'reward' },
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

async function playMarioDeathSound() {
  try {
    const ctx = getSharedAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') await ctx.resume();
    const now = ctx.currentTime;
    // Classic 8-bit Mario-style death jingle (B4 -> F5 hit, pause, descending arpeggio)
    const notes = [
      { f: 493.88, t: 0.0, d: 0.07 },
      { f: 698.46, t: 0.07, d: 0.09 },
      { f: 493.88, t: 0.24, d: 0.08 },
      { f: 698.46, t: 0.33, d: 0.09 },
      { f: 698.46, t: 0.43, d: 0.09 },
      { f: 698.46, t: 0.53, d: 0.09 },
      { f: 659.25, t: 0.63, d: 0.09 },
      { f: 587.33, t: 0.73, d: 0.09 },
      { f: 523.25, t: 0.83, d: 0.11 },
      { f: 392.0, t: 0.96, d: 0.09 },
      { f: 329.63, t: 1.07, d: 0.10 },
      { f: 261.63, t: 1.19, d: 0.28 },
    ];
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + t);
      gain.gain.setValueAtTime(0.001, now + t);
      gain.gain.exponentialRampToValueAtTime(0.18, now + t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + d);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + d + 0.02);
    });
  } catch {
    // Ignore audio errors
  }
}

export default function StringItemFetch({
  is916Mode,
  setIs916Mode,
  fixedMode = 'rescue',
  featureTitle = 'Nối Dây Biến Hình',
  featureSubtitle = 'Kéo dây tìm đường cứu nhân vật, né cạm bẫy (3 máu)',
  storageNamespace = 'string_item_fetch',
}) {
  const storageKeys = useMemo(
    () => ({
      meta: `${storageNamespace}_meta_v2`,
      baseChar: `${storageNamespace}_base_char`,
      miniChar: `${storageNamespace}_mini_char`,
      defeatedChar: `${storageNamespace}_defeated_char`,
      rescue: `${storageNamespace}_rescue_target`,
      boss: `${storageNamespace}_boss`,
      win: `${storageNamespace}_win`,
      lose: `${storageNamespace}_lose`,
      hand: `${storageNamespace}_hand_img`,
      itemImg: (id) => `${storageNamespace}_item_${id}`,
      resultChar: (id) => `${storageNamespace}_result_${id}`,
    }),
    [storageNamespace]
  );

  const initialMeta = (() => {
    try {
      const raw = localStorage.getItem(storageKeys.meta);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();

  const gameMode = fixedMode;

  // Base character, special assets & items
  const isRescueDefaults = gameMode === 'rescue';
  const [singlePresetIds, setSinglePresetIds] = useState(() => initialMeta.singlePresetIds ?? {});
  const [baseCharImg, setBaseCharImg] = useState(() => {
    const pid = initialMeta.singlePresetIds?.base_char;
    if (pid && mazeRescueByName[pid]) return mazeRescueByName[pid];
    return isRescueDefaults ? mrHeroBase : heroImg;
  });
  const [miniCharImg, setMiniCharImg] = useState(() => {
    const pid = initialMeta.singlePresetIds?.mini_char;
    if (pid && mazeRescueByName[pid]) return mazeRescueByName[pid];
    return isRescueDefaults ? mrHeroMini : null;
  });
  const [defeatedCharImg, setDefeatedCharImg] = useState(() => {
    const pid = initialMeta.singlePresetIds?.defeated_char;
    if (pid && mazeRescueByName[pid]) return mazeRescueByName[pid];
    return isRescueDefaults ? mrHeroDefeated : null;
  });
  const [rescueTargetImg, setRescueTargetImg] = useState(() => {
    const pid = initialMeta.singlePresetIds?.rescue_target;
    if (pid && mazeRescueByName[pid]) return mazeRescueByName[pid];
    return isRescueDefaults ? mrRescueBunny : null;
  });
  const [bossImg, setBossImg] = useState(isRescueDefaults ? mrBossOgre : null);
  const [winImg, setWinImg] = useState(() => {
    const pid = initialMeta.singlePresetIds?.win_img;
    if (pid && mazeRescueByName[pid]) return mazeRescueByName[pid];
    return isRescueDefaults ? mrOutcomeWin : null;
  });
  const [loseImg, setLoseImg] = useState(isRescueDefaults ? mrOutcomeLose : null);
  const [baseCharSize, setBaseCharSize] = useState({ w: 600, h: 900 });
  const [items, setItems] = useState(() => {
    if (Array.isArray(initialMeta.items) && initialMeta.items.length >= 1) return initialMeta.items;
    return isRescueDefaults ? DEFAULT_RESCUE_ITEMS : DEFAULT_ITEMS;
  });
  const [itemImgUrls, setItemImgUrls] = useState(() => {
    if (!isRescueDefaults) return {};
    const out = { ...DEFAULT_RESCUE_ITEM_IMGS };
    const savedItemPresets = initialMeta.itemPresetIds ?? {};
    Object.entries(savedItemPresets).forEach(([id, pid]) => {
      if (pid && mazeRescueByName[pid]) out[id] = mazeRescueByName[pid];
    });
    return out;
  }); // { [id]: url }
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
  const [mazeStyle, setMazeStyle] = useState(initialMeta.mazeStyle ?? 'side_gate'); // 'normal' | 'side_gate' | 'spiral_multi'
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
  const [editingTarget, setEditingTarget] = useState(null); // null | 'char' | 'items' | 'blue' | 'custom' | 'maze' | 'hearts' | 'mini'
  const [selectedSlotId, setSelectedSlotId] = useState(null);
  const [stageArrangeMode, setStageArrangeMode] = useState(true);
  const [heartScalePct, setHeartScalePct] = useState(initialMeta.heartScalePct ?? 100);
  const [miniCharScalePct, setMiniCharScalePct] = useState(initialMeta.miniCharScalePct ?? 100);
  const [outcomePos, setOutcomePos] = useState(initialMeta.outcomePos ?? null);
  const [outcomeScalePct, setOutcomeScalePct] = useState(initialMeta.outcomeScalePct ?? 100);
  const [editBarPos, setEditBarPos] = useState(initialMeta.editBarPos ?? 'top');
  const [wireColor, setWireColor] = useState(initialMeta.wireColor ?? '#dc2626');
  const [wireWidth, setWireWidth] = useState(initialMeta.wireWidth ?? 3);
  const [pullDurationMs, setPullDurationMs] = useState(initialMeta.pullDurationMs ?? 420);
  const [pullSliderCenter, setPullSliderCenter] = useState(initialMeta.pullDurationMs ?? 420);
  const [pullInputText, setPullInputText] = useState(String(initialMeta.pullDurationMs ?? 420));
  const [soundEnabled, setSoundEnabled] = useState(initialMeta.soundEnabled ?? true);
  const [bgmEnabled, setBgmEnabled] = useState(initialMeta.bgmEnabled ?? true);
  const [bgmTrackId, setBgmTrackId] = useState(initialMeta.bgmTrackId ?? DEFAULT_MARIO_BGM_ID);
  const [bgmVolume, setBgmVolume] = useState(initialMeta.bgmVolume ?? 45);
  const [bgmPreviewing, setBgmPreviewing] = useState(false);
  const bgmAudioRef = useRef(null);
  const sfxAudioRef = useRef(null);
  const [correctFx, setCorrectFx] = useState(initialMeta.correctFx ?? { anim: true, icon: true, glow: true });
  const [wrongFx, setWrongFx] = useState(initialMeta.wrongFx ?? { anim: true, icon: true, glow: true });
  const [charPopState, setCharPopState] = useState(null); // null | 'reward' | 'penalty'

  // Hand / Tweezers / Finger settings
  const [handType, setHandType] = useState(initialMeta.handType ?? 'finger');
  const [handSize, setHandSize] = useState(initialMeta.handSize ?? 75);
  const [handTilt, setHandTilt] = useState(initialMeta.handTilt ?? 0);
  const [pencilCursorEnabled, setPencilCursorEnabled] = useState(initialMeta.pencilCursorEnabled ?? true);
  const [pencilSize, setPencilSize] = useState(initialMeta.pencilSize ?? 64);
  const [pencilAngle, setPencilAngle] = useState(initialMeta.pencilAngle ?? 0);
  const [previewPencilVisible, setPreviewPencilVisible] = useState(false);
  const pencilPreviewTimerRef = useRef(null);
  const triggerPencilPreview = useCallback(() => {
    setPreviewPencilVisible(true);
    if (pencilPreviewTimerRef.current) clearTimeout(pencilPreviewTimerRef.current);
    pencilPreviewTimerRef.current = setTimeout(() => {
      setPreviewPencilVisible(false);
    }, 3000);
  }, []);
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

  useEffect(() => {
    if (is916Mode) {
      setEditingTarget(null);
      setSelectedSlotId(null);
    }
  }, [is916Mode]);

  // Gameplay state
  const [collectedIds, setCollectedIds] = useState([]);
  const [useThreeHearts, setUseThreeHearts] = useState(initialMeta.useThreeHearts ?? true);
  const [hearts, setHearts] = useState((initialMeta.useThreeHearts ?? true) ? 3 : 1);
  const [showRescueTarget, setShowRescueTarget] = useState(initialMeta.showRescueTarget ?? true);
  const [dialogueEnabled, setDialogueEnabled] = useState(initialMeta.dialogueEnabled ?? true);
  const [dialogueLines, setDialogueLines] = useState(() => {
    if (Array.isArray(initialMeta.dialogueLines) && initialMeta.dialogueLines.length > 0) {
      return initialMeta.dialogueLines;
    }
    return [
      { id: 'dlg_1', speaker: 'rescue', text: initialMeta.rescueDialogue ?? 'Help me!' },
      { id: 'dlg_2', speaker: 'boss', text: initialMeta.bossDialogue ?? "You can't pass!" },
      { id: 'dlg_3', speaker: 'hero', text: initialMeta.heroDialogue ?? "Let's go!" },
    ];
  });
  const [dragDialogueIdx, setDragDialogueIdx] = useState(null);
  const [dialogueScalePct, setDialogueScalePct] = useState(initialMeta.dialogueScalePct ?? 100);
  const [dialogueOffsets, setDialogueOffsets] = useState(initialMeta.dialogueOffsets ?? {});
  const [dialogueTailBySpeaker, setDialogueTailBySpeaker] = useState(
    initialMeta.dialogueTailBySpeaker ?? { hero: 'center', boss: 'center', rescue: 'center' }
  );
  const [playerLv, setPlayerLv] = useState(0);
  const [lvCharSlots, setLvCharSlots] = useState(() => initialMeta.lvCharSlots ?? ['lv1', 'lv2', 'lv3', 'lv4', 'lv5']);
  const [lvCharPresetIds, setLvCharPresetIds] = useState(() => initialMeta.lvCharPresetIds ?? {});
  const [itemPresetIds, setItemPresetIds] = useState(() => initialMeta.itemPresetIds ?? {});
  const [lvCharUrls, setLvCharUrls] = useState(() => {
    if (gameMode !== 'rescue') return {};
    const out = { ...DEFAULT_RESCUE_LV_IMGS };
    const savedSlots = initialMeta.lvCharSlots ?? ['lv1', 'lv2', 'lv3', 'lv4', 'lv5'];
    const savedPresets = initialMeta.lvCharPresetIds ?? {};
    savedSlots.forEach((lvId, idx) => {
      const pid = savedPresets[lvId];
      if (pid && mazeRescueByName[pid]) out[lvId] = mazeRescueByName[pid];
      else if (!out[lvId] && RESCUE_LV_PRESETS[idx]) out[lvId] = RESCUE_LV_PRESETS[idx];
    });
    return out;
  });
  const [presetPickerTarget, setPresetPickerTarget] = useState(null); // null | { scope: 'item' | 'lv', id: string, top: number, left: number }
  const openPresetPicker = (e, scope, id) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const popW = 240;
    const popH = 260;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    const top = rect.bottom + 6 + popH > window.innerHeight ? Math.max(8, rect.top - popH - 6) : rect.bottom + 6;
    setPresetPickerTarget((cur) =>
      cur?.scope === scope && cur?.id === id ? null : { scope, id, top, left }
    );
  };
  const [syncSameTypeImages, setSyncSameTypeImages] = useState(initialMeta.syncSameTypeImages ?? true);
  const [heartPos, setHeartPos] = useState(initialMeta.heartPos ?? { x: 86, y: 30 });
  const [miniBossPos, setMiniBossPos] = useState(null); // null -> maze entrance in boss mode
  const [bossWalkAnim, setBossWalkAnim] = useState(null); // null | { x, y, wireSlice }
  const [shatterHeart, setShatterHeart] = useState(null); // null | { idx: number, progress: number }
  const shatterAnimRef = useRef(0);
  const [bossDefeated, setBossDefeated] = useState(false);
  const [gameOutcome, setGameOutcome] = useState(null); // null | 'win' | 'lose'
  const [battleAnim, setBattleAnim] = useState(null); // null | { x, y, progress }
  const [draggingWire, setDraggingWire] = useState(null); // { x, y, points }
  const [hoveredItemId, setHoveredItemId] = useState(null);
  const [draggingCustomId, setDraggingCustomId] = useState(null);
  const [pullAnim, setPullAnim] = useState(null); // { itemId, cx, cy, w, h, wireSlice }
  const [feedbackBadge, setFeedbackBadge] = useState(null); // { kind: 'correct' | 'wrong', x, y, key }
  const [cursorStage, setCursorStage] = useState(null);
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta.pcStageRotation ?? 0);
  const [isPortraitStage, setIsPortraitStage] = useState(true);
  const [mobileTab, setMobileTab] = useState('play');

  const stageWrapRef = useRef(null);
  const stageBoardRef = useRef(null);
  const handCanvasRef = useRef(null);
  const animRef = useRef(0);
  const introSoundTimersRef = useRef([]);
  const drawCancelRef = useRef(null);
  const [stageScale, setStageScale] = useState(1);

  // Load persisted images from IndexedDB
  useEffect(() => {
    let active = true;
    loadLocalImage(storageKeys.baseChar).then((url) => {
      if (active && url) setBaseCharImg(url);
    });
    loadLocalImage(storageKeys.miniChar).then((url) => {
      if (active && url) setMiniCharImg(url);
    });
    loadLocalImage(storageKeys.defeatedChar).then((url) => {
      if (active && url) setDefeatedCharImg(url);
    });
    loadLocalImage(storageKeys.rescue).then((url) => {
      if (active && url) setRescueTargetImg(url);
    });
    loadLocalImage(storageKeys.boss).then((url) => {
      if (active && url) setBossImg(url);
    });
    loadLocalImage(storageKeys.win).then((url) => {
      if (active && url) setWinImg(url);
    });
    loadLocalImage(storageKeys.lose).then((url) => {
      if (active && url) setLoseImg(url);
    });
    loadLocalImage(storageKeys.hand).then((url) => {
      if (active && url) setCustomHandUrl(url);
    });
    lvCharSlots.forEach((lvId) => {
      loadLocalImage(`${storageNamespace || 'string_item_fetch'}_lv_char_${lvId}`).then((url) => {
        if (active && url) setLvCharUrls((prev) => ({ ...prev, [lvId]: url }));
      });
    });
    items.forEach((it) => {
      loadLocalImage(storageKeys.itemImg(it.id)).then((url) => {
        if (active && url) setItemImgUrls((prev) => ({ ...prev, [it.id]: url }));
      });
      loadLocalImage(storageKeys.resultChar(it.id)).then((url) => {
        if (active && url) setResultCharUrls((prev) => ({ ...prev, [it.id]: url }));
      });
    });
    return () => {
      active = false;
    };
  }, [items, storageKeys]);

  // Save metadata
  useEffect(() => {
    try {
      localStorage.setItem(
        storageKeys.meta,
        JSON.stringify({
          gameMode,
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
    mazeStyle,
          mazeStyle,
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
          bgmEnabled,
          bgmTrackId,
          bgmVolume,
          correctFx,
          wrongFx,
          heartPos,
          heartScalePct,
          miniCharScalePct,
          outcomePos,
          outcomeScalePct,
          lvCharSlots,
    lvCharPresetIds,
    itemPresetIds,
          lvCharPresetIds,
          itemPresetIds,
          singlePresetIds,
    showRescueTarget,
    dialogueEnabled,
    dialogueLines,
    dialogueScalePct,
    dialogueOffsets,
    dialogueTailBySpeaker,
    useThreeHearts,
    syncSameTypeImages,
          showRescueTarget,
          syncSameTypeImages,
          handType,
          handSize,
          handTilt,
          tipX,
          tipY,
          pencilCursorEnabled,
          pencilSize,
          pencilAngle,
          pcStageRotation,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    gameMode,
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
    singlePresetIds,
    showRescueTarget,
    dialogueEnabled,
    dialogueLines,
    dialogueScalePct,
    dialogueOffsets,
    dialogueTailBySpeaker,
    useThreeHearts,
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
    bgmEnabled,
    bgmTrackId,
    bgmVolume,
    correctFx,
    wrongFx,
    heartPos,
    heartScalePct,
    miniCharScalePct,
    outcomePos,
    outcomeScalePct,
    lvCharSlots,
    handType,
    handSize,
    handTilt,
    tipX,
    tipY,
    pencilCursorEnabled,
    pencilSize,
    pencilAngle,
    pcStageRotation,
    storageKeys.meta,
  ]);

  useEffect(() => {
    if (is916Mode) {
      setBgmPreviewing(false);
    }
  }, [is916Mode]);

  // Super Mario Background Music & Win/Lose Fanfare controller
  useEffect(() => {
    const shouldPlayBgm = bgmEnabled && !gameOutcome && (is916Mode || bgmPreviewing);
    const useHurry = is916Mode && useThreeHearts && hearts === 1 && (gameMode === 'rescue' || gameMode === 'boss');
    const targetTrackId = useHurry
      ? (String(bgmTrackId).toLowerCase().includes('underground')
          ? MARIO_HURRY_UNDERGROUND_ID
          : MARIO_HURRY_OVERWORLD_ID)
      : bgmTrackId;
    const targetUrl = MARIO_AUDIO_BY_ID[targetTrackId] || MARIO_BGM_TRACKS[0]?.url || null;

    if (!shouldPlayBgm || !targetUrl) {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
      }
      return;
    }

    let audio = bgmAudioRef.current;
    if (!audio || audio.dataset.trackUrl !== targetUrl) {
      if (audio) audio.pause();
      audio = new Audio(targetUrl);
      audio.loop = true;
      audio.dataset.trackUrl = targetUrl;
      bgmAudioRef.current = audio;
    }
    audio.volume = Math.max(0, Math.min(1, bgmVolume / 100));
    audio.play().catch(() => {});
  }, [bgmEnabled, bgmTrackId, bgmPreviewing, is916Mode, gameOutcome, hearts, gameMode, bgmVolume]);

  useEffect(() => {
    if (bgmAudioRef.current) {
      bgmAudioRef.current.volume = Math.max(0, Math.min(1, bgmVolume / 100));
    }
  }, [bgmVolume]);

  useEffect(() => {
    if (!gameOutcome) return;
    if (bgmAudioRef.current) bgmAudioRef.current.pause();
    if (!soundEnabled && !bgmEnabled) return;
    if (sfxAudioRef.current) {
      sfxAudioRef.current.pause();
      sfxAudioRef.current = null;
    }
    if (gameOutcome === 'win' && MARIO_LEVEL_CLEAR_URL) {
      sfxAudioRef.current = playMarioClip(MARIO_LEVEL_CLEAR_URL, Math.max(0.45, bgmVolume / 100 + 0.2));
    } else if (gameOutcome === 'lose' && MARIO_GAME_OVER_URL) {
      sfxAudioRef.current = playMarioClip(MARIO_GAME_OVER_URL, Math.max(0.5, bgmVolume / 100 + 0.25));
    }
  }, [gameOutcome, soundEnabled, bgmEnabled, bgmVolume]);

  useEffect(() => () => {
    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
      bgmAudioRef.current = null;
    }
    if (sfxAudioRef.current) {
      sfxAudioRef.current.pause();
      sfxAudioRef.current = null;
    }
  }, []);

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
  const activeLvCharUrl = useMemo(() => {
    if (gameMode !== 'rescue' || playerLv <= 0 || lvCharSlots.length === 0) return null;
    const maxIdx = Math.min(playerLv, lvCharSlots.length) - 1;
    for (let i = maxIdx; i >= 0; i -= 1) {
      if (lvCharUrls[lvCharSlots[i]]) return lvCharUrls[lvCharSlots[i]];
    }
    return null;
  }, [gameMode, playerLv, lvCharSlots, lvCharUrls]);

  const isArrangingAll = !is916Mode && stageArrangeMode;
  const activeCharSrc =
    !isArrangingAll && gameOutcome === 'win' && winImg
      ? winImg
      : !isArrangingAll && gameOutcome === 'lose' && defeatedCharImg
        ? defeatedCharImg
        : !isArrangingAll && gameMode === 'rescue' && activeLvCharUrl
          ? activeLvCharUrl
          : (!isArrangingAll && activeResultItemId && resultCharUrls[activeResultItemId]) || baseCharImg;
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
      const rawW = is916Mode ? (window.visualViewport?.width || window.innerWidth || rect.width) : (rect.width || window.innerWidth);
      const rawH = is916Mode ? (window.visualViewport?.height || window.innerHeight || rect.height) : (rect.height || window.innerHeight);
      const pad = is916Mode ? 12 : 28;
      const portraitMode = is916Mode ? rawH > rawW : (pcStageRotation === 0 || pcStageRotation === 180);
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

  const triggerHeartShatter = useCallback((lostIdx) => {
    cancelAnimationFrame(shatterAnimRef.current);
    const shatterMs = 680;
    const startedAt = performance.now();
    setShatterHeart({ idx: lostIdx, progress: 0 });
    const step = (now) => {
      const elapsed = now - startedAt;
      if (elapsed < shatterMs) {
        setShatterHeart({ idx: lostIdx, progress: elapsed / shatterMs });
        shatterAnimRef.current = requestAnimationFrame(step);
        return;
      }
      setShatterHeart(null);
    };
    shatterAnimRef.current = requestAnimationFrame(step);
  }, []);

  const clearIntroSoundTimers = useCallback(() => {
    introSoundTimersRef.current.forEach((t) => clearTimeout(t));
    introSoundTimersRef.current = [];
  }, []);

  const resetGame = useCallback(() => {
    clearIntroSoundTimers();
    drawCancelRef.current?.();
    cancelAnimationFrame(animRef.current);
    cancelAnimationFrame(shatterAnimRef.current);
    if (sfxAudioRef.current) {
      sfxAudioRef.current.pause();
      sfxAudioRef.current = null;
    }
    setPullAnim(null);
    setBossWalkAnim(null);
    setBattleAnim(null);
    setShatterHeart(null);
    setDraggingWire(null);
    setHoveredItemId(null);
    setFeedbackBadge(null);
    setCollectedIds([]);
    setHearts(useThreeHearts ? 3 : 1);
    setPlayerLv(0);
    setMiniBossPos(null);
    setBossDefeated(false);
    setGameOutcome(null);
    setActiveResultItemId(null);
    setCharPopState(null);
  }, [clearIntroSoundTimers, useThreeHearts]);

  const resetImagesToDefault = useCallback(() => {
    const keysToClear = [
      storageKeys.baseChar,
      storageKeys.miniChar,
      storageKeys.defeatedChar,
      storageKeys.rescue,
      storageKeys.boss,
      storageKeys.win,
      storageKeys.lose,
    ];
    items.forEach((it) => {
      keysToClear.push(storageKeys.itemImg(it.id), storageKeys.resultChar(it.id));
    });
    lvCharSlots.forEach((lvId) => {
      keysToClear.push(`${storageNamespace || 'string_item_fetch'}_lv_char_${lvId}`);
    });
    keysToClear.forEach((k) => removeLocalImage(k));

    if (gameMode === 'rescue') {
      setBaseCharImg(mrHeroBase);
      setMiniCharImg(mrHeroMini);
      setDefeatedCharImg(mrHeroDefeated);
      setRescueTargetImg(mrRescueBunny);
      setBossImg(mrBossOgre);
      setWinImg(mrOutcomeWin);
      setLoseImg(mrOutcomeLose);
      setItems(DEFAULT_RESCUE_ITEMS);
      setItemImgUrls({ ...DEFAULT_RESCUE_ITEM_IMGS });
      setLvCharSlots(['lv1', 'lv2', 'lv3', 'lv4', 'lv5']);
      setLvCharPresetIds({});
      setItemPresetIds({});
      setLvCharUrls({ ...DEFAULT_RESCUE_LV_IMGS });
    } else {
      setBaseCharImg(heroImg);
      setMiniCharImg(null);
      setDefeatedCharImg(null);
      setRescueTargetImg(null);
      setBossImg(null);
      setWinImg(null);
      setLoseImg(null);
      setItemImgUrls({});
      setResultCharUrls({});
    }
    setActiveResultItemId(null);
  }, [gameMode, items, lvCharSlots, storageKeys, storageNamespace]);

  const handleUploadLvChar = async (lvId, file) => {
    if (!file) return;
    const url = await saveLocalImage(`${storageNamespace || 'string_item_fetch'}_lv_char_${lvId}`, file);
    if (url) {
      setLvCharPresetIds((prev) => {
        const next = { ...prev };
        delete next[lvId];
        return next;
      });
      setLvCharUrls((prev) => ({ ...prev, [lvId]: url }));
    }
  };

  const handleAddLvCharSlot = () => {
    const newId = `lv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setLvCharSlots((prev) => {
      const idx = prev.length;
      if (gameMode === 'rescue') {
        const presetUrl = RESCUE_LV_PRESETS[idx % RESCUE_LV_PRESETS.length];
        setLvCharUrls((u) => ({ ...u, [newId]: presetUrl }));
      }
      return [...prev, newId];
    });
  };

  const handleRemoveLvCharSlot = (lvId) => {
    setLvCharSlots((prev) => prev.filter((id) => id !== lvId));
    removeLocalImage(`${storageNamespace || 'string_item_fetch'}_lv_char_${lvId}`);
    setLvCharUrls((prev) => {
      const next = { ...prev };
      delete next[lvId];
      return next;
    });
  };

  const handleAddItem = (kindOverride) => {
    const newId = `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const kind = kindOverride || (gameMode === 'rescue' ? 'penalty' : 'reward');
    setItems((prev) => {
      const nextNum = prev.length + 1;
      const sameKindCount = prev.filter((x) => (kind === 'penalty' ? x.kind !== 'boss' && x.kind !== 'reward' : x.kind === kind)).length;
      if (gameMode === 'rescue') {
        const presetPool =
          kind === 'boss'
            ? RESCUE_BOSS_PRESETS
            : kind === 'reward'
              ? RESCUE_REWARD_PRESETS
              : RESCUE_TRAP_PRESETS;
        const newSubType = kind === 'boss' ? null : kind === 'reward' ? 'reward_lv' : 'trap_hp';
        const existingPeer = newSubType
          ? prev.find((x) => getRescueSubType(x) === newSubType && itemImgUrls[x.id])
          : null;
        const presetUrl = existingPeer
          ? itemImgUrls[existingPeer.id]
          : (newSubType && DEFAULT_SUBTYPE_IMGS[newSubType]) || presetPool[sameKindCount % presetPool.length];
        if (presetUrl) setItemImgUrls((u) => ({ ...u, [newId]: presetUrl }));
        const nextPid = existingPeer
          ? itemPresetIds[existingPeer.id]
          : (newSubType ? DEFAULT_SUBTYPE_PRESET_IDS[newSubType] : null);
        if (nextPid) setItemPresetIds((u) => ({ ...u, [newId]: nextPid }));
      }
      const label =
        kind === 'boss'
          ? `Boss ${nextNum}`
          : gameMode === 'rescue'
            ? (kind === 'reward' ? `Ô thưởng ${nextNum}` : `Cạm bẫy ${nextNum}`)
            : gameMode === 'boss'
              ? `Nâng cấp ${nextNum}`
              : `Vật phẩm ${nextNum}`;
      return [...prev, { id: newId, label, kind, ...(kind === 'boss' ? { requiredLv: 3 } : {}) }];
    });
  };

  const handleRemoveItem = (id) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((x) => x.id !== id)));
  };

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

    const mazeSlotCount =
      gameMode === 'rescue' || gameMode === 'boss'
        ? items.length + (showRescueTarget ? 1 : 0)
        : items.length;

    return generateMazeData({
      left,
      top,
      width: mazeBox.width,
      height: mazeBox.height,
      cols: dims.cols,
      rows: dims.rows,
      entrySide,
      itemCount: mazeSlotCount,
      seed: mazeSeed,
      connectSideToMain: gameMode === 'boss',
      singleWideFrontGate: gameMode === 'rescue',
      mazeStyle,
    });
  }, [enableMaze, mazeBox, mazeDifficulty, mazeStyle, mazeSeed, items.length, showRescueTarget, gameMode, charOffsetX, charOffsetY]);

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

    const activeItems = items;
    const displayEntries = activeItems.map((it) => ({
      item: it,
      slotRole: gameMode === 'rescue' ? (it.kind === 'boss' ? 'boss' : it.kind === 'reward' ? 'reward' : 'trap') : gameMode === 'boss' ? 'upgrade' : 'transform',
    }));
    if ((gameMode === 'rescue' || gameMode === 'boss') && showRescueTarget) {
      displayEntries.push({
        item: { id: '__rescue__', label: 'Rescue', kind: 'rescue' },
        slotRole: 'rescue',
      });
    }

    if (enableMaze && mazeData) {
      const cellFit = Math.min(mazeData.cellW, mazeData.cellH) * 0.94;
      const size = Math.max(18, cellFit * (itemScalePct / 100));
      const occupied = new Set();
      const cellKey = (r, c) => `${r},${c}`;
      const isValidCell = (cell) =>
        cell && cell.r >= 0 && cell.r < mazeData.rows && cell.c >= 0 && cell.c < mazeData.cols;

      const resolvedCells = new Array(displayEntries.length).fill(null);
      // 1. Reserve all explicitly positioned custom cells first
      displayEntries.forEach((entry, idx) => {
        const custom = mazeCustomCells[entry.item.id];
        if (isValidCell(custom)) {
          resolvedCells[idx] = { r: custom.r, c: custom.c };
          occupied.add(cellKey(custom.r, custom.c));
        }
      });

      const pickFreeCell = (preferred) => {
        if (isValidCell(preferred) && !occupied.has(cellKey(preferred.r, preferred.c))) {
          return { r: preferred.r, c: preferred.c };
        }
        for (const cand of mazeData.itemCells) {
          if (isValidCell(cand) && !occupied.has(cellKey(cand.r, cand.c))) {
            return { r: cand.r, c: cand.c };
          }
        }
        for (let rr = 0; rr < mazeData.rows; rr += 1) {
          for (let cc = 0; cc < mazeData.cols; cc += 1) {
            if (!occupied.has(cellKey(rr, cc))) {
              return { r: rr, c: cc };
            }
          }
        }
        return preferred || mazeData.itemCells[0] || { r: 0, c: 0 };
      };

      // 2. Place remaining entries without overlapping any custom or already-placed cell
      let placedRescueBoss = false;
      displayEntries.forEach((entry, idx) => {
        if (resolvedCells[idx]) return;
        let preferred =
          entry.slotRole === 'rescue'
            ? mazeData.itemCells[mazeData.itemCells.length - 1]
            : mazeData.itemCells[idx];
        if (gameMode === 'rescue' && entry.slotRole === 'boss' && !placedRescueBoss && mazeData.bossCell) {
          preferred = mazeData.bossCell;
          placedRescueBoss = true;
        }
        const chosen = pickFreeCell(preferred);
        resolvedCells[idx] = chosen;
        occupied.add(cellKey(chosen.r, chosen.c));
      });

      displayEntries.forEach((entry, idx) => {
        const it = entry.item;
        const pos = resolvedCells[idx];
        if (!pos) return;
        const { r, c } = pos;
        const cx = mazeData.left + (c + 0.5) * mazeData.cellW;
        const cy = mazeData.top + (r + 0.5) * mazeData.cellH;
        itemSlots.push({
          item: it,
          slotRole: entry.slotRole,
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

      if (gameMode === 'boss' && mazeData.bossCell) {
        const bc = mazeData.bossCell;
        itemSlots.push({
          item: { id: '__boss__', label: 'Boss', kind: 'boss' },
          slotRole: 'boss',
          r: bc.r,
          c: bc.c,
          x: bc.cx - size / 2,
          y: bc.cy - size / 2,
          w: size,
          h: size,
          cx: bc.cx,
          cy: bc.cy,
        });
      }
    } else if (itemLayoutMode === 'custom') {
      const totalW = displayEntries.length * baseItemSize + Math.max(0, displayEntries.length - 1) * itemGap;
      let fx = 270 - totalW / 2;
      displayEntries.forEach((entry) => {
        const it = entry.item;
        const saved = customItemPositions[it.id];
        const cx = saved ? saved.cx : fx + baseItemSize / 2;
        const cy = saved ? saved.cy : 180;
        itemSlots.push({
          item: it,
          slotRole: entry.slotRole,
          x: cx - baseItemSize / 2,
          y: cy - baseItemSize / 2,
          w: baseItemSize,
          h: baseItemSize,
          cx,
          cy,
        });
        fx += baseItemSize + itemGap;
      });
      if (gameMode === 'boss') {
        const saved = customItemPositions.__boss__;
        const cx = saved ? saved.cx : 270;
        const cy = saved ? saved.cy : 280;
        itemSlots.push({
          item: { id: '__boss__', label: 'Boss', kind: 'boss' },
          slotRole: 'boss',
          x: cx - baseItemSize / 2,
          y: cy - baseItemSize / 2,
          w: baseItemSize,
          h: baseItemSize,
          cx,
          cy,
        });
      }
    } else if (itemLayoutMode === 'right') {
      const totalH = displayEntries.length * baseItemSize + Math.max(0, displayEntries.length - 1) * itemGap;
      let curY = 480 + rowOffsetY - totalH / 2;
      const cx = 420 + rowOffsetX;
      displayEntries.forEach((entry) => {
        const it = entry.item;
        itemSlots.push({
          item: it,
          slotRole: entry.slotRole,
          x: cx - baseItemSize / 2,
          y: curY,
          w: baseItemSize,
          h: baseItemSize,
          cx,
          cy: curY + baseItemSize / 2,
        });
        curY += baseItemSize + itemGap;
      });
      if (gameMode === 'boss') {
        itemSlots.push({
          item: { id: '__boss__', label: 'Boss', kind: 'boss' },
          slotRole: 'boss',
          x: 270 - baseItemSize / 2,
          y: 260,
          w: baseItemSize,
          h: baseItemSize,
          cx: 270,
          cy: 260 + baseItemSize / 2,
        });
      }
    } else {
      const rawTotalW = displayEntries.length * baseItemSize + Math.max(0, displayEntries.length - 1) * itemGap;
      const rowFit = rawTotalW > 500 ? 500 / rawTotalW : 1;
      const size = baseItemSize * rowFit;
      const gap = itemGap * rowFit;
      const totalW = displayEntries.length * size + Math.max(0, displayEntries.length - 1) * gap;
      let curX = 270 + rowOffsetX - totalW / 2;
      const cy = (itemLayoutMode === 'top' ? 140 : 830) + rowOffsetY;
      displayEntries.forEach((entry) => {
        const it = entry.item;
        itemSlots.push({
          item: it,
          slotRole: entry.slotRole,
          x: curX,
          y: cy - size / 2,
          w: size,
          h: size,
          cx: curX + size / 2,
          cy,
        });
        curX += size + gap;
      });
      if (gameMode === 'boss') {
        itemSlots.push({
          item: { id: '__boss__', label: 'Boss', kind: 'boss' },
          slotRole: 'boss',
          x: 270 - size / 2,
          y: cy + size + 14,
          w: size,
          h: size,
          cx: 270,
          cy: cy + size + 14 + size / 2,
        });
      }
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
    gameMode,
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

  const findSlotAtPoint = useCallback(
    (pt, prevPt = null, excludeIds = null) => {
      const inMaze = Boolean(enableMaze && mazeData);
      const padX = inMaze ? 0 : 14;
      const padY = inMaze ? 0 : 12;
      const mazeHitR = inMaze ? Math.min(mazeData.cellW, mazeData.cellH) * 0.36 : 0;
      const mazeHitRSq = mazeHitR * mazeHitR;
      const matches = stageLayout.itemSlots.filter((s) => {
        if (s.slotRole === 'boss' && bossDefeated) return false;
        if (collectedIds.includes(s.item.id)) return false;
        if (excludeIds && excludeIds.has(s.item.id)) return false;
        const inBox = inMaze
          ? (prevPt
              ? pointToSegmentDistSq(s.cx, s.cy, prevPt.x, prevPt.y, pt.x, pt.y) <= mazeHitRSq
              : Math.hypot(pt.x - s.cx, pt.y - s.cy) <= mazeHitR)
          : pt.x >= s.x - padX &&
            pt.x <= s.x + s.w + padX &&
            pt.y >= s.y - padY &&
            pt.y <= s.y + s.h + padY;
        if (!inBox) return false;
        if (inMaze) {
          const blockedByWall = mazeData.wallSegments.some((w) =>
            segmentsIntersect(pt.x, pt.y, s.cx, s.cy, w.x1, w.y1, w.x2, w.y2)
          );
          if (blockedByWall) return false;
        }
        return true;
      });
      return matches.find((s) => s.slotRole === 'upgrade') || matches[0];
    },
    [stageLayout.itemSlots, bossDefeated, collectedIds, enableMaze, mazeData]
  );

  // Pull selected item (or rescued hostage) back along drawn wire path
  const startPullItem = useCallback(
    (slot, wirePoints = []) => {
      const anchor = stageLayout.wireAnchor;
      const item = slot.item;
      const isRescue = slot.slotRole === 'rescue';
      const isReward = isRescue || item.kind !== 'penalty';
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

        // Arrived at character!
        setPullAnim(null);
        setCollectedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
        if (!isRescue) {
          setActiveResultItemId(item.id);
        }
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
        if (isRescue) {
          setTimeout(() => {
            setGameOutcome('win');
          }, 380);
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

  // Boss mode: collect upgrade item or rescue hostage directly at mini character's position
  const collectBossStepItem = useCallback(
    (slot) => {
      const item = slot.item;
      const isRescue = slot.slotRole === 'rescue';
      setMiniBossPos({ x: slot.cx, y: slot.cy });
      setCollectedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
      if (!isRescue) {
        setActiveResultItemId(item.id);
      }
      setCharPopState('reward');
      if (correctFx.icon) {
        setFeedbackBadge({ kind: 'correct', x: slot.cx, y: slot.cy, key: Date.now() });
      }
      if (soundEnabled) playFeedbackTone('correct');
      if (isRescue) {
        setGameOutcome('win');
      }
      setTimeout(() => {
        setCharPopState(null);
        setFeedbackBadge((fb) => (fb?.kind === 'correct' ? null : fb));
      }, 650);
    },
    [correctFx.icon, soundEnabled]
  );

  // Dust cloud battle animation when player engages Boss
  const startBossBattle = useCallback(
    (bossSlot, wirePoints, tipPt, extraCollectedIds = [], walkLvDelta = 0) => {
      const allCollected = new Set([...collectedIds, ...extraCollectedIds]);
      const upgradeCount = Array.from(allCollected).filter((id) => id !== '__boss__' && id !== '__rescue__').length;
      const reqLv = Math.max(0, Number(bossSlot.item?.requiredLv ?? 3));
      const effectiveLv = playerLv + walkLvDelta;
      const canWin =
        gameMode === 'boss'
          ? upgradeCount >= Math.max(1, items.length)
          : gameMode === 'rescue'
            ? effectiveLv >= reqLv
            : false;
      const battleMs = 920;
      const startedAt = performance.now();
      if (soundEnabled) playMarioBossBattleSound();

      const step = (now) => {
        const elapsed = now - startedAt;
        if (elapsed < battleMs) {
          setBattleAnim({ x: bossSlot.cx, y: bossSlot.cy, progress: elapsed / battleMs, type: 'boss' });
          animRef.current = requestAnimationFrame(step);
          return;
        }
        setBattleAnim(null);
        if (canWin) {
          if (gameMode === 'boss') {
            setBossDefeated(true);
          } else if (bossSlot.item?.id) {
            setCollectedIds((prev) => (prev.includes(bossSlot.item.id) ? prev : [...prev, bossSlot.item.id]));
          }
          setMiniBossPos({ x: bossSlot.cx, y: bossSlot.cy });
          if (correctFx.icon) {
            setFeedbackBadge({ kind: 'correct', x: bossSlot.cx, y: bossSlot.cy, key: Date.now() });
          }
          if (soundEnabled) playMarioLevelUpSound();
          setTimeout(() => {
            setFeedbackBadge((fb) => (fb?.kind === 'correct' ? null : fb));
          }, 700);
        } else {
          const nextHearts = Math.max(0, hearts - 1);
          setHearts(nextHearts);
          setCollectedIds([]);
          setBossDefeated(false);
          setPlayerLv(0);
          triggerHeartShatter(nextHearts);
          setCharPopState('penalty');
          if (wrongFx.icon) {
            setFeedbackBadge({ kind: 'wrong', x: bossSlot.cx, y: bossSlot.cy, key: Date.now() });
          }
          if (soundEnabled) {
            playMarioLoseHeartSound();
          }
          const anchor = wirePoints[0] || stageLayout.wireAnchor;
          const sampler = buildPathSampler(wirePoints.length >= 2 ? wirePoints : [anchor, tipPt]);
          const retractStart = performance.now();
          if (gameMode === 'rescue') setMiniBossPos(null);
          const retractStep = (rNow) => {
            const rEl = rNow - retractStart;
            if (rEl < 200) {
              setPullAnim({ itemId: null, wireSlice: sampler.sliceTo(1 - rEl / 200) });
              animRef.current = requestAnimationFrame(retractStep);
              return;
            }
            setPullAnim(null);
            setCharPopState(null);
            if (nextHearts <= 0) {
              setTimeout(() => setGameOutcome('lose'), 420);
            }
          };
          animRef.current = requestAnimationFrame(retractStep);
          setTimeout(() => {
            setFeedbackBadge((fb) => (fb?.kind === 'wrong' ? null : fb));
          }, 600);
        }
      };

      cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(step);
    },
    [collectedIds, items.length, gameMode, playerLv, hearts, triggerHeartShatter, correctFx.icon, wrongFx.icon, soundEnabled, stageLayout.wireAnchor]
  );

  // Immediate trap hit in 'rescue' mode: deduct 1 heart, retract wire, lose at 0 hearts
  const triggerTrapHit = useCallback(
    (trapSlot, wirePoints, tipPt) => {
      const explodeMs = 680;
      const startedAt = performance.now();
      const anchor = wirePoints[0] || stageLayout.wireAnchor;
      const sampler = buildPathSampler(wirePoints.length >= 2 ? wirePoints : [anchor, tipPt]);

      const step = (now) => {
        const elapsed = now - startedAt;
        if (elapsed < explodeMs) {
          setBattleAnim({ x: trapSlot.cx, y: trapSlot.cy, progress: elapsed / explodeMs, type: 'explosion' });
          animRef.current = requestAnimationFrame(step);
          return;
        }
        setBattleAnim(null);
        const eff = trapSlot.item?.trapEffect || 'hp';
        let nextHearts = hearts;
        if (eff === 'lv') {
          setPlayerLv((lv) => Math.max(0, lv - 1));
          if (soundEnabled) playMarioLoseLevelSound();
        } else {
          setMiniBossPos(null);
          setCollectedIds([]);
          setPlayerLv(0);
          nextHearts = Math.max(0, hearts - 1);
          setHearts(nextHearts);
          triggerHeartShatter(nextHearts);
          if (soundEnabled) {
            playMarioLoseHeartSound();
          }
        }
        setCharPopState('penalty');
        if (wrongFx.icon) {
          setFeedbackBadge({ kind: 'wrong', x: trapSlot.cx, y: trapSlot.cy, key: Date.now() });
        }
        const retractStart = performance.now();
        const retractStep = (rNow) => {
          const rEl = rNow - retractStart;
          if (rEl < 180) {
            setPullAnim({ itemId: null, wireSlice: sampler.sliceTo(1 - rEl / 180) });
            animRef.current = requestAnimationFrame(retractStep);
            return;
          }
          setPullAnim(null);
          setCharPopState(null);
          if (eff !== 'lv' && nextHearts <= 0) {
            setTimeout(() => setGameOutcome('lose'), 420);
          }
          setTimeout(() => {
            setFeedbackBadge((fb) => (fb?.kind === 'wrong' ? null : fb));
          }, 420);
        };
        animRef.current = requestAnimationFrame(retractStep);
      };
      cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(step);
    },
    [hearts, triggerHeartShatter, wrongFx.icon, soundEnabled, stageLayout.wireAnchor]
  );

  const startRetractMissWire = useCallback(
    (wirePoints, tipPt) => {
      const anchor = wirePoints[0] || stageLayout.wireAnchor;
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

  // Boss mode: move mini character along the drawn path after releasing pointer
  const startBossMoveAlongPath = useCallback(
    (wirePoints) => {
      const sampler = buildPathSampler(wirePoints);
      if (sampler.totalLen < 6) return;
      const pathLenFactor = Math.max(40, sampler.totalLen) / 260;
      const walkMs = Math.max(280, Math.round(pullDurationMs * pathLenFactor * 1.9));
      let lastNow = performance.now();
      let walkedMs = 0;
      let prevPt = sampler.sample(0);
      let pausedUntil = 0;
      let walkLvDelta = 0;
      let currentHearts = hearts;
      let trapExplosion = null;
      let bossFight = null;
      let bossBeatenInWalk = false;
      const collectedInWalk = new Set();

      const step = (now) => {
        const dt = Math.max(0, Math.min(50, now - lastNow));
        lastNow = now;
        if (trapExplosion) {
          const el = now - trapExplosion.start;
          if (el < trapExplosion.dur) {
            setBattleAnim({
              x: trapExplosion.slot.cx,
              y: trapExplosion.slot.cy,
              progress: el / trapExplosion.dur,
              type: 'explosion',
            });
            animRef.current = requestAnimationFrame(step);
            return;
          }
          const hitSlot = trapExplosion.slot;
          const eff = hitSlot.item?.trapEffect || 'hp';
          trapExplosion = null;
          setBattleAnim(null);
          if (eff === 'lv') {
            walkLvDelta = Math.max(-playerLv, walkLvDelta - 1);
            setPlayerLv((lv) => Math.max(0, lv - 1));
            if (soundEnabled) playMarioLoseLevelSound();
          } else {
            currentHearts = Math.max(0, currentHearts - 1);
            setHearts(currentHearts);
            triggerHeartShatter(currentHearts);
            if (soundEnabled) {
              playMarioLoseHeartSound();
            }
          }
          setCharPopState('penalty');
          if (wrongFx.icon) {
            setFeedbackBadge({ kind: 'wrong', x: hitSlot.cx, y: hitSlot.cy, key: Date.now() });
          }
          setTimeout(() => {
            setCharPopState(null);
            setFeedbackBadge((fb) => (fb?.kind === 'wrong' ? null : fb));
          }, 550);
          if (eff !== 'lv' && currentHearts <= 0) {
            setBossWalkAnim(null);
            setMiniBossPos(null);
            setCollectedIds([]);
            setPlayerLv(0);
            setTimeout(() => setGameOutcome('lose'), 420);
            return;
          }
        }
        if (bossFight) {
          const el = now - bossFight.start;
          if (el < bossFight.dur) {
            setBattleAnim({
              x: bossFight.slot.cx,
              y: bossFight.slot.cy,
              progress: el / bossFight.dur,
              type: 'boss',
            });
            animRef.current = requestAnimationFrame(step);
            return;
          }
          const bSlot = bossFight.slot;
          const bSlice = bossFight.walkedSlice;
          const bPt = bossFight.pt;
          const bRawT = bossFight.rawT;
          bossFight = null;
          setBattleAnim(null);

          const allCollected = new Set([...collectedIds, ...Array.from(collectedInWalk)]);
          const upgradeCount = Array.from(allCollected).filter((id) => id !== '__boss__' && id !== '__rescue__').length;
          const reqLv = Math.max(0, Number(bSlot.item?.requiredLv ?? 3));
          const effectiveLv = playerLv + walkLvDelta;
          const canWin =
            gameMode === 'boss'
              ? upgradeCount >= Math.max(1, items.length)
              : gameMode === 'rescue'
                ? effectiveLv >= reqLv
                : false;

          if (canWin) {
            bossBeatenInWalk = true;
            if (gameMode === 'boss') {
              setBossDefeated(true);
            } else if (bSlot.item?.id) {
              setCollectedIds((prev) => (prev.includes(bSlot.item.id) ? prev : [...prev, bSlot.item.id]));
            }
            if (correctFx.icon) {
              setFeedbackBadge({ kind: 'correct', x: bSlot.cx, y: bSlot.cy, key: Date.now() });
            }
            if (soundEnabled) playMarioLevelUpSound();
            setTimeout(() => {
              setFeedbackBadge((fb) => (fb?.kind === 'correct' ? null : fb));
            }, 700);
            if (bRawT >= 0.995) {
              setBossWalkAnim(null);
              setMiniBossPos({ x: bSlot.cx, y: bSlot.cy });
              return;
            }
            // Pause briefly after defeating Boss before continuing along remaining path
            pausedUntil = now + 520;
            animRef.current = requestAnimationFrame(step);
            return;
          } else {
            // Lost to Boss: deduct 1 heart, reset gifts/lv, retract
            setBossWalkAnim(null);
            if (gameMode === 'rescue') setMiniBossPos(null);
            const nextHearts = Math.max(0, currentHearts - 1);
            setHearts(nextHearts);
            setCollectedIds([]);
            setBossDefeated(false);
            setPlayerLv(0);
            triggerHeartShatter(nextHearts);
            setCharPopState('penalty');
            if (wrongFx.icon) {
              setFeedbackBadge({ kind: 'wrong', x: bSlot.cx, y: bSlot.cy, key: Date.now() });
            }
            if (soundEnabled) {
              playMarioLoseHeartSound();
            }
            const anchor = wirePoints[0] || stageLayout.wireAnchor;
            const bSampler = buildPathSampler(bSlice.length >= 2 ? bSlice : [anchor, bPt]);
            const retractStart = performance.now();
            const retractStep = (rNow) => {
              const rEl = rNow - retractStart;
              if (rEl < 200) {
                setPullAnim({ itemId: null, wireSlice: bSampler.sliceTo(1 - rEl / 200) });
                animRef.current = requestAnimationFrame(retractStep);
                return;
              }
              setPullAnim(null);
              setCharPopState(null);
              if (nextHearts <= 0) {
                setTimeout(() => setGameOutcome('lose'), 420);
              }
            };
            animRef.current = requestAnimationFrame(retractStep);
            setTimeout(() => {
              setFeedbackBadge((fb) => (fb?.kind === 'wrong' ? null : fb));
            }, 600);
            return;
          }
        }
        if (pausedUntil > now) {
          animRef.current = requestAnimationFrame(step);
          return;
        }
        walkedMs += dt;
        const rawT = Math.min(1, walkedMs / walkMs);
        const pt = sampler.sample(rawT);
        const walkedSlice = sampler.sliceTo(rawT);
        setBossWalkAnim({ x: pt.x, y: pt.y, wireSlice: walkedSlice });

        const hit = findSlotAtPoint(pt, prevPt, collectedInWalk);
        prevPt = pt;
        if (hit) {
          if ((hit.slotRole === 'upgrade' || hit.slotRole === 'reward') && !collectedInWalk.has(hit.item.id)) {
            collectedInWalk.add(hit.item.id);
            setCollectedIds((prev) => (prev.includes(hit.item.id) ? prev : [...prev, hit.item.id]));
            if (hit.slotRole === 'upgrade') setActiveResultItemId(hit.item.id);
            if (hit.slotRole === 'reward' && gameMode === 'rescue') {
              const rEff = hit.item?.rewardEffect || 'lv';
              if (rEff === 'hp') {
                setHearts((h) => Math.min(useThreeHearts ? 3 : 1, h + 1));
              } else {
                walkLvDelta += 1;
                setPlayerLv((lv) => lv + 1);
              }
            }
            setCharPopState('reward');
            if (correctFx.icon) {
              setFeedbackBadge({ kind: 'correct', x: hit.cx, y: hit.cy, key: Date.now() });
            }
            if (soundEnabled) {
              if (hit.slotRole === 'reward' && gameMode === 'rescue' && (hit.item?.rewardEffect || 'lv') === 'hp') {
                playMarioHealSound();
              } else {
                playMarioLevelUpSound();
              }
            }
            pausedUntil = now + 1050;
            setBossWalkAnim({ x: hit.cx, y: hit.cy, wireSlice: walkedSlice });
            setTimeout(() => {
              setCharPopState(null);
              setFeedbackBadge((fb) => (fb?.kind === 'correct' ? null : fb));
            }, 1000);
            if (rawT < 1) {
              animRef.current = requestAnimationFrame(step);
              return;
            }
          } else if (hit.slotRole === 'trap' && !collectedInWalk.has(hit.item.id)) {
            collectedInWalk.add(hit.item.id);
            if (rawT < 0.995) {
              trapExplosion = { start: now, dur: 680, slot: hit };
              setBossWalkAnim({ x: hit.cx, y: hit.cy, wireSlice: walkedSlice });
              animRef.current = requestAnimationFrame(step);
              return;
            }
            setBossWalkAnim(null);
            setMiniBossPos(null);
            triggerTrapHit(hit, walkedSlice, pt);
            return;
          } else if (hit.slotRole === 'boss' && !collectedInWalk.has(hit.item.id) && (gameMode === 'boss' ? (!bossDefeated && !bossBeatenInWalk) : !collectedIds.includes(hit.item.id))) {
            collectedInWalk.add(hit.item.id);
            if (soundEnabled) playMarioBossBattleSound();
            bossFight = { start: now, dur: 920, slot: hit, walkedSlice, pt, rawT };
            setBossWalkAnim({ x: hit.cx, y: hit.cy, wireSlice: walkedSlice });
            animRef.current = requestAnimationFrame(step);
            return;
          } else if (
            hit.slotRole === 'rescue' &&
            (gameMode === 'boss'
              ? !bossDefeated && !bossBeatenInWalk
              : stageLayout.itemSlots.some((s) => s.slotRole === 'boss' && !collectedIds.includes(s.item.id) && !collectedInWalk.has(s.item.id)))
          ) {
            setBossWalkAnim(null);
            startRetractMissWire(walkedSlice, pt);
            return;
          } else if (hit.slotRole === 'rescue') {
            setBossWalkAnim(null);
            collectBossStepItem(hit);
            return;
          }
        }

        if (rawT < 1) {
          animRef.current = requestAnimationFrame(step);
          return;
        }
        setBossWalkAnim(null);
        setMiniBossPos({ x: pt.x, y: pt.y });
      };

      cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(step);
    },
    [
      pullDurationMs,
      findSlotAtPoint,
      correctFx.icon,
      wrongFx.icon,
      soundEnabled,
      gameMode,
      hearts,
      playerLv,
      triggerHeartShatter,
      collectedIds,
      items.length,
      stageLayout.wireAnchor,
      bossDefeated,
      startBossBattle,
      startRetractMissWire,
      collectBossStepItem,
      triggerTrapHit,
    ]
  );

  const handleStartWireDrag = (e) => {
    if (pullAnim || bossWalkAnim || battleAnim || (editingTarget && !is916Mode) || gameOutcome) return;
    e.preventDefault();
    e.stopPropagation();
    if (drawCancelRef.current) {
      drawCancelRef.current();
      return;
    }
    const bossIdleAnchor =
      enableMaze && mazeData
        ? (mazeData.entrancePoint || { x: mazeData.left + mazeData.width / 2, y: mazeData.top + mazeData.height + 10 })
        : stageLayout.wireAnchor;
    const usesMiniMover = gameMode === 'boss' || gameMode === 'rescue';
    const startAnchor = usesMiniMover ? (miniBossPos || bossIdleAnchor) : stageLayout.wireAnchor;

    if (usesMiniMover) {
      const downClient = { x: e.clientX, y: e.clientY };
      let hasDraggedHold = false;
      let curPos = { ...startAnchor };
      const localCollected = new Set(collectedIds);
      const localTraps = new Set();

      const cleanupHold = () => {
        window.removeEventListener('pointermove', onHoldMove);
        window.removeEventListener('pointerup', onHoldUp);
      };

      const onHoldMove = (ev) => {
        if (!hasDraggedHold && Math.hypot(ev.clientX - downClient.x, ev.clientY - downClient.y) <= 6) {
          return;
        }
        hasDraggedHold = true;
        const rawP = toStageCoords(ev.clientX, ev.clientY);
        let p = rawP;
        if (enableMaze && mazeData) {
          const hitRadius = Math.max(6, wireWidth / 2 + mazeWallWidth / 2 + 4);
          const resolved = resolveMazeMove(curPos.x, curPos.y, rawP.x, rawP.y, mazeData.wallSegments, hitRadius);
          p = { x: resolved.x, y: resolved.y };
        }
        const prevHoldPos = curPos;
        curPos = p;
        setCursorStage(p);
        setMiniBossPos(p);

        const hit = findSlotAtPoint(p, prevHoldPos, localCollected);
        if (!hit) return;

        if ((hit.slotRole === 'upgrade' || hit.slotRole === 'reward') && !localCollected.has(hit.item.id)) {
          localCollected.add(hit.item.id);
          setCollectedIds((prev) => (prev.includes(hit.item.id) ? prev : [...prev, hit.item.id]));
          if (hit.slotRole === 'upgrade') setActiveResultItemId(hit.item.id);
          if (hit.slotRole === 'reward' && gameMode === 'rescue') {
            const rEff = hit.item?.rewardEffect || 'lv';
            if (rEff === 'hp') {
              setHearts((h) => Math.min(useThreeHearts ? 3 : 1, h + 1));
            } else {
              setPlayerLv((lv) => lv + 1);
            }
          }
          setCharPopState('reward');
          if (correctFx.icon) {
            setFeedbackBadge({ kind: 'correct', x: hit.cx, y: hit.cy, key: Date.now() });
          }
          if (soundEnabled) {
            if (hit.slotRole === 'reward' && gameMode === 'rescue' && (hit.item?.rewardEffect || 'lv') === 'hp') {
              playMarioHealSound();
            } else {
              playMarioLevelUpSound();
            }
          }
          setTimeout(() => {
            setCharPopState(null);
            setFeedbackBadge((fb) => (fb?.kind === 'correct' ? null : fb));
          }, 650);
        } else if (hit.slotRole === 'trap' && !localTraps.has(hit.item.id)) {
          localTraps.add(hit.item.id);
          const eff = hit.item?.trapEffect || 'hp';
          if (eff === 'lv') {
            setPlayerLv((lv) => Math.max(0, lv - 1));
            setCharPopState('penalty');
            if (wrongFx.icon) {
              setFeedbackBadge({ kind: 'wrong', x: hit.cx, y: hit.cy, key: Date.now() });
            }
            if (soundEnabled) playMarioLoseLevelSound();
            setTimeout(() => {
              setCharPopState(null);
              setFeedbackBadge((fb) => (fb?.kind === 'wrong' ? null : fb));
            }, 550);
          } else {
            cleanupHold();
            triggerTrapHit(hit, [startAnchor, p], p);
          }
        } else if (
          hit.slotRole === 'boss' &&
          !localCollected.has(hit.item.id) &&
          (gameMode === 'boss' ? !bossDefeated : !collectedIds.includes(hit.item.id))
        ) {
          localCollected.add(hit.item.id);
          cleanupHold();
          startBossBattle(hit, [startAnchor, p], p);
        } else if (hit.slotRole === 'rescue') {
          const hasActiveBoss =
            gameMode === 'boss'
              ? !bossDefeated
              : stageLayout.itemSlots.some((s) => s.slotRole === 'boss' && !collectedIds.includes(s.item.id) && !localCollected.has(s.item.id));
          if (hasActiveBoss) {
            cleanupHold();
            startRetractMissWire([startAnchor, p], p);
          } else {
            cleanupHold();
            collectBossStepItem(hit);
          }
        }
      };

      const onHoldUp = () => {
        cleanupHold();
        if (hasDraggedHold) return;

        // Clicked mini character without holding: enter toggleable Draw Mode
        const pointsRef = [startAnchor, { ...startAnchor }];
        setDraggingWire({ x: startAnchor.x, y: startAnchor.y, points: [...pointsRef] });

        const cleanupDraw = () => {
          window.removeEventListener('pointermove', onDrawMove);
          window.removeEventListener('pointerdown', onDrawDown);
          drawCancelRef.current = null;
        };

        const onDrawMove = (ev) => {
          const rawP = toStageCoords(ev.clientX, ev.clientY);
          const last = pointsRef[pointsRef.length - 1];
          let p = rawP;
          let resolvedTrail = null;
          if (enableMaze && mazeData && last) {
            const hitRadius = Math.max(6, wireWidth / 2 + mazeWallWidth / 2 + 4);
            const resolved = resolveMazeMove(last.x, last.y, rawP.x, rawP.y, mazeData.wallSegments, hitRadius);
            p = { x: resolved.x, y: resolved.y };
            resolvedTrail = resolved.trail;
          }
          setCursorStage(p);
          if (resolvedTrail && resolvedTrail.length > 0) {
            resolvedTrail.forEach((tp) => {
              const curLast = pointsRef[pointsRef.length - 1];
              if (!curLast || Math.hypot(tp.x - curLast.x, tp.y - curLast.y) >= 3) {
                pointsRef.push(tp);
              }
            });
          } else if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 4) {
            pointsRef.push({ x: p.x, y: p.y });
          }
          setDraggingWire({ x: p.x, y: p.y, points: [...pointsRef] });
          const hovered = findSlotAtPoint(p);
          setHoveredItemId(hovered ? hovered.item.id : null);
        };

        const onDrawDown = (ev) => {
          cleanupDraw();
          const rawP = toStageCoords(ev.clientX, ev.clientY);
          const last = pointsRef[pointsRef.length - 1];
          let p = rawP;
          if (enableMaze && mazeData && last) {
            const hitRadius = Math.max(6, wireWidth / 2 + mazeWallWidth / 2 + 4);
            const resolved = resolveMazeMove(last.x, last.y, rawP.x, rawP.y, mazeData.wallSegments, hitRadius);
            p = { x: resolved.x, y: resolved.y };
          }
          if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 2) {
            pointsRef.push({ x: p.x, y: p.y });
          }
          setDraggingWire(null);
          setHoveredItemId(null);
          startBossMoveAlongPath(pointsRef);
        };

        drawCancelRef.current = () => {
          cleanupDraw();
          setDraggingWire(null);
          setHoveredItemId(null);
        };

        window.addEventListener('pointermove', onDrawMove);
        window.addEventListener('pointerdown', onDrawDown);
      };

      window.addEventListener('pointermove', onHoldMove);
      window.addEventListener('pointerup', onHoldUp);
      return;
    }

    const pt = toStageCoords(e.clientX, e.clientY);
    const pointsRef = [startAnchor, { x: pt.x, y: pt.y }];
    setDraggingWire({ x: pt.x, y: pt.y, points: [...pointsRef] });

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    const onMove = (ev) => {
      const rawP = toStageCoords(ev.clientX, ev.clientY);
      const last = pointsRef[pointsRef.length - 1];
      let p = rawP;
      let resolvedTrail = null;
      if (enableMaze && mazeData && last) {
        const hitRadius = Math.max(6, wireWidth / 2 + mazeWallWidth / 2 + 4);
        const resolved = resolveMazeMove(last.x, last.y, rawP.x, rawP.y, mazeData.wallSegments, hitRadius);
        p = { x: resolved.x, y: resolved.y };
        resolvedTrail = resolved.trail;
      }
      setCursorStage(p);
      if (resolvedTrail && resolvedTrail.length > 0) {
        resolvedTrail.forEach((tp) => {
          const curLast = pointsRef[pointsRef.length - 1];
          if (!curLast || Math.hypot(tp.x - curLast.x, tp.y - curLast.y) >= 3) {
            pointsRef.push(tp);
          }
        });
      } else if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 4) {
        pointsRef.push({ x: p.x, y: p.y });
      }
      setDraggingWire({ x: p.x, y: p.y, points: [...pointsRef] });
      const hovered = findSlotAtPoint(p);
      setHoveredItemId(hovered ? hovered.item.id : null);

      // In Boss/Rescue mini-mover modes, wait until path drawing finishes before moving mini character
      if (usesMiniMover) return;

      // Immediate triggers on contact for traps (rescue mode)
      if (hovered?.slotRole === 'trap') {
        cleanup();
        setDraggingWire(null);
        setHoveredItemId(null);
        triggerTrapHit(hovered, pointsRef, p);
      }
    };

    const onUp = (ev) => {
      cleanup();
      const rawP = toStageCoords(ev.clientX, ev.clientY);
      const last = pointsRef[pointsRef.length - 1];
      let p = rawP;
      if (enableMaze && mazeData && last) {
        const hitRadius = Math.max(6, wireWidth / 2 + mazeWallWidth / 2 + 4);
        const resolved = resolveMazeMove(last.x, last.y, rawP.x, rawP.y, mazeData.wallSegments, hitRadius);
        p = { x: resolved.x, y: resolved.y };
      }
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 2) {
        pointsRef.push({ x: p.x, y: p.y });
      }
      const slot = findSlotAtPoint(p);
      setDraggingWire(null);
      setHoveredItemId(null);
      if (usesMiniMover) {
        startBossMoveAlongPath(pointsRef);
        return;
      }
      if (slot) {
        if (slot.slotRole === 'trap') {
          triggerTrapHit(slot, pointsRef, p);
        } else {
          startPullItem(slot, pointsRef);
        }
      } else if (Math.hypot(p.x - startAnchor.x, p.y - startAnchor.y) >= 18) {
        startRetractMissWire(pointsRef, p);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleDragMazeItem = (e, slot) => {
    if (is916Mode || !enableMaze || !mazeData || (editingTarget && editingTarget !== 'items')) return;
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
    setSelectedSlotId(slot.item.id);
    setEditingTarget('items');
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
    setSelectedSlotId(slot.item.id);
    setEditingTarget('items');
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
    clearIntroSoundTimers();
    if (pieceIntroStyle === 'off') {
      setIntroAnim(null);
      setIntroDone(true);
      return;
    }
    cancelAnimationFrame(introAnimRef.current);
    const hasRescue = stageLayout.itemSlots.some((s) => s.slotRole === 'rescue');
    const hasBoss = stageLayout.itemSlots.some((s) => s.slotRole === 'boss');
    const totalCount = Math.max(1, stageLayout.itemSlots.length);
    const rescueDelayMs = 900;
    const bossDelayMs = hasRescue ? 2450 : 900;
    const activeLines = dialogueEnabled ? dialogueLines.filter((l) => l.text?.trim()) : [];
    const activeDialogueCount = activeLines.length;
    const allItemsReadyMs = (hasBoss ? bossDelayMs : hasRescue ? rescueDelayMs : 0) + 850;
    const dialogueStartMs = allItemsReadyMs + 250;
    const dialogueStepMs = 1500;
    const dialogueShowMs = 2800;
    const dialogueEndMs =
      activeDialogueCount > 0 ? dialogueStartMs + (activeDialogueCount - 1) * dialogueStepMs + dialogueShowMs : 0;
    const totalMs = enableMaze || gameMode === 'rescue' ? Math.max(allItemsReadyMs, dialogueEndMs) + 150 : totalCount * 780;
    const startedAt = performance.now();
    setIntroDone(false);
    setIntroAnim({ elapsedMs: 0 });

    if (soundEnabled && (enableMaze || gameMode === 'rescue')) {
      playMarioIntroItemsSound();
      if (hasRescue) {
        introSoundTimersRef.current.push(setTimeout(() => playMarioIntroRescueSound(), rescueDelayMs));
      }
      if (hasBoss) {
        introSoundTimersRef.current.push(setTimeout(() => playMarioIntroBossSound(), bossDelayMs));
      }
      activeLines.forEach((line, idx) => {
        introSoundTimersRef.current.push(
          setTimeout(() => playMarioDialogueBlip(line.speaker), dialogueStartMs + idx * dialogueStepMs)
        );
      });
    }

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
  }, [pieceIntroStyle, stageLayout.itemSlots, enableMaze, gameMode, dialogueEnabled, dialogueLines, soundEnabled, clearIntroSoundTimers]);

  useEffect(() => {
    if (!is916Mode) {
      clearIntroSoundTimers();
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
      const tag = (e.target?.tagName || '').toUpperCase();
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;
      if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key.toLowerCase() === 'r' || e.code === 'KeyR')) {
        e.preventDefault();
        resetGame();
      }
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
      cancelAnimationFrame(shatterAnimRef.current);
    };
  }, []);

  const handleDragHeartBar = (e) => {
    if (is916Mode || !stageArrangeMode) return;
    e.preventDefault();
    e.stopPropagation();
    const startPt = toStageCoords(e.clientX, e.clientY);
    const initX = heartPos.x;
    const initY = heartPos.y;
    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      setHeartPos({
        x: Math.max(48, Math.min(492, Math.round(initX + (pt.x - startPt.x)))),
        y: Math.max(20, Math.min(940, Math.round(initY + (pt.y - startPt.y)))),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const [dragUploadZone, setDragUploadZone] = useState(null);

  const makeImageDropProps = (zoneId, onFile) => ({
    onDragEnter: (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        if (dragUploadZone !== zoneId) setDragUploadZone(zoneId);
      }
    },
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
      } else {
        setDragUploadZone(null);
      }
    },
  });

  const handleDragDialogueBubble = (e, offsetKey) => {
    if (is916Mode || !stageArrangeMode) return;
    e.preventDefault();
    e.stopPropagation();
    const startPt = toStageCoords(e.clientX, e.clientY);
    const curOff = dialogueOffsets[offsetKey] || { dx: 0, dy: 0 };
    const onMove = (ev) => {
      const pt = toStageCoords(ev.clientX, ev.clientY);
      setDialogueOffsets((prev) => ({
        ...prev,
        [offsetKey]: {
          dx: Math.round(curOff.dx + (pt.x - startPt.x)),
          dy: Math.round(curOff.dy + (pt.y - startPt.y)),
        },
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleUploadBaseChar = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.baseChar, file);
    setBaseCharImg(url);
    resetGame();
  };

  const handleUploadMiniChar = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.miniChar, file);
    setMiniCharImg(url);
  };

  const handleUploadDefeatedChar = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.defeatedChar, file);
    setDefeatedCharImg(url);
  };

  const handleUploadRescueImg = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.rescue, file);
    setRescueTargetImg(url);
  };

  const handleUploadBossImg = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.boss, file);
    setBossImg(url);
  };

  const handleUploadWinImg = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.win, file);
    setWinImg(url);
  };

  const handleUploadLoseImg = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.lose, file);
    setLoseImg(url);
  };

  const getRescueSubType = (it) => {
    if (!it || it.kind === 'boss') return null;
    if (it.kind === 'reward') return `reward_${it.rewardEffect || 'lv'}`;
    return `trap_${it.trapEffect || 'hp'}`;
  };

  const getRescueDefaultItemImg = (it) => {
    if (!it) return null;
    if (it.kind === 'boss') {
      const bossList = items.filter((x) => x.kind === 'boss');
      const bIdx = Math.max(0, bossList.findIndex((x) => x.id === it.id));
      return RESCUE_BOSS_PRESETS[bIdx % Math.max(1, RESCUE_BOSS_PRESETS.length)] || bossImg;
    }
    const sub = getRescueSubType(it);
    return (sub && DEFAULT_SUBTYPE_IMGS[sub]) || null;
  };

  const applyItemImageWithSync = (id, url, fileToSave = null, presetId = null) => {
    const targetItem = items.find((x) => x.id === id);
    const subType = gameMode === 'rescue' ? getRescueSubType(targetItem) : null;
    const matchingIds = subType
      ? items.filter((x) => getRescueSubType(x) === subType).map((x) => x.id)
      : [id];

    setItemImgUrls((prev) => {
      const next = { ...prev };
      matchingIds.forEach((mid) => {
        next[mid] = url;
      });
      return next;
    });

    setItemPresetIds((prev) => {
      const next = { ...prev };
      matchingIds.forEach((mid) => {
        if (presetId) next[mid] = presetId;
        else delete next[mid];
      });
      return next;
    });

    matchingIds.forEach((mid) => {
      if (fileToSave) {
        saveLocalImage(storageKeys.itemImg(mid), fileToSave);
      } else {
        removeLocalImage(storageKeys.itemImg(mid));
      }
    });
  };

  const handleUploadItemImg = async (id, file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.itemImg(id), file);
    applyItemImageWithSync(id, url, file);
  };

  const handleUploadResultCharImg = async (id, file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.resultChar(id), file);
    setResultCharUrls((prev) => ({ ...prev, [id]: url }));
  };

  const handleUploadHand = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = await saveLocalImage(storageKeys.hand, file);
    setCustomHandUrl(url);
    setHandType('custom');
    triggerHandPreview();
  };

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
                <h2 className="text-sm font-extrabold text-white leading-tight">{featureTitle}</h2>
                <p className="text-[10px] text-slate-400 truncate">{featureSubtitle}</p>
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

          <div className="grid grid-cols-2 gap-1.5 shrink-0">
            <button
              type="button"
              onClick={resetImagesToDefault}
              title="Đặt lại toàn bộ hình ảnh về mặc định ban đầu"
              className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImageIcon size={13} /> Đặt lại ảnh
            </button>
            <button
              type="button"
              onClick={resetGame}
              className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-sky-300 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={13} /> Chơi lại
            </button>
          </div>

          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0">
            <div className="p-3.5 pb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ImageIcon size={15} className="text-sky-400" /> 1. Nhân Vật & Vật Phẩm
              </span>
            </div>

            <div className="p-3.5 pt-1 flex flex-col gap-3 text-xs">
              {/* Base Character (Left) & Moving Mini Character (Right in Boss/Rescue mode) */}
              <div className={`grid ${gameMode === 'boss' || gameMode === 'rescue' ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                <div
                  {...makeImageDropProps('base_char', handleUploadBaseChar)}
                  className={`relative flex items-center gap-1.5 rounded-xl border border-dashed p-2 transition-colors cursor-pointer ${
                    dragUploadZone === 'base_char'
                      ? 'bg-sky-500/20 border-sky-400 ring-2 ring-sky-400/50'
                      : 'bg-slate-800/80 border-slate-600 hover:border-sky-400'
                  }`}
                >
                  <img src={baseCharImg} alt="Nhân vật gốc" className="w-10 h-10 rounded-lg object-contain bg-slate-950/60 border border-slate-700 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-bold text-sky-300 leading-tight truncate">Nhân vật ban đầu</div>
                    <div className="text-[9px] text-slate-400 mt-0.5 truncate">
                      {gameMode === 'boss' || gameMode === 'rescue' ? 'Ảnh lớn ở dưới' : 'Tải / kéo ảnh gốc'}
                    </div>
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
                  <button
                    type="button"
                    onClick={(e) => openPresetPicker(e, 'single', 'base_char')}
                    onPointerDown={(e) => e.stopPropagation()}
                    title="Chọn từ ảnh mẫu có sẵn"
                    className="relative z-10 px-1.5 py-1 rounded-md bg-slate-950/90 hover:bg-sky-600 text-sky-300 hover:text-white text-[10px] font-bold cursor-pointer border border-slate-600 shrink-0"
                  >
                    Mẫu
                  </button>
                </div>

                {(gameMode === 'boss' || gameMode === 'rescue') && (
                  <div
                    {...makeImageDropProps('mini_char', handleUploadMiniChar)}
                    className={`relative flex items-center gap-1.5 rounded-xl border border-dashed p-2 transition-colors cursor-pointer ${
                      dragUploadZone === 'mini_char'
                        ? 'bg-emerald-500/20 border-emerald-400 ring-2 ring-emerald-400/50'
                        : 'bg-slate-800/80 border-slate-600 hover:border-emerald-400'
                    }`}
                  >
                    {miniCharImg ? (
                      <img src={miniCharImg} alt="Nhân vật di chuyển" className="w-10 h-10 rounded-lg object-contain bg-slate-950/60 border border-slate-700 shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-950/60 border border-slate-700 grid place-items-center text-base shrink-0">
                        🏃
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] font-bold text-emerald-300 leading-tight truncate">Nhân vật di chuyển</div>
                      <div className="text-[9px] text-slate-400 mt-0.5 truncate">{miniCharImg ? 'Bấm để đổi' : 'Cửa mê cung'}</div>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="absolute inset-0 opacity-0 cursor-pointer"
                      onChange={(e) => {
                        handleUploadMiniChar(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={(e) => openPresetPicker(e, 'single', 'mini_char')}
                      onPointerDown={(e) => e.stopPropagation()}
                      title="Chọn từ ảnh mẫu có sẵn"
                      className="relative z-10 px-1.5 py-1 rounded-md bg-slate-950/90 hover:bg-sky-600 text-sky-300 hover:text-white text-[10px] font-bold cursor-pointer border border-slate-600 shrink-0"
                    >
                      Mẫu
                    </button>
                  </div>
                )}
              </div>

              {gameMode === 'rescue' && (
                <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-300">
                      🎭 Ảnh nhân vật theo Lv ({lvCharSlots.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddLvCharSlot}
                      className="px-2 py-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold cursor-pointer shadow shrink-0"
                    >
                      + Thêm Lv
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {lvCharSlots.map((lvId, idx) => {
                      const url = lvCharUrls[lvId];
                      return (
                        <div
                          key={lvId}
                          {...makeImageDropProps(`lv_${lvId}`, (file) => handleUploadLvChar(lvId, file))}
                          className={`relative aspect-square rounded-xl border border-dashed flex items-center justify-center overflow-hidden cursor-pointer transition-colors ${
                            dragUploadZone === `lv_${lvId}`
                              ? 'bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/50'
                              : 'bg-slate-800/80 border-amber-500/40 hover:border-amber-400'
                          }`}
                          title={`Ảnh khi đạt Lv ${idx + 1}`}
                        >
                          {url ? (
                            <img src={url} alt="" className="w-full h-full object-contain p-1.5" />
                          ) : (
                            <span className="text-[11px] font-bold text-slate-400">Lv {idx + 1}</span>
                          )}
                          <span className="absolute top-1 left-1 px-1 rounded bg-slate-950/80 text-[9px] font-bold text-amber-300 pointer-events-none">
                            Lv {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => openPresetPicker(e, 'lv', lvId)}
                            title="Chọn từ ảnh mẫu có sẵn"
                            className="absolute bottom-1 inset-x-1 z-10 py-1 rounded-md bg-slate-950/90 hover:bg-sky-600 text-sky-300 hover:text-white text-[11px] leading-tight font-bold cursor-pointer border border-slate-600 shadow text-center"
                          >
                            Mẫu
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveLvCharSlot(lvId);
                            }}
                            title="Xóa mốc Lv này"
                            className="absolute top-1 right-1 z-10 w-4 h-4 rounded-full bg-slate-950/85 hover:bg-rose-600 text-slate-200 hover:text-white text-[10px] font-bold grid place-items-center cursor-pointer"
                          >
                            ×
                          </button>
                          <input
                            type="file"
                            accept="image/*"
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            onChange={(e) => {
                              handleUploadLvChar(lvId, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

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

              {/* Special Assets for Rescue & Boss Modes */}
              {(gameMode === 'rescue' || gameMode === 'boss') && (
                <div className="flex flex-col gap-2 rounded-xl bg-slate-800/60 border border-slate-700/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-300">
                      {gameMode === 'boss' ? '🆘 Nhân vật cứu, Boss & Kết quả' : '🆘 Nhân vật cần cứu & Kết quả'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRescueTarget((v) => !v)}
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold cursor-pointer shrink-0 ${
                        showRescueTarget
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-800 border-slate-600 text-slate-400'
                      }`}
                    >
                      {showRescueTarget ? 'Đang bật' : 'Đang tắt'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {/* Rescue Target */}
                    <div
                      {...makeImageDropProps('rescue_target', handleUploadRescueImg)}
                      className={`col-span-2 relative flex items-center justify-center gap-2 rounded-lg border border-dashed p-1.5 cursor-pointer transition-colors ${
                        dragUploadZone === 'rescue_target'
                          ? 'bg-emerald-500/20 border-emerald-400 ring-2 ring-emerald-400/50'
                          : 'bg-slate-900/80 border-slate-600 hover:border-emerald-400'
                      }`}
                    >
                      {rescueTargetImg ? (
                        <img src={rescueTargetImg} alt="Cần cứu" className="w-8 h-8 rounded object-contain bg-slate-950 shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded bg-slate-800 grid place-items-center text-sm shrink-0">🆘</div>
                      )}
                      <div className="min-w-0 text-center">
                        <div className="text-[10px] font-bold text-emerald-300 truncate">Người cần cứu</div>
                        <div className="text-[9px] text-slate-400 truncate">{rescueTargetImg ? 'Bấm để đổi' : 'Tải / kéo ảnh'}</div>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        onChange={(e) => {
                          handleUploadRescueImg(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={(e) => openPresetPicker(e, 'single', 'rescue_target')}
                        onPointerDown={(e) => e.stopPropagation()}
                        title="Chọn từ ảnh mẫu có sẵn"
                        className="relative z-10 px-2 py-1 rounded-md bg-slate-950/90 hover:bg-sky-600 text-sky-300 hover:text-white text-[10px] font-bold cursor-pointer border border-slate-600 shrink-0"
                      >
                        Mẫu
                      </button>
                    </div>

                    {/* Win Image (Left) */}
                    <div
                      {...makeImageDropProps('win_img', handleUploadWinImg)}
                      className={`relative flex items-center gap-1.5 rounded-lg border border-dashed p-1.5 cursor-pointer transition-colors ${
                        dragUploadZone === 'win_img'
                          ? 'bg-sky-500/20 border-sky-400 ring-2 ring-sky-400/50'
                          : 'bg-slate-900/80 border-slate-600 hover:border-sky-400'
                      }`}
                    >
                      {winImg ? (
                        <img src={winImg} alt="Thắng" className="w-8 h-8 rounded object-contain bg-slate-950 shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded bg-slate-800 grid place-items-center text-sm shrink-0">🏆</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold text-sky-300 truncate">Ảnh nhân vật thắng</div>
                        <div className="text-[9px] text-slate-400 truncate">{winImg ? 'Bấm để đổi' : 'Tải / kéo ảnh'}</div>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        onChange={(e) => {
                          handleUploadWinImg(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={(e) => openPresetPicker(e, 'single', 'win_img')}
                        onPointerDown={(e) => e.stopPropagation()}
                        title="Chọn từ ảnh mẫu có sẵn"
                        className="relative z-10 px-1.5 py-1 rounded-md bg-slate-950/90 hover:bg-sky-600 text-sky-300 hover:text-white text-[10px] font-bold cursor-pointer border border-slate-600 shrink-0"
                      >
                        Mẫu
                      </button>
                    </div>

                    {/* Defeated Character Image (Right) */}
                    <div
                      {...makeImageDropProps('defeated_char', handleUploadDefeatedChar)}
                      className={`relative flex items-center gap-1.5 rounded-lg border border-dashed p-1.5 cursor-pointer transition-colors ${
                        dragUploadZone === 'defeated_char'
                          ? 'bg-rose-500/20 border-rose-400 ring-2 ring-rose-400/50'
                          : 'bg-slate-900/80 border-slate-600 hover:border-rose-400'
                      }`}
                    >
                      {defeatedCharImg ? (
                        <img src={defeatedCharImg} alt="Bị thua" className="w-8 h-8 rounded object-contain bg-slate-950 shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded bg-slate-800 grid place-items-center text-sm shrink-0">😵</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold text-rose-300 truncate">Ảnh nhân vật thua</div>
                        <div className="text-[9px] text-slate-400 truncate">{defeatedCharImg ? 'Bấm để đổi' : 'Tải / kéo ảnh'}</div>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        onChange={(e) => {
                          handleUploadDefeatedChar(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={(e) => openPresetPicker(e, 'single', 'defeated_char')}
                        onPointerDown={(e) => e.stopPropagation()}
                        title="Chọn từ ảnh mẫu có sẵn"
                        className="relative z-10 px-1.5 py-1 rounded-md bg-slate-950/90 hover:bg-sky-600 text-sky-300 hover:text-white text-[10px] font-bold cursor-pointer border border-slate-600 shrink-0"
                      >
                        Mẫu
                      </button>
                    </div>

                    {/* Boss Asset (Boss mode only) */}
                    {gameMode === 'boss' && (
                      <div
                        {...makeImageDropProps('boss_img', handleUploadBossImg)}
                        className={`relative flex items-center gap-1.5 rounded-lg border border-dashed p-1.5 cursor-pointer transition-colors ${
                          dragUploadZone === 'boss_img'
                            ? 'bg-rose-500/20 border-rose-400 ring-2 ring-rose-400/50'
                            : 'bg-slate-900/80 border-slate-600 hover:border-rose-400'
                        }`}
                      >
                        {bossImg ? (
                          <img src={bossImg} alt="Boss" className="w-8 h-8 rounded object-contain bg-slate-950 shrink-0" />
                        ) : (
                          <div className="w-8 h-8 rounded bg-slate-800 grid place-items-center text-sm shrink-0">👹</div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-bold text-rose-300 truncate">Ảnh Boss</div>
                          <div className="text-[9px] text-slate-400 truncate">{bossImg ? 'Bấm để đổi' : 'Tải / kéo ảnh'}</div>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          className="absolute inset-0 opacity-0 cursor-pointer"
                          onChange={(e) => {
                            handleUploadBossImg(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </div>
                    )}

                  </div>

                  {/* Heart Bar Position Presets */}
                  <div className="flex flex-col gap-1 pt-1 border-t border-slate-700/70">
                    <span className="text-[10px] text-slate-400">Chế độ mạng (Thanh máu)</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUseThreeHearts(true);
                          setHearts(3);
                        }}
                        className={`py-1 px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          useThreeHearts
                            ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        ❤️ 3 thanh máu
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUseThreeHearts(false);
                          setHearts(1);
                        }}
                        className={`py-1 px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          !useThreeHearts
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        💀 Game 1 mạng
                      </button>
                    </div>
                  </div>
                  {useThreeHearts && (
                  <div className="flex flex-col gap-1 pt-1 border-t border-slate-700/70">
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span>Vị trí thanh máu (hoặc kéo trên sân khấu)</span>
                      <span className="font-mono text-sky-300">{heartPos.x}, {heartPos.y}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { label: 'Trên trái', x: 76, y: 26 },
                        { label: 'Trên giữa', x: 270, y: 26 },
                        { label: 'Trên phải', x: 464, y: 26 },
                        { label: 'Dưới cùng', x: 270, y: 928 },
                      ].map((pos) => {
                        const active = Math.abs(heartPos.x - pos.x) <= 4 && Math.abs(heartPos.y - pos.y) <= 4;
                        return (
                          <button
                            key={pos.label}
                            type="button"
                            onClick={() => setHeartPos({ x: pos.x, y: pos.y })}
                            className={`py-1 px-1 rounded-lg border text-[9px] font-bold cursor-pointer ${
                              active
                                ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                                : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  )}
                </div>
              )}

              {gameMode === 'rescue' && (
                <div className="rounded-xl bg-slate-800/50 border border-slate-700/80 p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-sky-300">💬 Lời thoại nhân vật ({dialogueLines.length})</span>
                    <div className="flex items-center gap-1">
                      {dialogueEnabled && (
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueLines((prev) => {
                              const lastLine = prev[prev.length - 1];
                              const nextSpeaker = lastLine?.speaker || 'hero';
                              const nextTail = lastLine?.tailAlign || dialogueTailBySpeaker[nextSpeaker] || 'center';
                              return [
                                ...prev,
                                {
                                  id: `dlg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                  speaker: nextSpeaker,
                                  tailAlign: nextTail,
                                  text: '',
                                },
                              ];
                            })
                          }
                          className="px-2 py-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          + Thêm
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDialogueEnabled((v) => !v)}
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold cursor-pointer shrink-0 ${
                          dialogueEnabled
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-slate-800 border-slate-600 text-slate-400'
                        }`}
                      >
                        {dialogueEnabled ? 'Đang bật' : 'Đang tắt'}
                      </button>
                    </div>
                  </div>
                  {dialogueEnabled && (
                    <div className="flex flex-col gap-1.5">
                      {dialogueLines.map((line, idx) => (
                        <div
                          key={line.id}
                          draggable
                          onDragStart={() => setDragDialogueIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragDialogueIdx === null || dragDialogueIdx === idx) return;
                            setDialogueLines((prev) => {
                              const next = [...prev];
                              const [moved] = next.splice(dragDialogueIdx, 1);
                              next.splice(idx, 0, moved);
                              return next;
                            });
                            setDragDialogueIdx(null);
                          }}
                          onDragEnd={() => setDragDialogueIdx(null)}
                          className={`flex flex-col gap-1 rounded-lg bg-slate-900/90 border p-1.5 transition-colors ${
                            dragDialogueIdx === idx ? 'border-sky-400 opacity-60' : 'border-slate-700/80'
                          }`}
                        >
                          <div className="flex items-center gap-1">
                          <span className="text-[9px] font-mono text-slate-400 px-0.5 cursor-grab shrink-0" title="Kéo để đổi thứ tự">
                            #{idx + 1}
                          </span>
                          <select
                            value={line.speaker}
                            onChange={(e) => {
                              const nextSpeaker = e.target.value;
                              const syncedTail = dialogueTailBySpeaker[nextSpeaker] || 'center';
                              setDialogueLines((prev) =>
                                prev.map((it) => (it.id === line.id ? { ...it, speaker: nextSpeaker, tailAlign: syncedTail } : it))
                              );
                            }}
                            className={`bg-slate-800 border border-slate-700 rounded px-1 py-0.5 text-[10px] font-bold outline-none shrink-0 ${
                              line.speaker === 'boss'
                                ? 'text-rose-300'
                                : line.speaker === 'rescue'
                                  ? 'text-emerald-300'
                                  : 'text-sky-300'
                            }`}
                          >
                            <option value="hero">Nhân vật</option>
                            <option value="boss">Boss</option>
                            <option value="rescue">Cần cứu</option>
                          </select>
                          <input
                            type="text"
                            value={line.text}
                            onChange={(e) =>
                              setDialogueLines((prev) =>
                                prev.map((it) => (it.id === line.id ? { ...it, text: e.target.value } : it))
                              )
                            }
                            placeholder="Nhập lời thoại..."
                            className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-950/70 border border-slate-700/80 text-[11px] text-slate-100 outline-none focus:border-sky-400"
                          />
                          <div className="flex flex-col shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                setDialogueLines((prev) => {
                                  if (idx <= 0) return prev;
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                })
                              }
                              className="text-[8px] leading-none text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer px-0.5"
                              title="Lên"
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              disabled={idx === dialogueLines.length - 1}
                              onClick={() =>
                                setDialogueLines((prev) => {
                                  if (idx >= prev.length - 1) return prev;
                                  const next = [...prev];
                                  [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                  return next;
                                })
                              }
                              className="text-[8px] leading-none text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer px-0.5"
                              title="Xuống"
                            >
                              ▼
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDialogueLines((prev) => prev.filter((it) => it.id !== line.id))}
                            className="text-[11px] font-bold text-slate-400 hover:text-rose-400 px-1 cursor-pointer shrink-0"
                            title="Xóa câu thoại"
                          >
                            ×
                          </button>
                          </div>
                          <div className="flex items-center justify-between gap-1 pl-4">
                            <span className="text-[9px] text-slate-400">Góc nhọn:</span>
                            <div className="grid grid-cols-3 gap-1 flex-1 max-w-[165px]">
                              {[
                                { id: 'left', label: 'Trái' },
                                { id: 'center', label: 'Giữa' },
                                { id: 'right', label: 'Phải' },
                              ].map((opt) => {
                                const curTail = line.tailAlign || dialogueTailBySpeaker[line.speaker] || 'center';
                                const active = curTail === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      setDialogueTailBySpeaker((prev) => ({ ...prev, [line.speaker]: opt.id }));
                                      setDialogueLines((prev) =>
                                        prev.map((it) => (it.speaker === line.speaker ? { ...it, tailAlign: opt.id } : it))
                                      );
                                    }}
                                    className={`py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
                                      active
                                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                                        : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ))}
                      <div className="flex flex-col gap-1 pt-0.5">
                        <div className="flex justify-between items-center text-[10px] text-slate-300">
                          <span>Cỡ chữ thoại</span>
                          <div className="flex items-center gap-1.5">
                            {Object.keys(dialogueOffsets).length > 0 && (
                              <button
                                type="button"
                                onClick={() => setDialogueOffsets({})}
                                className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[9px] text-slate-200 font-semibold cursor-pointer"
                              >
                                Đặt lại vị trí
                              </button>
                            )}
                            <span className="font-mono text-sky-300">{dialogueScalePct}%</span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={70}
                          max={150}
                          value={dialogueScalePct}
                          onChange={(e) => setDialogueScalePct(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {gameMode === 'rescue' ? (
                <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-800">
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-sky-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncSameTypeImages}
                      onChange={(e) => setSyncSameTypeImages(e.target.checked)}
                      className="accent-sky-400 cursor-pointer"
                    />
                    <span>🔄 Đồng bộ ảnh theo từng loại bẫy / thưởng</span>
                  </label>
                  {[
                    { kind: 'penalty', title: '💣 Cạm bẫy (Nổ)', icon: '💣', accent: 'border-rose-500/40 hover:border-rose-400', list: items.filter((x) => x.kind !== 'boss' && x.kind !== 'reward') },
                    { kind: 'boss', title: '👹 Boss (Đánh khói)', icon: '👹', accent: 'border-amber-500/40 hover:border-amber-400', list: items.filter((x) => x.kind === 'boss') },
                    { kind: 'reward', title: '🎁 Ô thưởng', icon: '🎁', accent: 'border-emerald-500/40 hover:border-emerald-400', list: items.filter((x) => x.kind === 'reward') },
                  ].map((group) => (
                    <div key={group.kind} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-200">
                          {group.title} ({group.list.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddItem(group.kind)}
                          className="px-2 py-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold cursor-pointer shadow shrink-0"
                        >
                          + Thêm
                        </button>
                      </div>
                      {group.list.length === 0 ? (
                        <div className="text-[10px] text-slate-500 italic py-1">Chưa có mục nào — bấm + Thêm</div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          {group.list.map((it, gIdx) => {
                            const itemUrl = itemImgUrls[it.id] || getRescueDefaultItemImg(it);
                            return (
                              <div
                                key={it.id}
                                {...makeImageDropProps(`group_item_${it.id}`, (file) => handleUploadItemImg(it.id, file))}
                                className={`relative aspect-square rounded-xl border border-dashed flex items-center justify-center overflow-hidden cursor-pointer transition-colors ${
                                  dragUploadZone === `group_item_${it.id}`
                                    ? 'bg-sky-500/20 border-sky-400 ring-2 ring-sky-400/50'
                                    : `bg-slate-800/80 ${group.accent}`
                                }`}
                                title="Bấm hoặc kéo thả ảnh"
                              >
                                {itemUrl ? (
                                  <img src={itemUrl} alt="" className="w-full h-full object-contain p-1.5 pb-8" />
                                ) : (
                                  <span className="text-xl pb-4">{group.icon}</span>
                                )}
                                <span className="absolute top-1 left-1 px-1 rounded bg-slate-950/80 text-[9px] font-bold text-slate-300 pointer-events-none">
                                  #{gIdx + 1}
                                </span>
                                {group.kind === 'boss' && (
                                  <button
                                    type="button"
                                    onClick={(e) => openPresetPicker(e, 'item', it.id)}
                                    title="Chọn từ ảnh mẫu có sẵn"
                                    className="absolute top-1 right-6 z-10 px-1 rounded bg-slate-950/85 hover:bg-sky-600 text-sky-300 hover:text-white text-[8px] font-bold cursor-pointer border border-slate-700"
                                  >
                                    Mẫu
                                  </button>
                                )}
                                {items.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemoveItem(it.id);
                                    }}
                                    title="Xóa mục này"
                                    className="absolute top-1 right-1 z-10 w-4 h-4 rounded-full bg-slate-950/85 hover:bg-rose-600 text-slate-200 hover:text-white text-[10px] font-bold grid place-items-center cursor-pointer"
                                  >
                                    ×
                                  </button>
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="absolute inset-0 opacity-0 cursor-pointer"
                                  onChange={(e) => {
                                    handleUploadItemImg(it.id, e.target.files?.[0]);
                                    e.target.value = '';
                                  }}
                                />
                                {group.kind === 'penalty' && (
                                  <div className="absolute inset-x-1 bottom-1 z-10 grid grid-cols-2 gap-1">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const nextEff = (it.trapEffect || 'hp') === 'hp' ? 'lv' : 'hp';
                                        const targetKey = `trap_${nextEff}`;
                                        const peer = items.find((x) => x.id !== it.id && getRescueSubType(x) === targetKey && itemImgUrls[x.id]);
                                        const nextUrl = peer ? itemImgUrls[peer.id] : DEFAULT_SUBTYPE_IMGS[targetKey];
                                        const nextPid = peer ? itemPresetIds[peer.id] : DEFAULT_SUBTYPE_PRESET_IDS[targetKey];
                                        if (nextUrl) {
                                          setItemImgUrls((u) => ({ ...u, [it.id]: nextUrl }));
                                        }
                                        removeLocalImage(storageKeys.itemImg(it.id));
                                        setItemPresetIds((u) => {
                                          const n = { ...u };
                                          if (nextPid) n[it.id] = nextPid;
                                          else delete n[it.id];
                                          return n;
                                        });
                                        setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, trapEffect: nextEff } : x)));
                                      }}
                                      onPointerDown={(e) => e.stopPropagation()}
                                      title="Bấm để đổi tác dụng bẫy: Trừ 1 máu hoặc Trừ 1 Lv"
                                      className={`w-full h-6 px-1 rounded-md text-[10px] leading-none font-bold cursor-pointer border flex items-center justify-center ${
                                        (it.trapEffect || 'hp') === 'lv'
                                          ? 'bg-amber-500/90 border-amber-300 text-slate-950'
                                          : 'bg-rose-600/90 border-rose-300 text-white'
                                      }`}
                                    >
                                      {(it.trapEffect || 'hp') === 'lv' ? 'Lv' : '❤️'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => openPresetPicker(e, 'item', it.id)}
                                      onPointerDown={(e) => e.stopPropagation()}
                                      title="Chọn từ ảnh mẫu có sẵn"
                                      className="w-full h-6 px-1 rounded-md bg-slate-700/95 hover:bg-sky-600 text-slate-100 hover:text-white text-[10px] leading-none font-bold cursor-pointer border border-slate-400/80 flex items-center justify-center"
                                    >
                                      Mẫu
                                    </button>
                                  </div>
                                )}
                                {group.kind === 'reward' && (
                                  <div className="absolute inset-x-1 bottom-1 z-10 grid grid-cols-2 gap-1">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const nextEff = (it.rewardEffect || 'lv') === 'lv' ? 'hp' : 'lv';
                                        const targetKey = `reward_${nextEff}`;
                                        const peer = items.find((x) => x.id !== it.id && getRescueSubType(x) === targetKey && itemImgUrls[x.id]);
                                        const nextUrl = peer ? itemImgUrls[peer.id] : DEFAULT_SUBTYPE_IMGS[targetKey];
                                        const nextPid = peer ? itemPresetIds[peer.id] : DEFAULT_SUBTYPE_PRESET_IDS[targetKey];
                                        if (nextUrl) {
                                          setItemImgUrls((u) => ({ ...u, [it.id]: nextUrl }));
                                        }
                                        removeLocalImage(storageKeys.itemImg(it.id));
                                        setItemPresetIds((u) => {
                                          const n = { ...u };
                                          if (nextPid) n[it.id] = nextPid;
                                          else delete n[it.id];
                                          return n;
                                        });
                                        setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, rewardEffect: nextEff } : x)));
                                      }}
                                      onPointerDown={(e) => e.stopPropagation()}
                                      title="Bấm để đổi tác dụng thưởng: +1 Lv hoặc +1 Máu"
                                      className={`w-full h-6 px-1 rounded-md text-[10px] leading-none font-bold cursor-pointer border flex items-center justify-center ${
                                        (it.rewardEffect || 'lv') === 'hp'
                                          ? 'bg-emerald-500/90 border-emerald-300 text-slate-950'
                                          : 'bg-sky-500/90 border-sky-300 text-slate-950'
                                      }`}
                                    >
                                      {(it.rewardEffect || 'lv') === 'hp' ? '❤️' : 'Lv'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => openPresetPicker(e, 'item', it.id)}
                                      onPointerDown={(e) => e.stopPropagation()}
                                      title="Chọn từ ảnh mẫu có sẵn"
                                      className="w-full h-6 px-1 rounded-md bg-slate-700/95 hover:bg-sky-600 text-slate-100 hover:text-white text-[10px] leading-none font-bold cursor-pointer border border-slate-400/80 flex items-center justify-center"
                                    >
                                      Mẫu
                                    </button>
                                  </div>
                                )}
                                {group.kind === 'boss' && (
                                  <label
                                    onClick={(e) => e.stopPropagation()}
                                    onPointerDown={(e) => e.stopPropagation()}
                                    className="absolute inset-x-1 bottom-1 z-10 flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-slate-950/90 border border-amber-500/40 text-[9px] font-bold text-amber-200"
                                    title="Số ô thưởng cần ăn để thắng Boss này"
                                  >
                                    <span>Cần</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={99}
                                      value={it.requiredLv ?? 3}
                                      onChange={(e) => {
                                        const val = Math.max(0, Math.min(99, Number(e.target.value) || 0));
                                        setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, requiredLv: val } : x)));
                                      }}
                                      className="w-8 bg-slate-800 border border-slate-600 rounded px-1 text-center text-[9px] text-white outline-none"
                                    />
                                  </label>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
              <>
              {/* Item Count + Add Button */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <div className="flex flex-col">
                  <span className="text-[11px] text-slate-200 font-bold">
                    {gameMode === 'boss'
                      ? `⚔️ Nâng cấp (${items.length})`
                      : `🎁 Vật phẩm (${items.length})`}
                  </span>
                  {gameMode === 'boss' && (
                    <span className="text-[9px] text-amber-300/90">Nhặt đủ {items.length} mới thắng Boss</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleAddItem()}
                  className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer shadow shrink-0"
                >
                  + Thêm
                </button>
              </div>

              {/* Items List: Upload Item Image + Result Character Image + Reward/Penalty */}
              <div className="flex flex-col gap-2">
                {items.map((it, idx) => {
                  const isReward = it.kind !== 'penalty';
                  const itemUrl = itemImgUrls[it.id];
                  const resUrl = resultCharUrls[it.id];
                  const isTransformMode = gameMode === 'transform';
                  const showResultCharUpload = gameMode === 'transform' || gameMode === 'boss';
                  return (
                    <div
                      key={it.id}
                      className="rounded-xl bg-slate-800/70 border border-slate-700/80 p-2 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold text-slate-200">
                          {gameMode === 'rescue'
                            ? `💣 Cạm bẫy #${idx + 1}`
                            : gameMode === 'boss'
                              ? `⬆️ Nâng cấp #${idx + 1}`
                              : `#${idx + 1} • ${it.label}`}
                        </span>
                        <div className="flex items-center gap-1">
                          {isTransformMode && (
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
                          )}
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
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.id)}
                            disabled={items.length <= 1}
                            title="Xóa mục này"
                            className="px-1.5 py-0.5 rounded bg-slate-700/70 hover:bg-rose-500/30 text-slate-300 hover:text-rose-200 disabled:opacity-30 text-[10px] font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      </div>

                      <div className={`grid ${showResultCharUpload ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                        {/* Upload Item Image */}
                        <div
                          {...makeImageDropProps(`item_${it.id}`, (file) => handleUploadItemImg(it.id, file))}
                          className={`relative flex items-center gap-1.5 rounded-lg border border-dashed p-1.5 cursor-pointer transition-colors ${
                            dragUploadZone === `item_${it.id}`
                              ? 'bg-sky-500/20 border-sky-400 ring-2 ring-sky-400/50'
                              : 'bg-slate-900/80 border-slate-600 hover:border-sky-400'
                          }`}
                        >
                          {itemUrl ? (
                            <img src={itemUrl} alt="" className="w-8 h-8 rounded object-contain bg-slate-950 shrink-0" />
                          ) : (
                            <div className="w-8 h-8 rounded bg-slate-800 grid place-items-center text-[10px] font-bold text-slate-400 shrink-0">
                              {gameMode === 'rescue' ? '💣' : gameMode === 'boss' ? '⬆️' : '?'}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] font-bold text-sky-300 truncate">
                              {gameMode === 'rescue' ? 'Ảnh cạm bẫy' : gameMode === 'boss' ? 'Ảnh nâng cấp' : 'Ảnh vật phẩm'}
                            </div>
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

                        {/* Upload Transformed Character Image (Transform & Boss modes) */}
                        {showResultCharUpload && (
                          <div
                            {...makeImageDropProps(`result_char_${it.id}`, (file) => handleUploadResultCharImg(it.id, file))}
                            className={`relative flex items-center gap-1.5 rounded-lg border border-dashed p-1.5 cursor-pointer transition-colors ${
                              dragUploadZone === `result_char_${it.id}`
                                ? 'bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/50'
                                : 'bg-slate-900/80 border-slate-600 hover:border-amber-400'
                            }`}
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
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              </>
              )}

              {gameMode === 'rescue' && presetPickerTarget && (
                <>
                  <div
                    className="fixed inset-0 z-[119]"
                    onClick={() => setPresetPickerTarget(null)}
                  />
                  <div
                    style={{ top: presetPickerTarget.top, left: presetPickerTarget.left, width: 240 }}
                    className="fixed z-[120] flex flex-col gap-1.5 rounded-xl bg-slate-900/98 backdrop-blur-md border border-sky-400/60 p-2.5 shadow-2xl"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-sky-300">🎨 Chọn ảnh mẫu</span>
                      <button
                        type="button"
                        onClick={() => setPresetPickerTarget(null)}
                        className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        Đóng ×
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {MAZE_RESCUE_PRESETS.map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          title={pr.label}
                          onClick={() => {
                            if (presetPickerTarget.scope === 'lv') {
                              removeLocalImage(`${storageNamespace || 'string_item_fetch'}_lv_char_${presetPickerTarget.id}`);
                              setLvCharPresetIds((prev) => ({ ...prev, [presetPickerTarget.id]: pr.id }));
                              setLvCharUrls((u) => ({ ...u, [presetPickerTarget.id]: pr.url }));
                            } else if (presetPickerTarget.scope === 'single') {
                              const targetId = presetPickerTarget.id;
                              setSinglePresetIds((prev) => ({ ...prev, [targetId]: pr.id }));
                              if (targetId === 'base_char') {
                                removeLocalImage(storageKeys.baseChar);
                                setBaseCharImg(pr.url);
                              } else if (targetId === 'mini_char') {
                                removeLocalImage(storageKeys.miniChar);
                                setMiniCharImg(pr.url);
                              } else if (targetId === 'rescue_target') {
                                removeLocalImage(storageKeys.rescue);
                                setRescueTargetImg(pr.url);
                              } else if (targetId === 'win_img') {
                                removeLocalImage(storageKeys.win);
                                setWinImg(pr.url);
                              } else if (targetId === 'defeated_char') {
                                removeLocalImage(storageKeys.defeatedChar);
                                setDefeatedCharImg(pr.url);
                              }
                            } else {
                              applyItemImageWithSync(presetPickerTarget.id, pr.url, null, pr.id);
                            }
                            setPresetPickerTarget(null);
                          }}
                          className="aspect-square rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-sky-400 p-1 cursor-pointer flex items-center justify-center"
                        >
                          <img src={pr.url} alt={pr.label} className="w-full h-full object-contain" />
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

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
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold text-slate-400">Kiểu mê cung</span>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'normal', label: 'Bình thường' },
                          { id: 'side_gate', label: 'Cổng ngách' },
                          { id: 'spiral_multi', label: 'Nhiều đường' },
                        ].map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setMazeStyle(st.id);
                              setMazeCustomCells({});
                            }}
                            className={`py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                              mazeStyle === st.id
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                : 'bg-slate-900/70 border-slate-700 text-slate-300'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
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
            className="relative shrink-0 overflow-hidden"
            style={{
              width: 540,
              height: 960,
              cursor:
                gameMode === 'rescue' && pencilCursorEnabled && (is916Mode || !stageArrangeMode)
                  ? 'none'
                  : undefined,
              transform: (() => {
                let sx = 0;
                let sy = 0;
                if (shatterHeart && shatterHeart.progress < 0.65) {
                  const decay = 1 - shatterHeart.progress / 0.65;
                  sx = Math.sin(shatterHeart.progress * Math.PI * 14) * 9 * decay;
                  sy = Math.cos(shatterHeart.progress * Math.PI * 11) * 6 * decay;
                }
                const stageRotation = is916Mode ? (isPortraitStage ? 0 : -90) : pcStageRotation;
                return `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${stageScale}) rotate(${stageRotation}deg)`;
              })(),
              transformOrigin: 'center center',
              backgroundColor: bgMode === 'dark' ? '#111111' : bgMode === 'paper' ? '#ffffff' : '#0f172a',
              backgroundImage: bgMode === 'dark' ? `url(${darkTexture})` : undefined,
              backgroundSize: bgMode === 'dark' ? 'cover' : undefined,
              backgroundPosition: bgMode === 'dark' ? 'center' : undefined,
              borderRadius: is916Mode ? 0 : 18,
              boxShadow: is916Mode ? 'none' : '0 24px 60px rgba(0,0,0,0.65)',
            }}
          >
            {useThreeHearts && hearts === 1 && !gameOutcome && !collectedIds.includes('__rescue__') && (gameMode === 'rescue' || gameMode === 'boss') && (
              <div
                className="absolute inset-0 z-[47] pointer-events-none animate-pulse"
                style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  boxShadow: 'inset 0 0 80px rgba(220, 38, 38, 0.65)',
                }}
              />
            )}

            {shatterHeart && shatterHeart.progress < 0.72 && (() => {
              const flash = Math.pow(1 - shatterHeart.progress / 0.72, 1.4);
              return (
                <div
                  className="absolute inset-0 z-[48] pointer-events-none"
                  style={{
                    backgroundColor: `rgba(239, 68, 68, ${(0.24 * flash).toFixed(3)})`,
                    boxShadow: `inset 0 0 95px rgba(220, 38, 38, ${(0.85 * flash).toFixed(3)})`,
                  }}
                />
              );
            })()}
            {bgMode === 'stage' && <StageBackgroundOverlay />}

            {enableBluePanel && (
              <div
                onPointerDown={
                  !is916Mode && stageArrangeMode
                    ? (e) => {
                        e.stopPropagation();
                        setSelectedSlotId(null);
                        setEditingTarget('blue');
                      }
                    : undefined
                }
                className={`absolute z-[2] ${!is916Mode && stageArrangeMode ? 'cursor-pointer' : 'pointer-events-none'}`}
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
              alt="Character"
              draggable={false}
              onPointerDown={
                !is916Mode && stageArrangeMode
                  ? (e) => {
                      e.stopPropagation();
                      setSelectedSlotId(null);
                      setEditingTarget('char');
                    }
                  : undefined
              }
              className={`absolute select-none z-10 max-w-none max-h-none object-contain object-bottom transition-transform duration-200 ${!is916Mode && stageArrangeMode ? 'cursor-pointer' : 'pointer-events-none'} ${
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
                  gameOutcome === 'lose'
                    ? 'grayscale(100%) brightness(0.92)'
                    : gameOutcome === 'win'
                      ? 'drop-shadow(0 0 22px rgba(16,185,129,0.9))'
                      : charPopState === 'reward' && correctFx.glow
                        ? 'drop-shadow(0 0 14px rgba(16,185,129,0.8))'
                        : charPopState === 'penalty' && wrongFx.glow
                          ? 'drop-shadow(0 0 14px rgba(239,68,68,0.8))'
                          : undefined,
              }}
            />

            {/* CHARACTER DIALOGUE BUBBLES */}
            {dialogueEnabled && gameMode === 'rescue' && (!is916Mode || introAnim || !introDone) && (() => {
              const bubbleScale = dialogueScalePct / 100;
              const hasRescueSlot = stageLayout.itemSlots.some((s) => s.slotRole === 'rescue');
              const hasBossSlot = stageLayout.itemSlots.some((s) => s.slotRole === 'boss');
              const rescueDelayMs = 900;
              const bossDelayMs = hasRescueSlot ? 2450 : 900;
              const allItemsReadyMs = (hasBossSlot ? bossDelayMs : hasRescueSlot ? rescueDelayMs : 0) + 850;
              const dialogueStartMs = allItemsReadyMs + 250;
              const dialogueStepMs = 1500;
              const dialogueShowMs = 2800;
              const activeLines = dialogueLines.filter((l) => l.text?.trim());
              const speakerEntry = {};
              if (introAnim) {
                const elapsedIntro = introAnim.elapsedMs;
                activeLines.forEach((line, idx) => {
                  const start = dialogueStartMs + idx * dialogueStepMs;
                  const end = start + dialogueShowMs;
                  if (elapsedIntro >= start && elapsedIntro < end) {
                    speakerEntry[line.speaker] = { text: line.text.trim(), zIdx: 38 + idx };
                  }
                });
              } else {
                activeLines.forEach((line, idx) => {
                  speakerEntry[line.speaker] = { text: line.text.trim(), zIdx: 38 + idx };
                });
              }
              const bubbles = [];
              if (speakerEntry.hero && (isArrangingAll || !gameOutcome)) {
                bubbles.push({
                  key: 'hero',
                  offsetKey: 'hero',
                  text: speakerEntry.hero.text,
                  zIdx: speakerEntry.hero.zIdx,
                  x: Math.min(480, Math.max(60, stageLayout.charCx + stageLayout.charW * 0.24)),
                  y: Math.max(24, stageLayout.charTop + 6),
                  accent: 'border-slate-900 bg-white text-slate-900',
                });
              }
              stageLayout.itemSlots.forEach((slot) => {
                if (slot.slotRole === 'boss' && speakerEntry.boss) {
                  if (isArrangingAll || (!bossDefeated && !collectedIds.includes(slot.item.id) && !battleAnim && !gameOutcome)) {
                    bubbles.push({
                      key: `boss_${slot.item.id}`,
                      offsetKey: 'boss',
                      text: speakerEntry.boss.text,
                      zIdx: speakerEntry.boss.zIdx,
                      x: Math.min(480, Math.max(60, slot.cx)),
                      y: Math.max(22, slot.y - 4),
                      accent: 'border-rose-700 bg-white text-rose-900',
                    });
                  }
                } else if (slot.slotRole === 'rescue' && speakerEntry.rescue) {
                  if (isArrangingAll || (!collectedIds.includes('__rescue__') && !gameOutcome)) {
                    bubbles.push({
                      key: 'rescue',
                      offsetKey: 'rescue',
                      text: speakerEntry.rescue.text,
                      zIdx: speakerEntry.rescue.zIdx,
                      x: Math.min(480, Math.max(60, slot.cx)),
                      y: Math.max(22, slot.y - 4),
                      accent: 'border-emerald-700 bg-white text-emerald-900',
                    });
                  }
                }
              });
              const canDragBubble = !is916Mode && stageArrangeMode;
              return bubbles.map((b) => {
                const off = dialogueOffsets[b.offsetKey] || { dx: 0, dy: 0 };
                const tailAlign = dialogueTailBySpeaker[b.offsetKey] || 'center';
                const tailPosClass =
                  tailAlign === 'left'
                    ? 'left-3'
                    : tailAlign === 'right'
                      ? 'right-3'
                      : 'left-1/2 -translate-x-1/2';
                return (
                  <div
                    key={b.key}
                    onPointerDown={canDragBubble ? (e) => handleDragDialogueBubble(e, b.offsetKey) : undefined}
                    title={canDragBubble ? 'Kéo để đổi vị trí lời thoại' : undefined}
                    className={`absolute select-none ${
                      canDragBubble ? 'cursor-grab active:cursor-grabbing touch-none' : 'pointer-events-none'
                    }`}
                    style={{
                      zIndex: b.zIdx,
                      left: Math.min(510, Math.max(30, b.x + off.dx)),
                      top: Math.min(940, Math.max(24, b.y + off.dy)),
                      transform: `translate(-50%, -100%) scale(${bubbleScale})`,
                      transformOrigin: '50% 100%',
                    }}
                  >
                    <div className={`relative px-2 py-0.5 rounded-xl border-2 text-[11px] font-extrabold whitespace-nowrap shadow-md ${b.accent}`}>
                      {b.text}
                      <span className={`absolute ${tailPosClass} -bottom-1.5 w-2.5 h-2.5 bg-white border-r-2 border-b-2 border-inherit rotate-45`} />
                    </div>
                  </div>
                );
              });
            })()}

            {/* HEARTS HEALTH BAR (RESCUE & BOSS MODES) */}
            {(gameMode === 'rescue' || gameMode === 'boss') && useThreeHearts && (
              <div
                onPointerDown={(e) => {
                  if (!is916Mode && stageArrangeMode) {
                    setSelectedSlotId(null);
                    setEditingTarget('hearts');
                  }
                  handleDragHeartBar(e);
                }}
                title={!is916Mode ? 'Kéo để đổi vị trí thanh máu' : undefined}
                className={`absolute z-30 flex items-center gap-2 ${
                  !is916Mode && stageArrangeMode
                    ? 'cursor-grab active:cursor-grabbing touch-none'
                    : 'pointer-events-none'
                }`}
                style={{
                  left: heartPos.x,
                  top: heartPos.y,
                  transform: (() => {
                    const hs = heartScalePct / 100;
                    if (shatterHeart && shatterHeart.progress < 0.7) {
                      const d = 1 - shatterHeart.progress / 0.7;
                      const hx = Math.sin(shatterHeart.progress * Math.PI * 16) * 7 * d;
                      const hy = Math.cos(shatterHeart.progress * Math.PI * 12) * 4 * d;
                      return `translate(calc(-50% + ${hx.toFixed(1)}px), calc(-50% + ${hy.toFixed(1)}px)) scale(${((1 + 0.14 * d) * hs).toFixed(3)})`;
                    }
                    return `translate(-50%, -50%) scale(${hs.toFixed(3)})`;
                  })(),
                }}
              >
                {[0, 1, 2].map((idx) => {
                  const filled = idx < hearts;
                  const isShattering = shatterHeart && shatterHeart.idx === idx;
                  const sp = isShattering ? shatterHeart.progress : 0;
                  const easeOut = 1 - Math.pow(1 - sp, 2);

                  if (isShattering) {
                    const fade = Math.max(0, 1 - Math.pow(sp, 1.6));
                    const dropY = sp * sp * 14;
                    const splitX = easeOut * 13;
                    const rot = easeOut * 28;
                    const shards = [
                      { dx: -16 * easeOut, dy: -14 * easeOut + dropY * 0.5, r: -40 * easeOut, s: 4.5 },
                      { dx: 17 * easeOut, dy: -13 * easeOut + dropY * 0.5, r: 45 * easeOut, s: 4.5 },
                      { dx: -20 * easeOut, dy: 6 * easeOut + dropY, r: -75 * easeOut, s: 3.5 },
                      { dx: 20 * easeOut, dy: 8 * easeOut + dropY, r: 70 * easeOut, s: 3.5 },
                      { dx: 0, dy: -18 * easeOut, r: 18 * easeOut, s: 3.5 },
                    ];
                    return (
                      <svg
                        key={idx}
                        viewBox="-10 -10 56 56"
                        className="w-9 h-9 overflow-visible drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
                      >
                        <g opacity={fade}>
                          {/* Expanding shockwave ring */}
                          <circle
                            cx={18}
                            cy={18}
                            r={12 + easeOut * 28}
                            fill="none"
                            stroke="#fb7185"
                            strokeWidth={Math.max(0.5, 3.2 * (1 - sp))}
                            opacity={Math.max(0, 1 - sp * 1.25)}
                          />
                          {/* Left shattered half */}
                          <g transform={`translate(${-splitX}, ${dropY}) rotate(${-rot}, 18, 20)`}>
                            <path
                              d="M18 32 C10 26 4 20 4 13 C4 8 8 4 13 4 C15.8 4 17.4 5.5 18 7.5 L16 13.5 L19.5 18.5 L16.8 25 Z"
                              fill="#f43f5e"
                              stroke="#be123c"
                              strokeWidth="1.2"
                            />
                          </g>
                          {/* Right shattered half */}
                          <g transform={`translate(${splitX}, ${dropY}) rotate(${rot}, 18, 20)`}>
                            <path
                              d="M18 32 L16.8 25 L19.5 18.5 L16 13.5 L18 7.5 C18.6 5.5 20.2 4 23 4 C28 4 32 8 32 13 C32 20 26 26 18 32 Z"
                              fill="#e11d48"
                              stroke="#be123c"
                              strokeWidth="1.2"
                            />
                          </g>
                          {/* Flying shards */}
                          {shards.map((sh, sIdx) => (
                            <polygon
                              key={sIdx}
                              points={`0,${-sh.s} ${sh.s},${sh.s * 0.7} ${-sh.s},${sh.s * 0.4}`}
                              fill="#fb7185"
                              transform={`translate(${18 + sh.dx}, ${17 + sh.dy}) rotate(${sh.r})`}
                            />
                          ))}
                          {/* Floating -1 indicator */}
                          <text
                            x={18}
                            y={4 - easeOut * 22}
                            textAnchor="middle"
                            fontSize="16"
                            fontWeight="900"
                            fill="#fecdd3"
                            stroke="#9f1239"
                            strokeWidth="2.5"
                            paintOrder="stroke"
                          >
                            -1
                          </text>
                        </g>
                      </svg>
                    );
                  }

                  if (filled) {
                    const isLastHeartWarning = hearts === 1 && idx === 0 && !gameOutcome && !collectedIds.includes('__rescue__');
                    return (
                      <svg
                        key={idx}
                        viewBox="0 0 36 36"
                        className={`w-9 h-9 overflow-visible ${
                          isLastHeartWarning
                            ? 'animate-pulse drop-shadow-[0_0_14px_rgba(239,68,68,0.95)] scale-110'
                            : 'drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]'
                        }`}
                      >
                        <defs>
                          <linearGradient id={`heartGrad-${idx}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={isLastHeartWarning ? '#fde047' : '#fb7185'} />
                            <stop offset="45%" stopColor="#ef4444" />
                            <stop offset="100%" stopColor="#be123c" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M18 32 C10 26 4 20 4 13 C4 8 8 4 13 4 C15.8 4 17.4 5.5 18 7.5 C18.6 5.5 20.2 4 23 4 C28 4 32 8 32 13 C32 20 26 26 18 32 Z"
                          fill={`url(#heartGrad-${idx})`}
                          stroke={isLastHeartWarning ? '#fef08a' : '#ffffff'}
                          strokeWidth={isLastHeartWarning ? '2' : '1.4'}
                        />
                        <ellipse cx="11.5" cy="10.5" rx="3" ry="1.8" transform="rotate(-25 11.5 10.5)" fill="rgba(255,255,255,0.55)" />
                      </svg>
                    );
                  }

                  return (
                    <svg
                      key={idx}
                      viewBox="0 0 36 36"
                      className="w-9 h-9 overflow-visible opacity-35"
                    >
                      <path
                        d="M18 32 C10 26 4 20 4 13 C4 8 8 4 13 4 C15.8 4 17.4 5.5 18 7.5 C18.6 5.5 20.2 4 23 4 C28 4 32 8 32 13 C32 20 26 26 18 32 Z"
                        fill="rgba(15,23,42,0.5)"
                        stroke="#94a3b8"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M18 8 L16 14 L19.5 19 L17 25 L18 31"
                        fill="none"
                        stroke="#94a3b8"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  );
                })}
              </div>
            )}

            {/* ITEMS IN MAZE / STAGE */}
            {stageLayout.itemSlots.map((slot, orderIdx) => {
              const it = slot.item;
              if (!isArrangingAll && collectedIds.includes(it.id)) return null;
              if (!isArrangingAll && slot.slotRole === 'boss' && (bossDefeated || battleAnim)) return null;
              if (pullAnim && pullAnim.itemId === it.id) return null;
              const isHovered = hoveredItemId === it.id;
              const canDragMaze = !is916Mode && enableMaze && stageArrangeMode && (!editingTarget || editingTarget === 'items');
              const canDragCustom =
                !is916Mode && !enableMaze && stageArrangeMode && itemLayoutMode === 'custom' && editingTarget !== 'char' && editingTarget !== 'blue';
              const isDraggingMaze = mazeDragState?.itemId === it.id;
              const isDraggingCustom = draggingCustomId === it.id;

              const waitingIntro = !enableMaze && is916Mode && pieceIntroStyle !== 'off' && !introAnim && !introDone;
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
                const hasRescueSlot = stageLayout.itemSlots.some((s) => s.slotRole === 'rescue');
                const delayMs =
                  enableMaze || gameMode === 'rescue'
                    ? (slot.slotRole === 'rescue'
                        ? 900
                        : slot.slotRole === 'boss'
                          ? (hasRescueSlot ? 2450 : 900)
                          : 0)
                    : orderIdx * 780;
                const rawT = Math.max(0, Math.min(1, (introAnim.elapsedMs - delayMs) / perMs));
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

              const imgUrl =
                slot.slotRole === 'rescue'
                  ? rescueTargetImg
                  : gameMode === 'rescue'
                    ? (itemImgUrls[it.id] || getRescueDefaultItemImg(it))
                    : slot.slotRole === 'boss'
                      ? (itemImgUrls[it.id] || bossImg)
                      : itemImgUrls[it.id];
              const isReward = slot.slotRole === 'rescue' || slot.slotRole === 'upgrade' || it.kind !== 'penalty';

              return (
                <div
                  key={it.id}
                  onPointerDown={
                    canDragMaze
                      ? (e) => handleDragMazeItem(e, slot)
                      : canDragCustom
                        ? (e) => handleDragCustomItem(e, slot)
                        : !is916Mode && stageArrangeMode
                          ? (e) => {
                              e.stopPropagation();
                              setSelectedSlotId(it.id);
                              setEditingTarget('items');
                            }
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
                  } ${isHovered ? 'scale-[1.12]' : ''}`}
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
                        slot.slotRole === 'boss'
                          ? 'bg-purple-600/30 border-purple-400 text-purple-100'
                          : slot.slotRole === 'rescue'
                            ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                            : slot.slotRole === 'trap'
                              ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                              : isReward
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                                : 'bg-rose-500/20 border-rose-400 text-rose-100'
                      }`}
                    >
                      <span className="text-base">
                        {slot.slotRole === 'boss'
                          ? '👹'
                          : slot.slotRole === 'rescue'
                            ? '🆘'
                            : slot.slotRole === 'trap'
                              ? '💣'
                              : slot.slotRole === 'upgrade'
                                ? '⬆️'
                                : isReward
                                  ? '🎁'
                                  : '💣'}
                      </span>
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
              const imgUrl =
                slot.slotRole === 'rescue'
                  ? rescueTargetImg
                  : slot.slotRole === 'boss'
                    ? bossImg
                    : itemImgUrls[slot.item.id];
              const isReward = slot.slotRole === 'rescue' || slot.slotRole === 'upgrade' || slot.item.kind !== 'penalty';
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
                  <span className="text-lg">{slot.slotRole === 'rescue' ? '🆘' : slot.slotRole === 'boss' ? '👹' : isReward ? '🎁' : '💣'}</span>
                </div>
              );
            })()}

            {/* SVG LAYER: ACTIVE WIRE + PULLING WIRE + IDLE WIRE STUB */}
            <svg viewBox="0 0 540 960" className="absolute inset-0 w-full h-full z-20 pointer-events-none overflow-visible">
              {(gameMode === 'transform' ? collectedIds.length < items.length : !gameOutcome) && (() => {
                const startPt =
                  (draggingWire?.points?.[0] || bossWalkAnim?.wireSlice?.[0] || pullAnim?.wireSlice?.[0]) ||
                  stageLayout.wireAnchor;
                const ax = startPt.x;
                const ay = startPt.y;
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
                if (bossWalkAnim) {
                  const d = pointsToSmoothSvgPath(bossWalkAnim.wireSlice || [{ x: ax, y: ay }]);
                  return (
                    <g>
                      <path d={d} fill="none" stroke={wireColor} strokeWidth={wireWidth} strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx={ax} cy={ay} r={4} fill={wireColor} />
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

            {/* MINI MOVING CHARACTER AT MAZE ENTRANCE (BOSS & RESCUE MODES) */}
            {(gameMode === 'boss' || gameMode === 'rescue') && (isArrangingAll || (!battleAnim && !gameOutcome)) && (() => {
              const idleX = enableMaze && mazeData ? (mazeData.entrancePoint?.x ?? mazeData.left + mazeData.width / 2) : stageLayout.wireAnchor.x;
              const idleY = enableMaze && mazeData ? (mazeData.entrancePoint?.y ?? mazeData.top + mazeData.height + 10) : stageLayout.wireAnchor.y;
              const sliceLast = pullAnim?.wireSlice?.length ? pullAnim.wireSlice[pullAnim.wireSlice.length - 1] : null;
              const basePos = miniBossPos || { x: idleX, y: idleY };
              const mx = bossWalkAnim ? bossWalkAnim.x : sliceLast ? sliceLast.x : basePos.x;
              const my = bossWalkAnim ? bossWalkAnim.y : sliceLast ? sliceLast.y : basePos.y;
              const baseMiniSize = enableMaze && mazeData ? Math.min(50, Math.max(32, mazeData.cellW * 0.85)) : 46;
              const miniSize = Math.round(baseMiniSize * (miniCharScalePct / 100));
              const canPlayDrag = (is916Mode || !stageArrangeMode) && !editingTarget && !bossWalkAnim && !pullAnim;
              const canArrangeMini = !is916Mode && stageArrangeMode;
              return (
                <div
                  onPointerDown={
                    canPlayDrag
                      ? handleStartWireDrag
                      : canArrangeMini
                        ? (e) => {
                            e.stopPropagation();
                            setSelectedSlotId(null);
                            setEditingTarget('mini');
                          }
                        : undefined
                  }
                  className={`absolute z-[32] -translate-x-1/2 -translate-y-1/2 select-none ${
                    canPlayDrag
                      ? (gameMode === 'rescue' && pencilCursorEnabled ? 'touch-none' : 'cursor-grab active:cursor-grabbing touch-none')
                      : canArrangeMini
                        ? 'cursor-pointer touch-none'
                        : 'pointer-events-none'
                  }`}
                  style={{
                    left: mx,
                    top: my,
                    width: miniSize,
                    height: miniSize,
                  }}
                >
                  <img
                    src={activeLvCharUrl || miniCharImg || baseCharImg}
                    alt="Mini character"
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
                  />
                </div>
              );
            })()}

            {/* INTERACTIVE WIRE HANDLE FIXED ABOVE CHARACTER (TRANSFORM MODE) */}
            {gameMode !== 'boss' && gameMode !== 'rescue' && (is916Mode || !stageArrangeMode) && !editingTarget && (gameMode === 'transform' ? collectedIds.length < items.length : !gameOutcome) && (
              <div
                onPointerDown={handleStartWireDrag}
                title={!is916Mode ? 'Kéo sợi dây này để lấy vật phẩm' : undefined}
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
                  style={{ pointerEvents: !is916Mode && stageArrangeMode ? 'auto' : 'none', cursor: !is916Mode && stageArrangeMode ? 'pointer' : 'default' }}
                  onPointerDown={
                    !is916Mode && stageArrangeMode
                      ? (e) => {
                          e.stopPropagation();
                          setSelectedSlotId(null);
                          setEditingTarget('maze');
                        }
                      : undefined
                  }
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

            {/* DUST CLOUD BATTLE (BOSS) / EXPLOSION EFFECT (TRAP) */}
            {battleAnim && (() => {
              const p = battleAnim.progress;
              if (battleAnim.type === 'explosion') {
                const easeOut = 1 - Math.pow(1 - p, 2);
                const fade = Math.max(0, 1 - Math.pow(p, 1.8));
                const flames = [
                  { angle: 0, dist: 38, r: 22, fill: '#f97316' },
                  { angle: 1.05, dist: 42, r: 19, fill: '#ef4444' },
                  { angle: 2.1, dist: 36, r: 24, fill: '#facc15' },
                  { angle: 3.14, dist: 40, r: 20, fill: '#fb923c' },
                  { angle: 4.18, dist: 44, r: 18, fill: '#ef4444' },
                  { angle: 5.24, dist: 36, r: 21, fill: '#fde047' },
                ];
                return (
                  <div
                    className="absolute z-[45] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ left: battleAnim.x, top: battleAnim.y, width: 150, height: 150 }}
                  >
                    <svg viewBox="-75 -75 150 150" className="w-full h-full overflow-visible drop-shadow-xl">
                      <circle
                        cx={0}
                        cy={0}
                        r={18 + easeOut * 54}
                        fill="none"
                        stroke="#fb923c"
                        strokeWidth={Math.max(1.5, 7 * (1 - p))}
                        opacity={fade}
                      />
                      <circle
                        cx={0}
                        cy={0}
                        r={16 + easeOut * 34}
                        fill="#ef4444"
                        opacity={fade * 0.45}
                      />
                      {flames.map((fl, idx) => (
                        <circle
                          key={idx}
                          cx={Math.cos(fl.angle) * fl.dist * easeOut}
                          cy={Math.sin(fl.angle) * fl.dist * easeOut}
                          r={fl.r * (1 - p * 0.55)}
                          fill={fl.fill}
                          opacity={fade * 0.95}
                        />
                      ))}
                      <circle cx={0} cy={0} r={22 * (1 - p * 0.5)} fill="#fef08a" opacity={fade} />
                      <text x={0} y={8} textAnchor="middle" fontSize={30 + easeOut * 14} opacity={fade}>
                        💥
                      </text>
                      <text x={-22 * easeOut} y={-20 * easeOut} textAnchor="middle" fontSize="18" opacity={fade}>
                        🔥
                      </text>
                      <text x={24 * easeOut} y={-18 * easeOut} textAnchor="middle" fontSize="18" opacity={fade}>
                        🔥
                      </text>
                    </svg>
                  </div>
                );
              }
              const swirl = p * Math.PI * 5;
              const puffs = [
                { r: 34, dx: Math.cos(swirl) * 18, dy: Math.sin(swirl) * 14, fill: '#f8fafc' },
                { r: 28, dx: Math.cos(swirl + 2.1) * 24, dy: Math.sin(swirl + 2.1) * 18, fill: '#e2e8f0' },
                { r: 26, dx: Math.cos(swirl + 4.2) * 22, dy: Math.sin(swirl + 4.2) * 16, fill: '#cbd5e1' },
                { r: 20, dx: Math.sin(swirl * 1.4) * 28, dy: Math.cos(swirl * 1.4) * 20, fill: '#ffffff' },
                { r: 18, dx: -Math.cos(swirl * 1.2) * 24, dy: -Math.sin(swirl * 1.2) * 18, fill: '#f1f5f9' },
              ];
              return (
                <div
                  className="absolute z-[45] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ left: battleAnim.x, top: battleAnim.y, width: 140, height: 140 }}
                >
                  <svg viewBox="-70 -70 140 140" className="w-full h-full overflow-visible drop-shadow-xl">
                    {puffs.map((pf, idx) => (
                      <circle
                        key={idx}
                        cx={pf.dx}
                        cy={pf.dy}
                        r={pf.r * (0.85 + Math.sin(p * Math.PI * 4 + idx) * 0.18)}
                        fill={pf.fill}
                        opacity={0.92}
                      />
                    ))}
                    <text
                      x={Math.cos(swirl * 1.7) * 22}
                      y={Math.sin(swirl * 1.7) * 22}
                      textAnchor="middle"
                      fontSize="22"
                    >
                      💥
                    </text>
                    <text
                      x={Math.cos(swirl * 1.7 + 3.1) * 26}
                      y={Math.sin(swirl * 1.7 + 3.1) * 20}
                      textAnchor="middle"
                      fontSize="18"
                    >
                      ⚡
                    </text>
                  </svg>
                </div>
              );
            })()}


            {/* WIN / LOSE IMAGE BANNER (ALWAYS VISIBLE IN ARRANGE MODE) */}
            {(isArrangingAll || gameOutcome) && (() => {
              const showWin = gameOutcome === 'win';
              const showLose = gameOutcome === 'lose';
              const bannerSrc = showLose ? mrYouLoseBanner : (mrYouWinBanner || mrYouLoseBanner);
              const ox = outcomePos?.x ?? stageLayout.charCx;
              const oy = outcomePos?.y ?? Math.max(12, stageLayout.charTop - 74);
              const os = outcomeScalePct / 100;
              return (
                <div
                  onPointerDown={
                    isArrangingAll
                      ? (e) => {
                          e.stopPropagation();
                          setSelectedSlotId(null);
                          setEditingTarget('outcome');
                        }
                      : undefined
                  }
                  className={`absolute z-[35] -translate-x-1/2 text-center whitespace-nowrap flex flex-col items-center ${
                    isArrangingAll ? 'cursor-pointer touch-none' : 'pointer-events-none'
                  }`}
                  style={{
                    left: ox,
                    top: oy,
                    transform: `scale(${os.toFixed(3)})`,
                    transformOrigin: 'top center',
                  }}
                >
                  {bannerSrc ? (
                    <img
                      src={bannerSrc}
                      alt={showLose ? 'You lose' : 'You win'}
                      draggable={false}
                      className="w-[220px] max-w-none h-auto object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.55)] pointer-events-none"
                    />
                  ) : (
                    <span
                      className={`text-4xl font-black tracking-wide ${
                        showWin ? 'text-emerald-400' : showLose ? 'text-rose-500' : 'text-emerald-400'
                      }`}
                      style={{
                        textShadow:
                          showWin || !showLose
                            ? '0 3px 0 #064e3b, 0 0 18px rgba(16,185,129,0.75)'
                            : '0 3px 0 #4c0519, 0 0 14px rgba(0,0,0,0.65)',
                        WebkitTextStroke: '1.5px #0f172a',
                      }}
                    >
                      {showWin ? 'You win' : showLose ? 'You lose' : 'You win / lose'}
                    </span>
                  )}
                </div>
              );
            })()}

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
              let selectedItemSlot = null;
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
              } else if (editingTarget === 'hearts' && (gameMode === 'rescue' || gameMode === 'boss')) {
                const hw = 126 * (heartScalePct / 100);
                const hh = 42 * (heartScalePct / 100);
                box = {
                  left: heartPos.x - hw / 2,
                  top: heartPos.y - hh / 2,
                  width: hw,
                  height: hh,
                };
              } else if (editingTarget === 'mini' && (gameMode === 'rescue' || gameMode === 'boss')) {
                const idleX = enableMaze && mazeData ? (mazeData.entrancePoint?.x ?? mazeData.left + mazeData.width / 2) : stageLayout.wireAnchor.x;
                const idleY = enableMaze && mazeData ? (mazeData.entrancePoint?.y ?? mazeData.top + mazeData.height + 10) : stageLayout.wireAnchor.y;
                const basePos = miniBossPos || { x: idleX, y: idleY };
                const baseMiniSize = enableMaze && mazeData ? Math.min(50, Math.max(32, mazeData.cellW * 0.85)) : 46;
                const ms = Math.round(baseMiniSize * (miniCharScalePct / 100));
                box = {
                  left: basePos.x - ms / 2,
                  top: basePos.y - ms / 2,
                  width: ms,
                  height: ms,
                };
              } else if (editingTarget === 'outcome') {
                const ox = outcomePos?.x ?? stageLayout.charCx;
                const oy = outcomePos?.y ?? Math.max(12, stageLayout.charTop - 74);
                const os = outcomeScalePct / 100;
                const ow = 220 * os;
                const oh = 80 * os;
                box = { left: ox - ow / 2, top: oy, width: ow, height: oh };
              } else if (editingTarget === 'items') {
                selectedItemSlot = stageLayout.itemSlots.find((s) => s.item.id === selectedSlotId) || stageLayout.itemSlots[0];
                if (selectedItemSlot) {
                  box = { left: selectedItemSlot.x, top: selectedItemSlot.y, width: selectedItemSlot.w, height: selectedItemSlot.h };
                }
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
                const initHeart = { x: heartPos.x, y: heartPos.y, scale: heartScalePct };
                const idleX = enableMaze && mazeData ? mazeData.left + mazeData.width / 2 : stageLayout.wireAnchor.x;
                const idleY = enableMaze && mazeData ? mazeData.top + mazeData.height + 10 : stageLayout.wireAnchor.y;
                const initMini = { ...(miniBossPos || { x: idleX, y: idleY }), scale: miniCharScalePct };
                const initOutcome = {
                  x: outcomePos?.x ?? stageLayout.charCx,
                  y: outcomePos?.y ?? Math.max(12, stageLayout.charTop - 74),
                  scale: outcomeScalePct,
                };
                const initItemScale = itemScalePct;
                const initRow = { x: rowOffsetX, y: rowOffsetY };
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
                  } else if (target === 'hearts') {
                    if (isResize) {
                      const deltaScale = (200 * (dx * box.width + dy * box.height)) / Math.max(1, box.width * box.width + box.height * box.height);
                      setHeartScalePct(Math.max(40, Math.min(250, Math.round(initHeart.scale + deltaScale * (initHeart.scale / 100)))));
                    } else {
                      setHeartPos({
                        x: Math.max(20, Math.min(520, Math.round(initHeart.x + dx))),
                        y: Math.max(15, Math.min(945, Math.round(initHeart.y + dy))),
                      });
                    }
                  } else if (target === 'mini') {
                    if (isResize) {
                      const deltaScale = (200 * (dx * box.width + dy * box.height)) / Math.max(1, box.width * box.width + box.height * box.height);
                      setMiniCharScalePct(Math.max(40, Math.min(250, Math.round(initMini.scale + deltaScale * (initMini.scale / 100)))));
                    } else {
                      setMiniBossPos({
                        x: Math.max(20, Math.min(520, Math.round(initMini.x + dx))),
                        y: Math.max(20, Math.min(940, Math.round(initMini.y + dy))),
                      });
                    }
                  } else if (target === 'outcome') {
                    if (isResize) {
                      const deltaScale = (200 * (dx * box.width + dy * box.height)) / Math.max(1, box.width * box.width + box.height * box.height);
                      setOutcomeScalePct(Math.max(40, Math.min(250, Math.round(initOutcome.scale + deltaScale * (initOutcome.scale / 100)))));
                    } else {
                      setOutcomePos({
                        x: Math.max(30, Math.min(510, Math.round(initOutcome.x + dx))),
                        y: Math.max(8, Math.min(900, Math.round(initOutcome.y + dy))),
                      });
                    }
                  } else if (target === 'items') {
                    if (isResize) {
                      const deltaScale = (200 * (dx * box.width + dy * box.height)) / Math.max(1, box.width * box.width + box.height * box.height);
                      setItemScalePct(Math.max(30, Math.min(250, Math.round(initItemScale + deltaScale * (initItemScale / 100)))));
                    } else if (!enableMaze && itemLayoutMode === 'row') {
                      setRowOffsetX(Math.max(-220, Math.min(220, Math.round(initRow.x + dx))));
                      setRowOffsetY(Math.max(-360, Math.min(360, Math.round(initRow.y + dy))));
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
                  onPointerDown={(e) => {
                    if (editingTarget === 'items' && selectedItemSlot) {
                      if (enableMaze) {
                        handleDragMazeItem(e, selectedItemSlot);
                        return;
                      }
                      if (itemLayoutMode === 'custom') {
                        handleDragCustomItem(e, selectedItemSlot);
                        return;
                      }
                    }
                    startDragBox(e, false);
                  }}
                  className="absolute z-[40] border-2 border-dashed border-sky-300 cursor-move touch-none"
                  style={box}
                >
                  {editingTarget === 'items' &&
                    selectedItemSlot &&
                    selectedItemSlot.slotRole !== 'rescue' &&
                    selectedItemSlot.slotRole !== 'boss' &&
                    items.length > 1 && (
                      <button
                        type="button"
                        title="Xóa vật phẩm này"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveItem(selectedItemSlot.item.id);
                          setSelectedSlotId(null);
                          setEditingTarget(null);
                        }}
                        className="absolute right-0 top-0 translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-500 text-white border-2 border-white grid place-items-center cursor-pointer text-xs font-bold shadow"
                      >
                        ×
                      </button>
                    )}
                  <span
                    onPointerDown={(e) => startDragBox(e, true)}
                    className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize text-xs font-bold"
                  >
                    ↘
                  </span>
                </div>
              );
            })()}

            {/* FLOATING ARRANGE / TEST-PLAY MODE PILL */}
            {!is916Mode && !editingTarget && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className={`absolute right-3 z-50 flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 backdrop-blur-md border border-slate-700/90 shadow-xl ${
                  editBarPos === 'bottom' ? 'bottom-3' : 'top-3'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setStageArrangeMode(true)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${
                    stageArrangeMode ? 'bg-sky-600 text-white shadow' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  ✋ Sắp xếp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStageArrangeMode(false);
                    setEditingTarget(null);
                    setSelectedSlotId(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${
                    !stageArrangeMode ? 'bg-emerald-600 text-white shadow' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  🎮 Chơi thử
                </button>
                <button
                  type="button"
                  onClick={() => setEditBarPos((p) => (p === 'bottom' ? 'top' : 'bottom'))}
                  title={editBarPos === 'bottom' ? 'Đưa thanh lên trên' : 'Đưa thanh xuống dưới'}
                  className="px-1.5 py-1 rounded-lg text-[10px] font-bold text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  {editBarPos === 'bottom' ? '⬆️' : '⬇️'}
                </button>
              </div>
            )}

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
                    ? '✋ Đang chỉnh nhân vật'
                    : editingTarget === 'maze'
                      ? '🧩 Đang chỉnh mê cung'
                      : editingTarget === 'hearts'
                        ? '❤️ Đang chỉnh thanh máu'
                        : editingTarget === 'mini'
                          ? '🏃 Đang chỉnh nhân vật nhỏ'
                          : editingTarget === 'outcome'
                            ? '🏆 Đang chỉnh ảnh & chữ thắng/thua'
                          : editingTarget === 'items'
                            ? '🎁 Đang chỉnh vật phẩm (kéo ô / góc ↘ đổi cỡ)'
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

            {/* APPLE PENCIL CURSOR OVERLAY */}
            {gameMode === 'rescue' && pencilCursorEnabled && (is916Mode || !stageArrangeMode || previewPencilVisible) && (() => {
              const pos = cursorStage || (previewPencilVisible ? { x: 270, y: 480 } : null);
              if (!pos) return null;
              return (
                <img
                  src={applePencilCursor}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute z-[60] select-none drop-shadow-[0_4px_8px_rgba(0,0,0,0.35)]"
                  style={{
                    left: pos.x,
                    top: pos.y - pencilSize,
                    width: pencilSize,
                    height: pencilSize,
                    transformOrigin: '0% 100%',
                    transform: `rotate(${pencilAngle}deg)`,
                  }}
                />
              );
            })()}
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

              <div className="flex flex-col gap-2 rounded-xl bg-slate-800/50 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-300">🎵 Nhạc nền Super Mario</span>
                  <button
                    type="button"
                    onClick={() => {
                      setBgmEnabled((v) => {
                        const next = !v;
                        if (!next) setBgmPreviewing(false);
                        return next;
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                      bgmEnabled
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-slate-800 border-slate-600 text-slate-400'
                    }`}
                  >
                    {bgmEnabled ? 'Đang bật' : 'Đang tắt'}
                  </button>
                </div>
                {bgmEnabled && MARIO_BGM_TRACKS.length > 0 && (
                  <>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={bgmTrackId}
                        onChange={(e) => setBgmTrackId(e.target.value)}
                        className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 outline-none focus:border-sky-400"
                      >
                        {MARIO_BGM_TRACKS.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setBgmPreviewing((v) => !v)}
                        title={bgmPreviewing ? 'Dừng nghe thử' : 'Nghe thử nhạc nền'}
                        className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer shrink-0 ${
                          bgmPreviewing
                            ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                            : 'bg-sky-500/20 border-sky-400/60 text-sky-200 hover:bg-sky-500/30'
                        }`}
                      >
                        {bgmPreviewing ? '⏹ Dừng' : '▶ Thử'}
                      </button>
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px] text-slate-300">
                        <span>Âm lượng nhạc nền</span>
                        <span className="font-mono text-sky-300">{bgmVolume}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={bgmVolume}
                        onChange={(e) => setBgmVolume(Number(e.target.value))}
                        className="accent-amber-400 cursor-pointer"
                      />
                    </div>
                  </>
                )}
              </div>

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

              {gameMode === 'rescue' && (
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-200">✏️ Con trỏ Apple Pencil</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPencilCursorEnabled((v) => {
                          const next = !v;
                          if (next) triggerPencilPreview();
                          else {
                            if (pencilPreviewTimerRef.current) clearTimeout(pencilPreviewTimerRef.current);
                            setPreviewPencilVisible(false);
                          }
                          return next;
                        });
                      }}
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                        pencilCursorEnabled
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {pencilCursorEnabled ? 'Đang bật' : 'Đang tắt'}
                    </button>
                  </div>
                  {pencilCursorEnabled && (
                    <>
                      <UnboundedScaleControl
                        label="Kích thước bút"
                        value={pencilSize}
                        unit="px"
                        onChange={(v) => {
                          setPencilSize(Math.max(16, v));
                          triggerPencilPreview();
                        }}
                      />
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px] text-slate-300">
                          <span>Góc xoay bút</span>
                          <span className="font-mono text-sky-300">{pencilAngle}°</span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={pencilAngle}
                          onChange={(e) => {
                            setPencilAngle(Number(e.target.value));
                            triggerPencilPreview();
                          }}
                          className="accent-sky-400 cursor-pointer"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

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
