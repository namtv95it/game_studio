import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Upload, RotateCcw, Sliders, Maximize2, Minimize2, X,
  Sparkles, Columns2, Eye, MoveHorizontal, Lock, Unlock, Image as ImageIcon
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import NumberInput from './NumberInput';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';
import handKatanaRightImg from '../assets/dual-bar/hand-katana-right.png';

const STORAGE_META_KEY = 'game_studio_dual_bar_reveal_v2';
const STORAGE_REVEAL_IMG_KEY = 'dual_bar_reveal_img';
const STORAGE_COVER_IMG_KEY = 'dual_bar_cover_img';
const STORAGE_ROD_IMG_KEY = 'dual_bar_rod_img';

const makeSvgUrl = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// Built-in demo pair: vibrant full-color character vs. clean blue-tinted line-art cover
const DEMO_REVEAL_SVG = makeSvgUrl(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 620">
    <defs>
      <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0284c7"/>
        <stop offset="100%" stop-color="#0369a1"/>
      </linearGradient>
    </defs>
    <rect width="500" height="620" fill="url(#bgGrad)"/>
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
    <rect width="500" height="620" fill="#0284c7"/>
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

const ROD_PRESETS = [
  { id: 'hand_katana', label: 'Tay cầm kiếm' },
  { id: 'neon', label: 'Đũa Sáng Neon' },
  { id: 'wood', label: 'Thanh Gỗ Vẽ' }
];

function RodGraphic({ preset, side, glowColor, glowEnabled, customRodImg }) {
  const isRight = side === 'right';
  const isLeft = side === 'left';

  if (customRodImg) {
    return (
      <img
        src={customRodImg}
        alt={`Que ${side}`}
        className="w-full h-full object-contain pointer-events-none select-none"
        style={{
          transform: isRight ? 'scaleX(-1)' : undefined,
          filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.45))'
        }}
      />
    );
  }

  if (preset === 'hand_katana') {
    return (
      <img
        src={handKatanaRightImg}
        alt={`Tay cầm que ${side}`}
        className="w-full h-full object-contain pointer-events-none select-none"
        style={{
          // Uploaded image is Right Hand (blade edge on left); mirror horizontally for Left Hand
          transform: isLeft ? 'scaleX(-1)' : undefined,
          filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.5))'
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
      <g>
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

export default function DualBarReveal({ is916Mode: propIs916Mode, setIs916Mode: propSetIs916Mode }) {
  const [internalIs916Mode, setInternalIs916Mode] = useState(false);
  const is916Mode = propIs916Mode !== undefined ? propIs916Mode : internalIs916Mode;
  const setIs916Mode = propSetIs916Mode || setInternalIs916Mode;

  const [initialMeta] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_META_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [revealImage, setRevealImage] = useState(DEMO_REVEAL_SVG);
  const [coverImage, setCoverImage] = useState(DEMO_COVER_SVG);
  const [customRodImage, setCustomRodImage] = useState(null);
  const [coverMode, setCoverMode] = useState(initialMeta?.coverMode ?? 'custom'); // 'custom' | 'auto_dark' | 'auto_bw' | 'auto_tint'
  const [coverTintColor, setCoverTintColor] = useState(initialMeta?.coverTintColor ?? '#0284c7');

  const [imageWidthPct, setImageWidthPct] = useState(initialMeta?.imageWidthPct ?? 82);
  const [imageAspect, setImageAspect] = useState(initialMeta?.imageAspect ?? '3/4');
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta?.pcStageRotation ?? 0); // 0 (Đứng) | -90 (Xoay ngang nét)

  const [rodPreset, setRodPreset] = useState(initialMeta?.rodPreset ?? 'hand_katana');
  const [rodWidthPx, setRodWidthPx] = useState(initialMeta?.rodWidthPx ?? 250);
  const [rodHeightPct, setRodHeightPct] = useState(initialMeta?.rodHeightPct ?? 132);
  const [rodOffsetYPx, setRodOffsetYPx] = useState(initialMeta?.rodOffsetYPx ?? -22);
  const [minGapPx, setMinGapPx] = useState(initialMeta?.minGapPx ?? 2);
  const [syncSymmetric, setSyncSymmetric] = useState(initialMeta?.syncSymmetric ?? true);
  const [glowEnabled, setGlowEnabled] = useState(initialMeta?.glowEnabled ?? false);
  const [glowColor, setGlowColor] = useState(initialMeta?.glowColor ?? '#38bdf8');

  // Position of Left and Right rods in percentage of image width:
  // leftPct: 0..50 (0 = far left edge, 50 = center)
  // rightPct: 50..100 (50 = center, 100 = far right edge)
  const [leftPct, setLeftPct] = useState(50);
  const [rightPct, setRightPct] = useState(50);

  const [activeSection, setActiveSection] = useState('images'); // 'images' | 'rods'
  const [mobileTab, setMobileTab] = useState('stage'); // 'stage' | 'images' | 'settings'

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
      const [rev, cov, rod] = await Promise.all([
        loadLocalImage(STORAGE_REVEAL_IMG_KEY),
        loadLocalImage(STORAGE_COVER_IMG_KEY),
        loadLocalImage(STORAGE_ROD_IMG_KEY)
      ]);
      if (cancelled) return;
      if (rev) setRevealImage(rev);
      if (cov) setCoverImage(cov);
      if (rod) setCustomRodImage(rod);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist settings
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_META_KEY,
        JSON.stringify({
          coverMode,
          coverTintColor,
          imageWidthPct,
          imageAspect,
          pcStageRotation,
          rodPreset,
          rodWidthPx,
          rodHeightPct,
          rodOffsetYPx,
          minGapPx,
          syncSymmetric,
          glowEnabled,
          glowColor
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    coverMode,
    coverTintColor,
    imageWidthPct,
    imageAspect,
    pcStageRotation,
    rodPreset,
    rodWidthPx,
    rodHeightPct,
    rodOffsetYPx,
    minGapPx,
    syncSymmetric,
    glowEnabled,
    glowColor
  ]);

  // Responsive 540x960 stage scaling
  useEffect(() => {
    const updateScale = () => {
      if (!stageWrapperRef.current) return;
      const rect = stageWrapperRef.current.getBoundingClientRect();
      const pad = is916Mode ? 0 : rect.width < 640 ? 12 : 32;
      const rawW = is916Mode ? window.visualViewport?.width || window.innerWidth || rect.width : rect.width;
      const rawH = is916Mode ? window.visualViewport?.height || window.innerHeight || rect.height : rect.height;
      const availW = Math.max(100, rawW - pad);
      const availH = Math.max(100, rawH - pad);

      const portraitMode = rawW < 768 || pcStageRotation === 0;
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

  const setSymmetricOpen = useCallback((openPct) => {
    const clamped = Math.max(0, Math.min(100, openPct));
    const halfSpread = (clamped / 100) * 50;
    setLeftPct(50 - halfSpread);
    setRightPct(50 + halfSpread);
  }, []);

  const handleReset = useCallback(() => {
    setLeftPct(50);
    setRightPct(50);
  }, []);

  const currentOpenPct = Math.round(((rightPct - leftPct) / 100) * 100);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        setIs916Mode(false);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setSymmetricOpen(currentOpenPct + 12);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSymmetricOpen(currentOpenPct - 12);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentOpenPct, handleReset, setIs916Mode, setSymmetricOpen]);

  const handleUploadReveal = async (file) => {
    if (!file) return;
    const url = await saveLocalImage(STORAGE_REVEAL_IMG_KEY, file);
    setRevealImage(url);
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
      removeLocalImage(STORAGE_ROD_IMG_KEY)
    ]);
    setRevealImage(DEMO_REVEAL_SVG);
    setCoverImage(DEMO_COVER_SVG);
    setCustomRodImage(null);
    setCoverMode('custom');
    handleReset();
  };

  // Dragging rods horizontally (supports both 0° portrait and -90° PC rotated stage)
  const isRotated90 = !isPortraitStage && pcStageRotation === -90;

  const startDrag = (e, mode) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const coord = isRotated90 ? e.clientY : e.clientX;
    dragInfoRef.current = {
      mode,
      startCoord: coord,
      startLeft: leftPct,
      startRight: rightPct
    };
  };

  const handlePointerMove = (e) => {
    const info = dragInfoRef.current;
    if (!info || !imageAreaRef.current) return;

    const rect = imageAreaRef.current.getBoundingClientRect();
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
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 6 : -6;
    setSymmetricOpen(currentOpenPct + step);
  };

  // Compute CSS clip-path for the middle band between Left Rod and Right Rod
  const minGapHalfPct = (minGapPx / 540) * 50;
  const effectiveLeftPct = Math.max(0, Math.min(50, leftPct - (leftPct === 50 ? minGapHalfPct : 0)));
  const effectiveRightPct = Math.min(100, Math.max(50, rightPct + (rightPct === 50 ? minGapHalfPct : 0)));
  const revealClipPath = `inset(0% ${Math.max(0, 100 - effectiveRightPct)}% 0% ${effectiveLeftPct}%)`;

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* MOBILE TOP TAB BAR */}
      {!is916Mode && (
        <div className="md:hidden flex items-center bg-slate-900 border-b border-slate-800 px-2 py-1.5 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('stage')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'stage'
                ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Eye size={13} /> Sân khấu
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('images')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'images' ? 'bg-sky-600 text-white shadow' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <ImageIcon size={13} /> Hình ảnh
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('settings')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'settings' ? 'bg-amber-500 text-white shadow' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Sliders size={13} /> Que & Hiệu ứng
          </button>
        </div>
      )}

      {/* LEFT SIDEBAR */}
      {!is916Mode && (
        <aside
          className={`${
            mobileTab === 'stage' ? 'hidden md:flex' : 'flex'
          } w-full md:w-[375px] flex-1 md:flex-none min-h-0 bg-slate-900/95 border-r border-slate-800 flex-col overflow-y-auto p-3.5 gap-3 shrink-0 custom-scrollbar`}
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
                  onClick={() => setSymmetricOpen(100)}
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

          {/* SECTION 1: IMAGES */}
          <div
            className={`${
              mobileTab === 'settings' ? 'hidden md:block' : 'block'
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
                <div className="flex items-center gap-2.5 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2">
                  <img
                    src={revealImage}
                    alt="Ảnh màu bên dưới"
                    className="w-12 h-14 object-cover rounded-lg border border-slate-600 shrink-0 bg-slate-900"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-200">Ảnh màu (hiện ở giữa 2 que)</div>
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
                        className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                          coverMode === opt.id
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
                  <div className="flex items-center gap-2.5 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2">
                    <img
                      src={coverImage}
                      alt="Ảnh phủ"
                      className="w-12 h-14 object-cover rounded-lg border border-slate-600 shrink-0 bg-slate-900"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-200">Ảnh phủ (nét vẽ / che ngoài)</div>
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

                {/* Image size & aspect */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2">
                    <span className="text-[10px] font-semibold text-slate-400">Tỉ lệ khung ảnh</span>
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
                  </div>
                  <div className="flex flex-col gap-1 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
                      <span>Kích thước ảnh</span>
                      <span className="text-sky-300">{imageWidthPct}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="100"
                      value={imageWidthPct}
                      onChange={(e) => setImageWidthPct(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer mt-1"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* SECTION 2: RODS & BEHAVIOR */}
          <div
            className={`${
              mobileTab === 'images' ? 'hidden md:block' : 'block'
            } bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0`}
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

            {(activeSection === 'rods' || mobileTab === 'settings') && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-3 text-xs">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Mẫu que</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ROD_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setRodPreset(p.id);
                          setCustomRodImage(null);
                          removeLocalImage(STORAGE_ROD_IMG_KEY);
                        }}
                        className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                          !customRodImage && rodPreset === p.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <label className="mt-0.5 py-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-dashed border-slate-600 text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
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

                {/* Rod dimensions */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2 text-[11px] text-slate-300">
                    <span className="flex justify-between">
                      <span>Rộng que</span>
                      <b className="text-sky-300">{rodWidthPx}px</b>
                    </span>
                    <input
                      type="range"
                      min="20"
                      max="340"
                      value={rodWidthPx}
                      onChange={(e) => setRodWidthPx(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer"
                    />
                  </label>
                  <label className="flex flex-col gap-1 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2 text-[11px] text-slate-300">
                    <span className="flex justify-between">
                      <span>Cao que</span>
                      <b className="text-sky-300">{rodHeightPct}%</b>
                    </span>
                    <input
                      type="range"
                      min="60"
                      max="160"
                      value={rodHeightPct}
                      onChange={(e) => setRodHeightPct(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2 text-[11px] text-slate-300">
                    <span className="flex justify-between">
                      <span>Vị trí dọc que</span>
                      <b className="text-amber-300">{rodOffsetYPx}px</b>
                    </span>
                    <input
                      type="range"
                      min="-120"
                      max="140"
                      value={rodOffsetYPx}
                      onChange={(e) => setRodOffsetYPx(Number(e.target.value))}
                      className="accent-amber-400 cursor-pointer"
                    />
                  </label>
                  <div className="flex flex-col gap-1 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2 text-[11px] text-slate-300">
                    <span className="flex justify-between items-center">
                      <span>Khe hở nhỏ nhất</span>
                      <NumberInput
                        value={minGapPx}
                        onChange={(v) => setMinGapPx(Math.max(0, Math.min(40, v)))}
                        min={0}
                        max={40}
                        className="w-12 text-center bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-sky-300 font-bold"
                      />
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="40"
                      value={minGapPx}
                      onChange={(e) => setMinGapPx(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSyncSymmetric((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      syncSymmetric
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {syncSymmetric ? <Lock size={13} /> : <Unlock size={13} />}
                    {syncSymmetric ? 'Tách đối xứng 2 bên' : 'Kéo từng que'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGlowEnabled((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      glowEnabled
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    <Sparkles size={13} /> Ánh sáng khe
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

      {/* RIGHT STAGE PREVIEW / 9:16 FULLSCREEN */}
      <div
        ref={stageWrapperRef}
        className={`${
          !is916Mode && mobileTab !== 'stage' ? 'hidden md:flex' : 'flex'
        } items-center justify-center overflow-hidden ${
          is916Mode
            ? 'fixed inset-0 w-full h-[100dvh] z-50 bg-slate-950'
            : 'flex-1 min-h-0 w-full relative bg-slate-950 p-2 sm:p-4'
        }`}
      >
        {is916Mode && (
          <button
            type="button"
            onClick={() => setIs916Mode(false)}
            className="fixed top-3 right-3 z-[60] p-2 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white border border-white/20 backdrop-blur-sm opacity-30 hover:opacity-100 transition-opacity cursor-pointer shadow-lg"
            title="Thoát chế độ 9:16 (ESC)"
          >
            <X size={16} />
          </button>
        )}

        <div
          ref={stageBoxRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onWheel={handleWheel}
          className={`relative overflow-hidden flex items-center justify-center touch-none ${
            is916Mode
              ? 'w-full h-full'
              : 'transition-all duration-300 rounded-2xl border border-slate-700/90 shadow-2xl'
          }`}
          style={{
            backgroundColor: '#0f172a',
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

          {/* 540x960 CANVAS */}
          <div
            className="relative z-10 shrink-0 flex items-center justify-center"
            style={{
              width: '540px',
              height: '960px',
              transform: `rotate(${isPortraitStage ? 0 : -90}deg) scale(${stageScale})`,
              transformOrigin: 'center center'
            }}
          >
            {/* Main Reveal Frame */}
            <div
              ref={imageAreaRef}
              onPointerDown={(e) => startDrag(e, 'symmetric')}
              className="relative flex items-center justify-center cursor-ew-resize"
              style={{
                width: `${imageWidthPct}%`,
                aspectRatio: imageAspect
              }}
            >
              {/* COVER LAYER (outside the 2 rods) */}
              <div className="absolute inset-0 rounded-xl overflow-hidden shadow-2xl border border-white/10">
                <img
                  src={coverMode === 'custom' ? coverImage : revealImage}
                  alt="Lớp phủ ngoài"
                  className="w-full h-full object-cover pointer-events-none select-none"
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
                    style={{ backgroundColor: coverTintColor, opacity: 0.72, mixBlendMode: 'multiply' }}
                  />
                )}
              </div>

              {/* REVEAL LAYER (clipped strictly between Left Rod and Right Rod!) */}
              <div
                className="absolute inset-0 rounded-xl overflow-hidden pointer-events-none"
                style={{
                  clipPath: revealClipPath,
                  WebkitClipPath: revealClipPath
                }}
              >
                <img
                  src={revealImage}
                  alt="Ảnh màu bên dưới"
                  className="w-full h-full object-cover pointer-events-none select-none"
                />
              </div>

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
                className="absolute z-30 cursor-grab active:cursor-grabbing"
                style={{
                  left: `${effectiveLeftPct}%`,
                  top: `${rodOffsetYPx}px`,
                  width: `${rodWidthPx}px`,
                  height: `${rodHeightPct}%`,
                  transform:
                    !customRodImage && rodPreset === 'hand_katana'
                      ? 'translateX(-90%)'
                      : 'translateX(-50%)'
                }}
              >
                <RodGraphic
                  preset={rodPreset}
                  side="left"
                  glowColor={glowColor}
                  glowEnabled={glowEnabled}
                  customRodImg={customRodImage}
                />
              </div>

              {/* RIGHT ROD */}
              <div
                onPointerDown={(e) => startDrag(e, 'right')}
                className="absolute z-30 cursor-grab active:cursor-grabbing"
                style={{
                  left: `${effectiveRightPct}%`,
                  top: `${rodOffsetYPx}px`,
                  width: `${rodWidthPx}px`,
                  height: `${rodHeightPct}%`,
                  transform:
                    !customRodImage && rodPreset === 'hand_katana'
                      ? 'translateX(-10%)'
                      : 'translateX(-50%)'
                }}
              >
                <RodGraphic
                  preset={rodPreset}
                  side="right"
                  glowColor={glowColor}
                  glowEnabled={glowEnabled}
                  customRodImg={customRodImage}
                />
              </div>
            </div>
          </div>

          {/* Floating Stage Controls */}
          {!is916Mode && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-slate-900/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 shadow-xl"
            >
              <button
                type="button"
                onClick={handleReset}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                title="Khép 2 que về giữa (R)"
              >
                <RotateCcw size={12} /> Khép lại
              </button>
              <span className="text-[11px] font-bold text-sky-300 tabular-nums w-10 text-center">
                {currentOpenPct}%
              </span>
              <button
                type="button"
                onClick={() => setSymmetricOpen(currentOpenPct >= 95 ? 0 : 100)}
                className="px-3 py-1 rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white text-[11px] font-bold cursor-pointer shadow"
              >
                {currentOpenPct >= 95 ? 'Thu vào' : 'Tách hết'}
              </button>
              <button
                type="button"
                onClick={() => setIs916Mode(!is916Mode)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Phóng to 9:16"
              >
                {is916Mode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
