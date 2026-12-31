import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import {
  Tablet,
  Minus,
  Trash2,
  RotateCcw,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Eraser,
  Image as ImageIcon,
  ImagePlus,
  ArrowUpDown,
  Plus,
  Sliders,
  X,
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';
import { createStoryParticles, PARTICLE_DEFAULTS, PARTICLE_RESOLUTION, PARTICLE_STYLES } from '../utils/storyParticles';
import { ParticleControls, SlideParticleButton, SlideParticleDialog } from './StoryParticleControls';
import darkTexture from '../assets/dual-bar/nen-den-van-doc.webp';

const STORAGE_META_KEY = 'story_eraser_meta_v1';
const slideStorageKey = (id) => `story_eraser_slide_${id}`;

const TABLET_BAR_DEFAULTS = { enabled: true, height: 32, color: '#000000', showClock: false };
const MIN_BAR_HEIGHT = 12;
const MAX_BAR_HEIGHT = 120;

const deviceTime = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const deviceDate = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

function TabletClock({ color, height }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    const sync = () => {
      clearTimeout(timer);
      const date = new Date();
      setNow(date);
      timer = setTimeout(sync, 60000 - date.getTime() % 60000);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const [r, g, b] = color.slice(1).match(/../g).map(hex => parseInt(hex, 16) / 255);
  const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
  return (
    <time
      dateTime={now.toISOString()}
      className="flex items-center justify-center gap-3 font-semibold tabular-nums leading-none"
      style={{
        color: brightness > 0.5 ? '#000000' : '#ffffff',
        fontSize: Math.min(28, Math.max(10, Math.round(height * 0.46))),
      }}
    >
      <span>{deviceTime.format(now)}</span>
      <span className="font-normal">{deviceDate.format(now)}</span>
    </time>
  );
}

function TabletBarSettings({ value, onChange }) {
  const update = (changes) => onChange({ ...value, ...changes });
  return (
    <section className="bg-slate-900/60 border border-slate-700/80 rounded-2xl p-3.5 text-xs shrink-0">
      <label className="flex items-center justify-between gap-2 cursor-pointer">
        <span className="flex items-center gap-2 font-bold uppercase tracking-wide">
          <Tablet size={16} className="text-teal-300" /> 3. Dải màu trên cùng
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Dải màu trên cùng"
          checked={value.enabled}
          onChange={(e) => update({ enabled: e.target.checked })}
          className="appearance-none w-10 h-6 rounded-full bg-slate-600 checked:bg-teal-500 cursor-pointer p-1 before:block before:size-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
        />
      </label>
      <p className="text-[11px] text-slate-400 mt-1.5">
        Chừa chỗ cho thanh trạng thái của máy tính bảng khi khởi chạy.
      </p>
      {value.enabled && (
        <div className="mt-3 flex flex-col gap-2.5 text-slate-300">
          <label className="flex items-center gap-2 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={value.showClock}
              onChange={(e) => update({ showClock: e.target.checked })}
              className="size-4 accent-teal-400"
            />
            Hiện ngày giờ trên dải màu
          </label>
          <div className="flex items-center justify-between">
            <span>Chiều cao</span>
            <span className="font-mono text-teal-300">{value.height} px</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Giảm chiều cao dải màu"
              disabled={value.height <= MIN_BAR_HEIGHT}
              onClick={() => update({ height: value.height - 1 })}
              className="size-9 rounded-lg bg-slate-800 grid place-items-center cursor-pointer disabled:opacity-40"
            >
              <Minus size={16} />
            </button>
            <input
              type="range"
              aria-label="Chiều cao dải màu"
              min={MIN_BAR_HEIGHT}
              max={MAX_BAR_HEIGHT}
              value={value.height}
              onChange={(e) => update({ height: Number(e.target.value) })}
              className="flex-1 min-w-0 h-9 accent-teal-400 cursor-pointer"
            />
            <button
              type="button"
              aria-label="Tăng chiều cao dải màu"
              disabled={value.height >= MAX_BAR_HEIGHT}
              onClick={() => update({ height: value.height + 1 })}
              className="size-9 rounded-lg bg-slate-800 grid place-items-center cursor-pointer disabled:opacity-40"
            >
              <Plus size={16} />
            </button>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="flex-1">Màu dải</span>
            <span className="font-mono text-[11px] uppercase">{value.color}</span>
            <input
              type="color"
              aria-label="Màu dải"
              value={value.color}
              onChange={(e) => update({ color: e.target.value })}
              className="w-16 h-9 p-0.5 bg-slate-800 border border-slate-600 rounded-lg cursor-pointer"
            />
          </label>
        </div>
      )}
    </section>
  );
}

function CenteredSizeSlider({ label, value, onChange, unit = '%', min = 1, max = 999, compact = false }) {
  const [dragCenter, setDragCenter] = useState(null);
  const activeCenter = dragCenter ?? value;
  const halfSpan = Math.max(12, Math.round(Math.max(10, activeCenter) * 0.6));
  const sliderMin = Math.max(min, activeCenter - halfSpan);
  const sliderMax = Math.min(max, activeCenter + halfSpan);
  const span = Math.max(1, sliderMax - sliderMin);
  // Keep thumb centered at rest by ensuring symmetric bounds around activeCenter when possible
  const symHalf = Math.max(6, Math.min(activeCenter - min, max - activeCenter, halfSpan));
  const effectiveMin = dragCenter !== null ? sliderMin : Math.max(min, activeCenter - symHalf);
  const effectiveMax = dragCenter !== null ? sliderMax : Math.min(max, activeCenter + symHalf);
  const safeVal = Math.max(effectiveMin, Math.min(effectiveMax, value));

  return (
    <div className="flex flex-col gap-1">
      <div className={`flex justify-between ${compact ? 'text-[10px]' : 'text-[11px]'} text-slate-300`}>
        <span>{label}</span>
        <span className="font-mono text-sky-300">{value}{unit}</span>
      </div>
      <input
        type="range"
        min={effectiveMin}
        max={Math.max(effectiveMin + 1, effectiveMax)}
        value={safeVal}
        onPointerDown={() => setDragCenter(value)}
        onChange={(e) => {
          if (dragCenter === null) setDragCenter(value);
          onChange(Math.max(min, Math.min(max, Number(e.target.value))));
        }}
        onPointerUp={() => setDragCenter(null)}
        onPointerCancel={() => setDragCenter(null)}
        onBlur={() => setDragCenter(null)}
        className="accent-sky-400 cursor-pointer"
        data-span={span}
      />
    </div>
  );
}

function makeSampleSvg(bg1, bg2, emoji, title, subtitle) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 960">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="540" height="960" fill="url(#g)"/>
    <circle cx="270" cy="400" r="145" fill="rgba(255,255,255,0.22)"/>
    <text x="270" y="445" font-size="140" text-anchor="middle">${emoji}</text>
    <text x="270" y="620" font-size="40" font-weight="900" font-family="system-ui,sans-serif" fill="#ffffff" text-anchor="middle">${title}</text>
    <text x="270" y="672" font-size="24" font-weight="600" font-family="system-ui,sans-serif" fill="rgba(255,255,255,0.9)" text-anchor="middle">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const SAMPLE_SLIDES = [
  {
    id: 'sample_1',
    name: 'Cảnh 1 - Bắt đầu',
    isSample: true,
    url: makeSampleSvg('#0ea5e9', '#1d4ed8', '🦊', 'Cảnh 1', 'Tẩy để mở cảnh tiếp theo'),
  },
  {
    id: 'sample_2',
    name: 'Cảnh 2 - Khám phá',
    isSample: true,
    url: makeSampleSvg('#10b981', '#047857', '🗺️', 'Cảnh 2', 'Tiếp tục tẩy để xem tiếp'),
  },
  {
    id: 'sample_3',
    name: 'Cảnh 3 - Kết thúc',
    isSample: true,
    url: makeSampleSvg('#f59e0b', '#b45309', '🏆', 'Cảnh cuối', 'Hoàn thành câu chuyện!'),
  },
];

// Keep the part of a fast stroke between the image edge and the first/last
// on-image sample. Clamping x and y separately would drag along the border.
function imageEdgePoint(inside, outside, rect) {
  const dx = outside.cx - inside.cx;
  const dy = outside.cy - inside.cy;
  const tx = dx ? (rect.x + (dx > 0 ? rect.w : 0) - inside.cx) / dx : Infinity;
  const ty = dy ? (rect.y + (dy > 0 ? rect.h : 0) - inside.cy) / dy : Infinity;
  const t = Math.min(1, tx, ty);
  return {
    x: inside.x + (outside.x - inside.x) * t,
    y: inside.y + (outside.y - inside.y) * t,
    cx: inside.cx + dx * t,
    cy: inside.cy + dy * t,
  };
}

export default function StoryEraser({ is916Mode, setIs916Mode }) {
  const initialMeta = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_META_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();

  const [slides, setSlides] = useState(() =>
    Array.isArray(initialMeta.slides) && initialMeta.slides.length > 0 ? initialMeta.slides : SAMPLE_SLIDES
  );
  const [slideUrls, setSlideUrls] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [slideResetTick, setSlideResetTick] = useState(0);
  const [particleSlideId, setParticleSlideId] = useState(null);
  const [erasedPct, setErasedPct] = useState(0);

  // Frame size & position on 540x960 stage
  const [frameWidthPct, setFrameWidthPct] = useState(initialMeta.frameWidthPct ?? 92);
  const [frameHeightPct, setFrameHeightPct] = useState(initialMeta.frameHeightPct ?? 88);
  const [frameOffsetX, setFrameOffsetX] = useState(initialMeta.frameOffsetX ?? 0);
  const [frameOffsetY, setFrameOffsetY] = useState(initialMeta.frameOffsetY ?? 0);
  const [frameRadius, setFrameRadius] = useState(initialMeta.frameRadius ?? 20);
  const [imageFit, setImageFit] = useState(initialMeta.imageFit ?? 'cover'); // 'contain' | 'cover'
  const [aspectRatio, setAspectRatio] = useState(initialMeta.aspectRatio ?? 'auto'); // 'free' | 'auto' | '1:1' | '4:5' | '3:4' | '9:16' | '16:9' | '4:3'
  const [currentImgRatio, setCurrentImgRatio] = useState(1);

  // Background
  const [bgMode, setBgMode] = useState(initialMeta.bgMode ?? 'studio'); // 'studio' | 'paper' | 'dark' | 'custom'
  const [customBgColor, setCustomBgColor] = useState(initialMeta.customBgColor ?? '#0f172a');
  const [tabletBar, setTabletBar] = useState(() => ({
    ...TABLET_BAR_DEFAULTS,
    ...initialMeta.tabletBar,
  }));

  // Brush & effect settings
  const [brushSize, setBrushSize] = useState(initialMeta.brushSize ?? 58);
  const [brushPreviewVisible, setBrushPreviewVisible] = useState(false);
  const brushPreviewTimerRef = useRef(null);
  const triggerBrushPreview = useCallback(() => {
    setBrushPreviewVisible(true);
    if (brushPreviewTimerRef.current) clearTimeout(brushPreviewTimerRef.current);
    brushPreviewTimerRef.current = setTimeout(() => {
      setBrushPreviewVisible(false);
    }, 3000);
  }, []);
  useEffect(
    () => () => {
      if (brushPreviewTimerRef.current) clearTimeout(brushPreviewTimerRef.current);
    },
    []
  );
  const [brushSoftness, setBrushSoftness] = useState(initialMeta.brushSoftness ?? 35);
  const [brushShape, setBrushShape] = useState(initialMeta.brushShape ?? 'circle'); // 'circle' | 'cloud' | 'star'
  const [particleType, setParticleType] = useState(
    initialMeta.particleType === 'off' || Object.hasOwn(PARTICLE_STYLES, initialMeta.particleType)
      ? initialMeta.particleType : 'sparkle'
  );
  const [particleSettings, setParticleSettings] = useState(() => ({
    ...PARTICLE_DEFAULTS,
    ...initialMeta.particleSettings,
  }));
  const [cursorGlow, setCursorGlow] = useState(initialMeta.cursorGlow ?? true);
  const [cursorGlowColor, setCursorGlowColor] = useState(initialMeta.cursorGlowColor ?? '#38bdf8');
  const [frameBorderStyle, setFrameBorderStyle] = useState(initialMeta.frameBorderStyle ?? 'none'); // 'none' | 'white' | 'glow' | 'comic'
  const [frameBorderWidth, setFrameBorderWidth] = useState(initialMeta.frameBorderWidth ?? 6);
  const [frameBorderColor, setFrameBorderColor] = useState(initialMeta.frameBorderColor ?? '#38bdf8');
  const [autoAdvancePct, setAutoAdvancePct] = useState(() => {
    const saved = initialMeta.autoAdvancePct;
    return saved !== undefined && saved !== 72 ? saved : 98;
  });
  const [showCursorRing, setShowCursorRing] = useState(initialMeta.showCursorRing ?? true);
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta.pcStageRotation ?? 0);

  // UI state
  const [mobileTab, setMobileTab] = useState('stage'); // 'stage' | 'slides' | 'settings'
  const [activeRightSection, setActiveRightSection] = useState('brush'); // 'brush' | 'frame' | 'audio'
  const [dragUploadZone, setDragUploadZone] = useState(false);
  const bulkInputRef = useRef(null);
  const [dragSlideIdx, setDragSlideIdx] = useState(null);
  const [stageScale, setStageScale] = useState(1);
  const [stageSize, setStageSize] = useState({ w: 540, h: 960 });
  const [isPortraitStage, setIsPortraitStage] = useState(true);

  const stageWrapRef = useRef(null);
  const canvasRef = useRef(null);
  const fxCanvasRef = useRef(null);
  const cursorRingRef = useRef(null);
  const lastPctUiAtRef = useRef(0);
  const fadingOutRef = useRef(false);
  const fadeTimerRef = useRef(null);
  const particlesRef = useRef(null);
  const imageCacheRef = useRef(new Map());
  const strokeRef = useRef(null);
  const gridRef = useRef(new Uint8Array(36 * 48));
  const drawnRectRef = useRef(null);
  const erasedPctRef = useRef(0);

  // Hydrate uploaded slide URLs from IndexedDB
  useEffect(() => {
    let active = true;
    slides.forEach((s) => {
      if (s.isSample || slideUrls[s.id]) return;
      loadLocalImage(slideStorageKey(s.id)).then((url) => {
        if (active && url) {
          setSlideUrls((prev) => ({ ...prev, [s.id]: url }));
        }
      });
    });
    return () => {
      active = false;
    };
  }, [slides, slideUrls]);

  // Save metadata
  useEffect(() => {
    try {
      const compactSlides = slides.map((s) =>
        s.isSample ? s : { id: s.id, name: s.name, isSample: false, particles: s.particles }
      );
      localStorage.setItem(
        STORAGE_META_KEY,
        JSON.stringify({
          slides: compactSlides,
          frameWidthPct,
          frameHeightPct,
          frameOffsetX,
          frameOffsetY,
          frameRadius,
          imageFit,
          aspectRatio,
          bgMode,
          customBgColor,
          tabletBar,
          brushSize,
          brushSoftness,
          brushShape,
          particleType,
          particleSettings,
          cursorGlow,
          cursorGlowColor,
          frameBorderStyle,
          frameBorderWidth,
          frameBorderColor,
          autoAdvancePct,
          showCursorRing,
          pcStageRotation,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    slides,
    frameWidthPct,
    frameHeightPct,
    frameOffsetX,
    frameOffsetY,
    frameRadius,
    imageFit,
    aspectRatio,
    bgMode,
    customBgColor,
    tabletBar,
    brushSize,
    brushSoftness,
    brushShape,
    particleType,
    particleSettings,
    cursorGlow,
    cursorGlowColor,
    frameBorderStyle,
    frameBorderWidth,
    frameBorderColor,
    autoAdvancePct,
    showCursorRing,
    pcStageRotation,
  ]);

  // Responsive stage scale (540x960 mobile-first)
  useLayoutEffect(() => {
    const wrap = stageWrapRef.current;
    if (!wrap) return;
    const updateScale = () => {
      // Size the image to the remaining space, but use the full device for orientation.
      const { width: rawW, height: rawH } = wrap.getBoundingClientRect();
      if (!rawW || !rawH) return;
      const pad = is916Mode ? 0 : rawW < 640 ? 10 : 28;
      const portraitMode = is916Mode ? wrap.parentElement.clientHeight >= rawW : pcStageRotation === 0;
      setIsPortraitStage(portraitMode);
      if (is916Mode) {
        const effW = portraitMode ? rawW : rawH;
        const effH = portraitMode ? rawH : rawW;
        const scale = Math.min(effW / 540, effH / 960);
        const w = Math.max(540, Math.round(effW / scale));
        const h = Math.max(960, Math.round(effH / scale));
        setStageSize({ w, h });
        setStageScale(scale);
      } else {
        setStageSize({ w: 540, h: 960 });
        const baseW = portraitMode ? 540 : 960;
        const baseH = portraitMode ? 960 : 540;
        const scale = Math.min((rawW - pad) / baseW, (rawH - pad) / baseH);
        setStageScale(Math.max(0.2, Math.min(1.5, scale)));
      }
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [is916Mode, pcStageRotation, mobileTab]);

  const getSlideSrc = useCallback(
    (s) => {
      if (!s) return null;
      return s.isSample ? s.url : slideUrls[s.id] || null;
    },
    [slideUrls]
  );

  const safeIdx = Math.min(currentIdx, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeIdx];
  const activeParticleType = currentSlide?.particles?.type ?? particleType;
  const activeParticleSettings = currentSlide?.particles?.settings ?? particleSettings;
  const particleSlideIndex = particleSlideId === null ? -1 : slides.findIndex(s => s.id === particleSlideId);
  const particleSlide = slides[particleSlideIndex];
  const nextSlide = safeIdx < slides.length - 1 ? slides[safeIdx + 1] : null;
  const currentSrc = getSlideSrc(currentSlide);
  const nextSrc = getSlideSrc(nextSlide);
  const hasNext = Boolean(nextSlide);

  useEffect(() => {
    if (!currentSrc) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const w = img.naturalWidth || img.width || 1;
      const h = img.naturalHeight || img.height || 1;
      if (w > 0 && h > 0) setCurrentImgRatio(w / h);
    };
    img.src = currentSrc;
    return () => {
      cancelled = true;
    };
  }, [currentSrc]);

  const RATIO_MAP = {
    '1:1': 1,
    '4:5': 4 / 5,
    '3:4': 3 / 4,
    '9:16': 9 / 16,
    '16:9': 16 / 9,
    '4:3': 4 / 3,
  };
  const stageW = stageSize.w;
  const stageH = stageSize.h;
  const frameW = Math.round((stageW * frameWidthPct) / 100);
  const frameH =
    aspectRatio === 'free'
      ? Math.round((stageH * frameHeightPct) / 100)
      : Math.max(80, Math.min(stageH, Math.round(frameW / (aspectRatio === 'auto' ? currentImgRatio : (RATIO_MAP[aspectRatio] || 1)))));

  // Preload current & next slide images into memory so canvas redraw is synchronous (zero flicker)
  useEffect(() => {
    [currentSrc, nextSrc].forEach((src) => {
      if (!src || imageCacheRef.current.has(src)) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = src;
      imageCacheRef.current.set(src, img);
    });
  }, [currentSrc, nextSrc]);

  useLayoutEffect(() => {
    strokeRef.current = null;
    if (cursorRingRef.current) cursorRingRef.current.style.display = 'none';
  }, [is916Mode, isPortraitStage, currentSrc, safeIdx, hasNext, frameW, frameH, imageFit]);

  // Draw current top image onto eraser canvas synchronously when cached (no 1-frame flash)
  useLayoutEffect(() => {
    drawnRectRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas || !currentSrc || !hasNext) return;
    let cancelled = false;
    fadingOutRef.current = false;
    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    canvas.style.transition = 'none';
    canvas.style.opacity = '1';
    erasedPctRef.current = 0;
    setErasedPct(0);
    gridRef.current.fill(0);

    const cw = Math.max(100, frameW * 2);
    const ch = Math.max(100, frameH * 2);

    const paintImage = (img) => {
      if (cancelled) return;
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      const ctx = canvas.getContext('2d');
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cw, ch);
      const iw = img.naturalWidth || img.width || cw;
      const ih = img.naturalHeight || img.height || ch;
      const scale =
        imageFit === 'cover' ? Math.max(cw / iw, ch / ih) : Math.min(cw / iw, ch / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (cw - dw) / 2;
      const dy = (ch - dh) / 2;
      drawnRectRef.current = {
        x: Math.max(0, Math.floor(dx)),
        y: Math.max(0, Math.floor(dy)),
        w: Math.min(cw, Math.ceil(dw)),
        h: Math.min(ch, Math.ceil(dh)),
      };
      ctx.drawImage(img, dx, dy, dw, dh);
    };

    let img = imageCacheRef.current.get(currentSrc);
    if (!img) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = currentSrc;
      imageCacheRef.current.set(currentSrc, img);
    }
    if (img.complete && (img.naturalWidth || img.width) > 0) {
      paintImage(img);
    } else {
      const onLoad = () => paintImage(img);
      img.addEventListener('load', onLoad, { once: true });
      return () => {
        cancelled = true;
        img.removeEventListener('load', onLoad);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [currentSrc, hasNext, frameW, frameH, imageFit, safeIdx, slideResetTick]);

  const advanceToNext = useCallback(() => {
    if (fadingOutRef.current || safeIdx >= slides.length - 1) return;
    const canvas = canvasRef.current;
    if (!canvas) {
      setCurrentIdx((idx) => Math.min(slides.length - 1, idx + 1));
      return;
    }
    fadingOutRef.current = true;
    canvas.style.transition = 'opacity 320ms ease-out';
    canvas.style.opacity = '0';
    fadeTimerRef.current = setTimeout(() => {
      fadeTimerRef.current = null;
      setCurrentIdx((idx) => Math.min(slides.length - 1, idx + 1));
    }, 330);
  }, [safeIdx, slides.length]);

  const resetCurrentSlide = useCallback(() => {
    strokeRef.current = null;
    particlesRef.current?.clear();
    fadingOutRef.current = false;
    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (canvasRef.current) {
      canvasRef.current.style.transition = 'none';
      canvasRef.current.style.opacity = '1';
    }
    erasedPctRef.current = 0;
    setErasedPct(0);
    gridRef.current.fill(0);
    setSlideResetTick((t) => t + 1);
  }, []);

  const resetStory = useCallback(() => {
    resetCurrentSlide();
    setCurrentIdx(0);
  }, [resetCurrentSlide]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (particleSlide) return;
      if (e.key === 'Escape' && is916Mode) setIs916Mode(false);
      const tag = (e.target?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key.toLowerCase() === 'r' || e.code === 'KeyR')) {
        e.preventDefault();
        resetStory();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [is916Mode, setIs916Mode, resetStory, particleSlide]);

  const toCanvasLocal = useCallback(
    (clientX, clientY) => {
      const canvas = canvasRef.current;
      const image = drawnRectRef.current;
      if (!canvas || !image) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const rx = (clientX - rect.left) / rect.width;
      const ry = (clientY - rect.top) / rect.height;
      const u = isPortraitStage ? rx : 1 - ry;
      const v = isPortraitStage ? ry : rx;
      const cx = u * canvas.width;
      const cy = v * canvas.height;
      const inImage = cx >= image.x && cx <= image.x + image.w &&
        cy >= image.y && cy <= image.y + image.h;
      // The rounded frame clips the canvas at the corners, even during pointer capture.
      const nearCorner = Math.min(u, 1 - u) * frameW < frameRadius &&
        Math.min(v, 1 - v) * frameH < frameRadius;
      const inside = inImage && (!nearCorner || document.elementFromPoint(clientX, clientY) === canvas);
      return { x: u * frameW, y: v * frameH, cx, cy, inside };
    },
    [frameW, frameH, frameRadius, isPortraitStage]
  );

  useLayoutEffect(() => {
    if (activeParticleType === 'off' || !hasNext || !fxCanvasRef.current) return;
    const fx = createStoryParticles(fxCanvasRef.current, activeParticleType);
    particlesRef.current = fx;
    return () => {
      fx.clear();
      particlesRef.current = null;
    };
  }, [activeParticleType, hasNext, safeIdx, currentSrc, frameW, frameH, imageFit]);

  useEffect(() => () => {
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
  }, []);

  const brushStamp = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const r = Math.max(4, brushSize);
    const size = r * 2;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    const softRatio = Math.max(0, Math.min(0.95, brushSoftness / 100));
    if (brushShape === 'star') {
      octx.fillStyle = 'rgba(0,0,0,1)';
      octx.beginPath();
      for (let k = 0; k < 10; k += 1) {
        const rad = k % 2 === 0 ? r : r * 0.45;
        const ang = -Math.PI / 2 + (k * Math.PI) / 5;
        const sx = r + Math.cos(ang) * rad;
        const sy = r + Math.sin(ang) * rad;
        if (k === 0) octx.moveTo(sx, sy);
        else octx.lineTo(sx, sy);
      }
      octx.closePath();
      octx.fill();
    } else if (brushShape === 'cloud') {
      const puffs = [
        [0, 0, 0.72],
        [-0.42, 0.08, 0.52],
        [0.42, 0.08, 0.52],
        [-0.18, -0.35, 0.52],
        [0.2, -0.32, 0.48],
      ];
      puffs.forEach(([ox, oy, sr]) => {
        const px = r + ox * r;
        const py = r + oy * r;
        const pr = r * sr;
        const grad = octx.createRadialGradient(px, py, pr * (1 - softRatio), px, py, pr);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        octx.fillStyle = grad;
        octx.beginPath();
        octx.arc(px, py, pr, 0, Math.PI * 2);
        octx.fill();
      });
    } else {
      const grad = octx.createRadialGradient(r, r, r * (1 - softRatio), r, r, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(r, r, r, 0, Math.PI * 2);
      octx.fill();
    }
    return off;
  }, [brushSize, brushSoftness, brushShape]);

  const stampEraseSegment = useCallback(
    (p1, p2, start = false) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const rCanvas = brushSize;
      const softRatio = Math.max(0, Math.min(0.95, brushSoftness / 100));

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      if (brushShape === 'circle' && softRatio <= 0.05) {
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = rCanvas * 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.cx, p1.cy);
        ctx.lineTo(p2.cx, p2.cy);
        ctx.stroke();
      } else if (brushStamp) {
        const dist = Math.hypot(p2.cx - p1.cx, p2.cy - p1.cy);
        const stepPx = Math.max(6, rCanvas * 0.35);
        const steps = Math.max(1, Math.ceil(dist / stepPx));
        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const x = p1.cx + (p2.cx - p1.cx) * t;
          const y = p1.cy + (p2.cy - p1.cy) * t;
          ctx.drawImage(brushStamp, x - rCanvas, y - rCanvas);
        }
      }
      ctx.restore();
      particlesRef.current?.emit(p1, p2, brushSize, activeParticleSettings, start);

      // Fast 36x48 in-memory coverage grid (no getImageData during pointermove!)
      const cols = 36;
      const rows = 48;
      const grid = gridRef.current;
      const cellW = canvas.width / cols;
      const cellH = canvas.height / rows;
      const dist = Math.hypot(p2.cx - p1.cx, p2.cy - p1.cy);
      const effectiveR = rCanvas * (1 - softRatio * 0.55);
      const samples = Math.max(1, Math.ceil(dist / Math.max(8, effectiveR * 0.45)));
      const radSq = effectiveR * effectiveR;
      for (let s = 0; s <= samples; s += 1) {
        const t = s / samples;
        const sx = p1.cx + (p2.cx - p1.cx) * t;
        const sy = p1.cy + (p2.cy - p1.cy) * t;
        const c0 = Math.max(0, Math.floor((sx - effectiveR) / cellW));
        const c1 = Math.min(cols - 1, Math.floor((sx + effectiveR) / cellW));
        const r0 = Math.max(0, Math.floor((sy - effectiveR) / cellH));
        const r1 = Math.min(rows - 1, Math.floor((sy + effectiveR) / cellH));
        for (let r = r0; r <= r1; r += 1) {
          for (let c = c0; c <= c1; c += 1) {
            const gx = (c + 0.5) * cellW;
            const gy = (r + 0.5) * cellH;
            if ((gx - sx) ** 2 + (gy - sy) ** 2 <= radSq) {
              grid[r * cols + c] = 1;
            }
          }
        }
      }
      let covered = 0;
      for (let i = 0; i < grid.length; i += 1) covered += grid[i];
      const pct = Math.round((covered / grid.length) * 100);
      erasedPctRef.current = pct;
      const nowMs = performance.now();
      if (nowMs - lastPctUiAtRef.current > 180) {
        lastPctUiAtRef.current = nowMs;
        setErasedPct(pct);
      }
    },
    [brushSize, brushSoftness, brushShape, brushStamp, activeParticleSettings]
  );

  const updateCursorRingDom = (pt) => {
    const el = cursorRingRef.current;
    if (!el) return;
    if (!pt) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.style.left = `${pt.x}px`;
    el.style.top = `${pt.y}px`;
  };

  const handlePointerDown = (e) => {
    if (!hasNext || fadingOutRef.current || strokeRef.current || e.button !== 0) return;
    if (e.target.closest('button')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pt = toCanvasLocal(e.clientX, e.clientY);
    strokeRef.current = { id: e.pointerId, last: pt, erased: !!pt?.inside };
    updateCursorRingDom(pt?.inside ? pt : null);
    if (pt?.inside) stampEraseSegment(pt, pt, true);
  };

  const handlePointerMove = (e) => {
    const stroke = strokeRef.current;
    if (stroke && stroke.id !== e.pointerId) return;
    const pt = toCanvasLocal(e.clientX, e.clientY);
    updateCursorRingDom(pt?.inside ? pt : null);
    if (!stroke || fadingOutRef.current) return;
    const prev = stroke.last;
    stroke.last = pt;
    if (!pt || (!prev?.inside && !pt.inside)) return;
    const image = drawnRectRef.current;
    if (!prev) {
      stampEraseSegment(pt, pt, true);
    } else if (!prev.inside) {
      const entry = imageEdgePoint(pt, prev, image);
      stampEraseSegment(entry, entry, true);
      stampEraseSegment(entry, pt);
    } else {
      stampEraseSegment(prev, pt.inside ? pt : imageEdgePoint(prev, pt, image));
    }
    stroke.erased = true;
  };

  const handlePointerUp = (e) => {
    const stroke = strokeRef.current;
    if (!stroke || stroke.id !== e.pointerId) return;
    strokeRef.current = null;
    if (e.pointerType !== 'mouse' || e.type !== 'pointerup') updateCursorRingDom(null);
    if (!stroke.erased) return;
    let pct = erasedPctRef.current;
    if (autoAdvancePct > 0 && pct >= Math.max(50, autoAdvancePct - 18)) {
      const canvas = canvasRef.current;
      const dr = drawnRectRef.current;
      if (canvas && dr && dr.w > 0 && dr.h > 0) {
        const imgData = canvas.getContext('2d').getImageData(dr.x, dr.y, dr.w, dr.h).data;
        let totalSample = 0;
        let erasedSample = 0;
        const step = 8;
        for (let py = 0; py < dr.h; py += step) {
          const rowOff = py * dr.w;
          for (let px = 0; px < dr.w; px += step) {
            totalSample += 1;
            if (imgData[(rowOff + px) * 4 + 3] < 24) erasedSample += 1;
          }
        }
        if (totalSample > 0) {
          pct = Math.round((erasedSample / totalSample) * 100);
        }
      }
    }
    erasedPctRef.current = pct;
    setErasedPct(pct);
    if (autoAdvancePct > 0 && pct >= autoAdvancePct) {
      advanceToNext();
    }
  };

  const pointerHandlers = {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerUp,
    onLostPointerCapture: handlePointerUp,
    onPointerLeave: () => updateCursorRingDom(null),
  };

  const handleAddFiles = async (fileList) => {
    const files = Array.from(fileList || [])
      .filter((f) => f.type.startsWith('image/'))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    if (files.length === 0) return;

    const added = [];
    const newUrls = {};
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      const id = `sl_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
      const url = await saveLocalImage(slideStorageKey(id), f);
      added.push({ id, name: f.name.replace(/\.[^.]+$/, ''), isSample: false });
      newUrls[id] = url;
    }
    setSlideUrls((prev) => ({ ...prev, ...newUrls }));
    setSlides((prev) => {
      const onlySamples = prev.every((s) => s.isSample);
      return onlySamples ? added : [...prev, ...added];
    });
    setCurrentIdx(0);
  };

  const handleReplaceSlide = async (id, file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const newId = id.startsWith('sample_') ? `sl_${Date.now()}` : id;
    const url = await saveLocalImage(slideStorageKey(newId), file);
    setSlideUrls((prev) => ({ ...prev, [newId]: url }));
    setSlides((prev) =>
      prev.map((s) =>
        s.id === id ? { id: newId, name: file.name.replace(/\.[^.]+$/, ''), isSample: false, particles: s.particles } : s
      )
    );
  };

  const handleRemoveSlide = (id) => {
    if (slides.length <= 1) return;
    if (!id.startsWith('sample_')) removeLocalImage(slideStorageKey(id));
    setSlides((prev) => prev.filter((s) => s.id !== id));
    setCurrentIdx((idx) => Math.max(0, Math.min(idx, slides.length - 2)));
  };

  const moveSlide = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= slides.length || fromIdx === toIdx) return;
    setSlides((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleRestoreDemo = () => {
    slides.forEach((s) => {
      if (!s.isSample) removeLocalImage(slideStorageKey(s.id));
    });
    setSlides(SAMPLE_SLIDES);
    setSlideUrls({});
    setCurrentIdx(0);
    setErasedPct(0);
  };

  const handleReverseSlides = () => {
    if (slides.length < 2) return;
    setSlides((prev) => [...prev].reverse());
    setCurrentIdx(0);
  };

  const randomizeSlideParticles = () => {
    const types = Object.keys(PARTICLE_STYLES);
    let previous;
    const randomized = slides.map(slide => {
      const current = slide.particles?.type ?? particleType;
      const choices = types.filter(type => type !== previous && type !== current);
      const type = choices[Math.floor(Math.random() * choices.length)];
      previous = type;
      return { ...slide, particles: { type, settings: slide.particles?.settings ?? particleSettings } };
    });
    setSlides(randomized);
  };

  const resetAllSlideParticles = () => {
    setSlides(prev => prev.map(slide =>
      slide.particles ? { ...slide, particles: undefined } : slide
    ));
  };

  const handleClearAllSlides = () => {
    slides.forEach((s) => {
      if (!s.isSample) removeLocalImage(slideStorageKey(s.id));
    });
    setSlides([]);
    setSlideUrls({});
    setCurrentIdx(0);
    setErasedPct(0);
  };

  const stageBgStyle = useMemo(() => {
    if (bgMode === 'dark') {
      return {
        backgroundColor: '#111111',
        backgroundImage: `url(${darkTexture})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    if (bgMode === 'paper') return { backgroundColor: '#ffffff' };
    if (bgMode === 'custom') return { backgroundColor: customBgColor };
    return { backgroundColor: '#0f172a' };
  }, [bgMode, customBgColor]);

  return (
    <div
      {...(is916Mode ? pointerHandlers : {})}
      className={`w-full flex flex-col bg-slate-950 text-slate-100 overflow-hidden select-none ${
        is916Mode ? 'fixed inset-0 h-[100dvh] touch-none' : 'h-full md:flex-row'
      }`}
    >
      {is916Mode && tabletBar.enabled && (
        <div
          className="w-full shrink-0 grid place-items-center"
          style={{
            height: tabletBar.showClock
              ? `calc(${tabletBar.height}px + env(safe-area-inset-top, 0px))`
              : `max(${tabletBar.height}px, env(safe-area-inset-top, 0px))`,
            paddingTop: tabletBar.showClock ? 'env(safe-area-inset-top, 0px)' : 0,
            backgroundColor: tabletBar.color,
          }}
        >
          {tabletBar.showClock && <TabletClock color={tabletBar.color} height={tabletBar.height} />}
        </div>
      )}
      {!is916Mode && particleSlide && (
        <SlideParticleDialog
          slide={particleSlide}
          index={particleSlideIndex}
          count={slides.length}
          src={getSlideSrc(particleSlide)}
          brushSize={brushSize}
          defaults={{ type: particleType, settings: particleSettings }}
          onChange={(particles) => setSlides(prev => prev.map(s =>
            s.id === particleSlideId ? { ...s, particles } : s
          ))}
          onNavigate={(index) => setParticleSlideId(slides[index].id)}
          onClose={() => setParticleSlideId(null)}
        />
      )}
      {/* MOBILE TABS */}
      {!is916Mode && (
        <div className="md:hidden grid grid-cols-3 border-b border-slate-800 bg-slate-900 shrink-0">
          {[
            { id: 'stage', label: '📱 Sân khấu' },
            { id: 'slides', label: `🖼️ Bộ ảnh (${slides.length})` },
            { id: 'settings', label: '⚙️ Cài đặt' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileTab(t.id)}
              className={`py-2.5 text-xs font-bold border-b-2 transition-colors ${mobileTab === t.id
                  ? 'border-sky-400 text-sky-300 bg-slate-800/60'
                  : 'border-transparent text-slate-400'
                }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* LEFT SIDEBAR: BỘ ẢNH KỂ CHUYỆN */}
      {!is916Mode && (
        <aside
          className={`${mobileTab === 'slides' ? 'flex' : 'hidden md:flex'
            } w-full md:w-[340px] flex-1 md:flex-initial min-h-0 bg-slate-900/95 border-r border-slate-800 p-3.5 flex-col gap-3 overflow-y-auto custom-scrollbar shrink-0 z-20`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Eraser size={16} className="text-sky-400" /> Tẩy Ảnh Kể Chuyện
              </h2>
              <p className="text-[11px] text-slate-400">Tẩy ảnh trên để lộ ảnh tiếp theo</p>
            </div>
            <button
              type="button"
              onClick={resetStory}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-sky-300 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw size={12} /> Tẩy lại
            </button>
          </div>

          {/* Bulk upload & quick actions matching AccordionStoryStudio */}
          <input
            ref={bulkInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAddFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => bulkInputRef.current?.click()}
              className="flex-1 py-2 px-3 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImagePlus size={14} /> Chọn Nhiều Ảnh
            </button>
            <button
              type="button"
              onClick={handleRestoreDemo}
              className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              Mẫu Demo
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleReverseSlides}
              disabled={slides.length < 2}
              className="flex-1 py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowUpDown size={13} /> Đảo Chiều
            </button>
            <button
              type="button"
              onClick={handleClearAllSlides}
              disabled={slides.length === 0}
              className="py-1.5 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 disabled:opacity-40 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={13} /> Xóa Hết
            </button>
          </div>

          {/* Progress & quick navigation */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-800/60 border border-slate-700/80 px-2.5 py-2 text-xs">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-30 cursor-pointer"
              title="Ảnh trước"
            >
              <ChevronLeft size={14} />
            </button>
            <div className="text-center">
              <div className="font-bold text-sky-300">
                Cảnh {safeIdx + 1} / {slides.length}
              </div>
              <div className="text-[10px] text-slate-400">
                {hasNext ? `Đã tẩy: ${erasedPct}%` : 'Ảnh cuối cùng'}
              </div>
            </div>
            <button
              type="button"
              disabled={!hasNext}
              onClick={() => setCurrentIdx((i) => Math.min(slides.length - 1, i + 1))}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-30 cursor-pointer"
              title="Ảnh tiếp theo"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {slides.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] text-slate-400">
                Chạm vào tên hiệu ứng dưới mỗi ảnh để đặt hạt bay riêng.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={randomizeSlideParticles}
                  title="Chọn ngẫu nhiên kiểu hạt cho từng ảnh, giữ nguyên các thanh chỉnh"
                  className="flex items-center justify-center gap-1.5 min-h-10 px-2 rounded-xl border border-violet-400/40 bg-violet-400/10 text-violet-200 hover:bg-violet-400/20 cursor-pointer"
                >
                  <Shuffle size={15} /> Ngẫu nhiên
                </button>
                <button
                  type="button"
                  onClick={resetAllSlideParticles}
                  disabled={!slides.some(slide => slide.particles)}
                  title={`Dùng chung cho tất cả ảnh — ${PARTICLE_STYLES[particleType]?.label ?? 'Tắt'}`}
                  className="flex items-center justify-center gap-1.5 min-h-10 px-2 rounded-xl border border-amber-400/40 bg-amber-400/10 text-amber-200 enabled:hover:bg-amber-400/20 enabled:cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={14} /> Dùng chung
                </button>
              </div>
            </div>
          )}
          {/* Slides list */}
          <div className="flex flex-col gap-1.5">
            {slides.length === 0 && (
              <p className="text-[11px] text-slate-400 text-center py-4">
                Chưa có ảnh nào. Bấm <span className="text-sky-300 font-semibold">Chọn Nhiều Ảnh</span> hoặc kéo thả ảnh vào dưới đây.
              </p>
            )}
            {slides.map((s, idx) => {
              const url = getSlideSrc(s);
              const isCur = idx === safeIdx;
              return (
                <div
                  key={s.id}
                  draggable
                  onDragStart={() => setDragSlideIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragSlideIdx !== null && dragSlideIdx !== idx) {
                      moveSlide(dragSlideIdx, idx);
                    }
                    setDragSlideIdx(null);
                  }}
                  onDragEnd={() => setDragSlideIdx(null)}
                  onClick={() => setCurrentIdx(idx)}
                  className={`flex items-center gap-2 rounded-xl border p-1.5 cursor-pointer transition-colors ${isCur
                      ? 'bg-sky-500/15 border-sky-400'
                      : dragSlideIdx === idx
                        ? 'opacity-50 border-slate-500 bg-slate-800'
                        : 'bg-slate-800/70 border-slate-700/80 hover:border-slate-500'
                    }`}
                >
                  <span className="text-[10px] font-mono font-bold text-slate-400 w-5 text-center shrink-0">
                    #{idx + 1}
                  </span>
                  <div className="w-11 h-14 rounded-lg bg-slate-950 border border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                    {url ? <img src={url} alt="" className="w-full h-full object-cover" /> : <ImageIcon size={16} className="text-slate-600" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-bold text-slate-100 truncate">{s.name}</div>
                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="text-[10px] text-sky-400 hover:underline cursor-pointer inline-block mt-0.5"
                    >
                      Đổi ảnh
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          handleReplaceSlide(s.id, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <SlideParticleButton
                      index={idx}
                      type={s.particles?.type ?? particleType}
                      custom={!!s.particles}
                      onOpen={() => setParticleSlideId(s.id)}
                    />
                  </div>
                  <div className="flex flex-col shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSlide(idx, idx - 1)}
                      className="text-[9px] text-slate-400 hover:text-white disabled:opacity-25 px-1 cursor-pointer"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => moveSlide(idx, idx + 1)}
                      className="text-[9px] text-slate-400 hover:text-white disabled:opacity-25 px-1 cursor-pointer"
                    >
                      ▼
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={slides.length <= 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveSlide(s.id);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-400 disabled:opacity-25 cursor-pointer shrink-0"
                    title="Xóa ảnh"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
            <label
              onDragEnter={(e) => {
                e.preventDefault();
                setDragUploadZone(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragUploadZone(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setDragUploadZone(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragUploadZone(false);
                handleAddFiles(e.dataTransfer?.files);
              }}
              className={`mt-1 py-2.5 px-3 rounded-xl border border-dashed flex items-center justify-center gap-1.5 text-[11px] font-semibold cursor-pointer transition-colors ${dragUploadZone
                  ? 'bg-amber-500/15 border-amber-400 text-amber-200 ring-1 ring-inset ring-amber-400/50'
                  : 'bg-slate-800/40 border-slate-700 text-slate-300 hover:border-sky-400'
                }`}
            >
              <Plus size={14} />
              {dragUploadZone ? 'Thả ảnh vào đây để thêm vào cuối' : 'Kéo thả ảnh (thêm vào cuối) hoặc bấm để thêm'}
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </aside>
      )}

      {/* CENTER STAGE */}
      <div
        ref={stageWrapRef}
        className={`${is916Mode || mobileTab === 'stage' ? 'flex' : 'hidden md:flex'
          } flex-1 min-w-0 min-h-0 relative items-center justify-center overflow-hidden bg-slate-950`}
        style={is916Mode ? stageBgStyle : undefined}
      >
        {is916Mode && bgMode === 'studio' && <StageBackgroundOverlay />}
        {is916Mode && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-3 left-3 z-50 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setIs916Mode(false)}
              className="w-9 h-9 rounded-full bg-slate-900/75 hover:bg-slate-800 border border-white/20 text-white grid place-items-center cursor-pointer backdrop-blur"
              title="Thoát (Esc)"
              aria-label="Thoát"
            >
              <X size={16} />
            </button>
            <button
              type="button"
              onClick={resetCurrentSlide}
              className="w-9 h-9 rounded-full bg-slate-900/75 hover:bg-slate-800 border border-white/20 text-white grid place-items-center cursor-pointer backdrop-blur"
              title="Tẩy lại ảnh hiện tại"
              aria-label="Tẩy lại ảnh hiện tại"
            >
              <Eraser size={15} />
            </button>
            <button
              type="button"
              onClick={resetStory}
              className="w-9 h-9 rounded-full bg-slate-900/75 hover:bg-slate-800 border border-white/20 text-white grid place-items-center cursor-pointer backdrop-blur"
              title="Tẩy lại từ đầu (R)"
              aria-label="Tẩy lại từ đầu"
            >
              <RotateCcw size={14} />
            </button>
          </div>
        )}

        <div
          className="relative flex items-center justify-center"
          style={{
            width: isPortraitStage ? stageW * stageScale : stageH * stageScale,
            height: isPortraitStage ? stageH * stageScale : stageW * stageScale,
          }}
        >
          <div
            className="relative shrink-0 overflow-hidden"
            style={{
              width: stageW,
              height: stageH,
              transform: `scale(${stageScale}) rotate(${is916Mode ? (isPortraitStage ? 0 : -90) : pcStageRotation}deg)`,
              transformOrigin: 'center center',
              borderRadius: is916Mode ? 0 : 18,
              boxShadow: is916Mode ? 'none' : '0 24px 60px rgba(0,0,0,0.65)',
              ...(is916Mode ? { backgroundColor: 'transparent' } : stageBgStyle),
            }}
          >
            {!is916Mode && bgMode === 'studio' && <StageBackgroundOverlay />}

            {/* Story Frame */}
            <div
              className="absolute overflow-hidden shadow-xl"
              style={{
                left: stageW / 2 + frameOffsetX - frameW / 2,
                top: stageH / 2 + frameOffsetY - frameH / 2,
                width: frameW,
                height: frameH,
                borderRadius: frameRadius,
                border:
                  frameBorderStyle === 'white'
                    ? `${frameBorderWidth}px solid #ffffff`
                    : frameBorderStyle === 'comic'
                      ? `${frameBorderWidth}px solid #0f172a`
                      : frameBorderStyle === 'glow'
                        ? `${frameBorderWidth}px solid ${frameBorderColor}`
                        : undefined,
                boxShadow:
                  frameBorderStyle === 'glow'
                    ? `0 0 24px ${frameBorderColor}, 0 12px 30px rgba(0,0,0,0.45)`
                    : frameBorderStyle === 'comic'
                      ? '0 8px 0 rgba(15,23,42,0.55)'
                      : undefined,
              }}
            >
              {/* Underlying Image: always show next slide underneath so erasing top reveals it */}
              {(nextSrc || currentSrc) && (
                <img
                  src={hasNext ? nextSrc : currentSrc}
                  alt=""
                  draggable={false}
                  className="w-full h-full pointer-events-none select-none"
                  style={{ objectFit: imageFit }}
                />
              )}

              {/* Top Erasable Canvas */}
              {hasNext && (
                <canvas
                  ref={canvasRef}
                  {...(!is916Mode ? pointerHandlers : {})}
                  className={`absolute inset-0 w-full h-full touch-none ${showCursorRing ? 'cursor-none' : 'cursor-crosshair'
                    }`}
                />
              )}

              {/* Particle FX Overlay */}
              <canvas
                ref={fxCanvasRef}
                width={frameW * PARTICLE_RESOLUTION}
                height={frameH * PARTICLE_RESOLUTION}
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
              />

              {/* Center Brush Size Preview (visible for 3s when adjusting brush size) */}
              {!is916Mode && brushPreviewVisible && (
                <div
                  className={`pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 border-2 border-white ${
                    brushShape === 'star' ? 'rounded-lg rotate-45' : 'rounded-full'
                  }`}
                  style={{
                    width: brushSize,
                    height: brushSize,
                    backgroundColor: 'rgba(255, 255, 255, 0.14)',
                    boxShadow: cursorGlow
                      ? `0 0 16px ${cursorGlowColor}, inset 0 0 10px ${cursorGlowColor}, 0 0 0 1px rgba(0,0,0,0.55)`
                      : '0 0 0 1.5px rgba(0,0,0,0.55)',
                    borderColor: cursorGlow ? cursorGlowColor : '#ffffff',
                  }}
                />
              )}

              {/* Brush Ring Cursor (DOM-positioned for zero React re-renders on move) */}
              {hasNext && showCursorRing && (
                <div
                  ref={cursorRingRef}
                  className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 border-2 border-white ${
                    brushShape === 'star' ? 'rounded-lg rotate-45' : 'rounded-full'
                  }`}
                  style={{
                    display: 'none',
                    width: brushSize,
                    height: brushSize,
                    boxShadow: cursorGlow
                      ? `0 0 14px ${cursorGlowColor}, inset 0 0 8px ${cursorGlowColor}, 0 0 0 1px rgba(0,0,0,0.5)`
                      : '0 0 0 1px rgba(0,0,0,0.5)',
                    borderColor: cursorGlow ? cursorGlowColor : '#ffffff',
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT SIDEBAR: KÍCH THƯỚC, NỀN & NÉT TẨY (Accordion style like AccordionStoryStudio) */}
      {!is916Mode && (
        <aside
          className={`${mobileTab === 'settings' ? 'flex' : 'hidden md:flex'
            } w-full md:w-[340px] flex-1 md:flex-initial min-h-0 bg-slate-900/95 border-l border-slate-800 p-3.5 flex-col gap-3 overflow-y-auto custom-scrollbar shrink-0 z-20`}
        >
          {/* Section 1: Brush */}
          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setActiveRightSection(activeRightSection === 'brush' ? null : 'brush')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Eraser size={15} className="text-sky-400" /> 1. Nét Bút Tẩy & Chuyển Cảnh
              </span>
              {activeRightSection === 'brush' ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {(activeRightSection === 'brush' || mobileTab === 'settings') && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-2.5 text-xs">
                <CenteredSizeSlider
                  label="Độ lớn nét bút"
                  value={brushSize}
                  unit="px"
                  min={6}
                  max={260}
                  onChange={(next) => {
                    setBrushSize(next);
                    triggerBrushPreview();
                  }}
                />
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Độ mềm viền tẩy</span>
                    <span className="font-mono text-sky-300">{brushSoftness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={90}
                    value={brushSoftness}
                    onChange={(e) => setBrushSoftness(Number(e.target.value))}
                    className="accent-sky-400 cursor-pointer"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Tẩy đủ mức để hiện ảnh dưới</span>
                    <span className="font-mono text-emerald-300">
                      {autoAdvancePct > 0 ? `${autoAdvancePct}%` : 'Thủ công'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={autoAdvancePct}
                    onChange={(e) => setAutoAdvancePct(Number(e.target.value))}
                    className="accent-emerald-400 cursor-pointer"
                  />
                </div>
                <label className="flex items-center justify-between text-[11px] text-slate-200 cursor-pointer pt-1">
                  <span>Hiện vòng tròn đầu tẩy</span>
                  <input
                    type="checkbox"
                    checked={showCursorRing}
                    onChange={(e) => setShowCursorRing(e.target.checked)}
                    className="accent-sky-400"
                  />
                </label>

                <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
                  <span className="text-[11px] font-semibold text-sky-300">Hình dáng đầu tẩy</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'circle', label: '⚪ Tròn' },
                      { id: 'cloud', label: '☁️ Đám mây' },
                      { id: 'star', label: '⭐ Ngôi sao' },
                    ].map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => setBrushShape(sh.id)}
                        className={`py-1.5 px-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          brushShape === sh.id
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>

                <ParticleControls
                  type={particleType}
                  onSelect={setParticleType}
                  settings={particleSettings}
                  onChange={setParticleSettings}
                />

                <div className="flex items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cursorGlow}
                      onChange={(e) => setCursorGlow(e.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Phát sáng đầu tẩy</span>
                  </label>
                  {cursorGlow && (
                    <input
                      type="color"
                      value={cursorGlowColor}
                      onChange={(e) => setCursorGlowColor(e.target.value)}
                      className="w-7 h-6 rounded cursor-pointer bg-transparent"
                      title="Màu phát sáng đầu tẩy"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Frame Size & Background */}
          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setActiveRightSection(activeRightSection === 'frame' ? null : 'frame')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Sliders size={15} className="text-amber-400" /> 2. Kích Thước, Khung & Nền
              </span>
              {activeRightSection === 'frame' ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {(activeRightSection === 'frame' || mobileTab === 'settings') && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-3 text-xs">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-300">Tỉ lệ khung ảnh</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'auto', label: 'Theo ảnh' },
                      { id: '1:1', label: '1:1' },
                      { id: '4:5', label: '4:5' },
                      { id: '3:4', label: '3:4' },
                      { id: '9:16', label: '9:16' },
                      { id: '16:9', label: '16:9' },
                      { id: '4:3', label: '4:3' },
                      { id: 'free', label: 'Tự do' },
                    ].map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setAspectRatio(r.id);
                          if (r.id !== 'auto') setImageFit('cover');
                        }}
                        className={`py-1 px-1 rounded-lg border text-[10px] font-bold cursor-pointer ${aspectRatio === r.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <CenteredSizeSlider
                    label={aspectRatio === 'free' ? 'Rộng' : 'Cỡ khung'}
                    value={frameWidthPct}
                    unit="%"
                    min={20}
                    max={150}
                    compact
                    onChange={setFrameWidthPct}
                  />
                  {aspectRatio === 'free' ? (
                    <CenteredSizeSlider
                      label="Cao"
                      value={frameHeightPct}
                      unit="%"
                      min={20}
                      max={150}
                      compact
                      onChange={setFrameHeightPct}
                    />
                  ) : (
                    <div className="flex flex-col justify-center rounded-lg bg-slate-800/70 border border-slate-700/80 px-2 py-1 text-[10px]">
                      <span className="text-slate-400">Kích thước</span>
                      <span className="font-mono font-bold text-sky-300">{frameW} × {frameH}</span>
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-slate-300">
                      <span>Vị trí X</span>
                      <span className="font-mono text-sky-300">{frameOffsetX}</span>
                    </div>
                    <input
                      type="range"
                      min={-200}
                      max={200}
                      value={frameOffsetX}
                      onChange={(e) => setFrameOffsetX(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-slate-300">
                      <span>Vị trí Y</span>
                      <span className="font-mono text-sky-300">{frameOffsetY}</span>
                    </div>
                    <input
                      type="range"
                      min={-260}
                      max={260}
                      value={frameOffsetY}
                      onChange={(e) => setFrameOffsetY(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>
                <CenteredSizeSlider
                  label="Bo góc khung ảnh"
                  value={frameRadius}
                  unit="px"
                  min={0}
                  max={100}
                  onChange={setFrameRadius}
                />
                <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-800">
                  <span className="text-[11px] font-semibold text-amber-300">Viền khung ảnh</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'none', label: 'Không' },
                      { id: 'white', label: 'Trắng' },
                      { id: 'glow', label: 'Phát sáng' },
                      { id: 'comic', label: 'Truyện' },
                    ].map((fb) => (
                      <button
                        key={fb.id}
                        type="button"
                        onClick={() => setFrameBorderStyle(fb.id)}
                        className={`py-1 px-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                          frameBorderStyle === fb.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {fb.label}
                      </button>
                    ))}
                  </div>
                  {frameBorderStyle !== 'none' && (
                    <div className="flex items-center gap-2 pt-1">
                      <div className="flex-1">
                        <CenteredSizeSlider
                          label="Độ dày viền"
                          value={frameBorderWidth}
                          unit="px"
                          min={1}
                          max={24}
                          compact
                          onChange={setFrameBorderWidth}
                        />
                      </div>
                      {frameBorderStyle === 'glow' && (
                        <input
                          type="color"
                          value={frameBorderColor}
                          onChange={(e) => setFrameBorderColor(e.target.value)}
                          className="w-8 h-7 rounded cursor-pointer bg-transparent shrink-0"
                          title="Màu viền phát sáng"
                        />
                      )}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'contain', label: 'Vừa khung (Đủ ảnh)' },
                    { id: 'cover', label: 'Cắt theo tỉ lệ' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setImageFit(m.id)}
                      className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${imageFit === m.id
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
                  <span className="text-[11px] font-semibold text-emerald-300">Nền sân khấu</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'studio', label: 'Nền Studio' },
                      { id: 'paper', label: 'Giấy trắng' },
                      { id: 'dark', label: 'Đen vân dọc' },
                      { id: 'custom', label: 'Màu tùy chọn' },
                    ].map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBgMode(b.id)}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${bgMode === b.id
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                          }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                  {bgMode === 'custom' && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-300">Chọn màu nền</span>
                      <input
                        type="color"
                        value={customBgColor}
                        onChange={(e) => setCustomBgColor(e.target.value)}
                        className="w-8 h-7 rounded cursor-pointer bg-transparent"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <TabletBarSettings value={tabletBar} onChange={setTabletBar} />

          {/* Orientation */}
          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl p-3 flex flex-col gap-2.5 text-xs shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Chiều sân khấu PC</span>
              <button
                type="button"
                onClick={() => setPcStageRotation((r) => (r === 0 ? -90 : 0))}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-sky-300 cursor-pointer"
              >
                {pcStageRotation === 0 ? '📱 Đứng (0°)' : '🖥️ Ngang (-90°)'}
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
