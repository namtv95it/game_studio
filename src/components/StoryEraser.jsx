import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import {
  Upload,
  Trash2,
  RotateCcw,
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
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';
import darkTexture from '../assets/dual-bar/nen-den-van-doc.webp';

const STORAGE_META_KEY = 'story_eraser_meta_v1';
const slideStorageKey = (id) => `story_eraser_slide_${id}`;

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

let sharedAudioCtx = null;
function playWipeChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => { });
    const now = sharedAudioCtx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = sharedAudioCtx.createOscillator();
      const g = sharedAudioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      g.gain.setValueAtTime(0.001, now + i * 0.06);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.06 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.22);
      osc.connect(g);
      g.connect(sharedAudioCtx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.24);
    });
  } catch {
    // Ignore audio errors
  }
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
  const [erasedPct, setErasedPct] = useState(0);

  // Frame size & position on 540x960 stage
  const [frameWidthPct, setFrameWidthPct] = useState(initialMeta.frameWidthPct ?? 92);
  const [frameHeightPct, setFrameHeightPct] = useState(initialMeta.frameHeightPct ?? 88);
  const [frameOffsetX, setFrameOffsetX] = useState(initialMeta.frameOffsetX ?? 0);
  const [frameOffsetY, setFrameOffsetY] = useState(initialMeta.frameOffsetY ?? 0);
  const [frameRadius, setFrameRadius] = useState(initialMeta.frameRadius ?? 20);
  const [imageFit, setImageFit] = useState(initialMeta.imageFit ?? 'contain'); // 'contain' | 'cover'
  const [aspectRatio, setAspectRatio] = useState(initialMeta.aspectRatio ?? 'auto'); // 'free' | 'auto' | '1:1' | '4:5' | '3:4' | '9:16' | '16:9' | '4:3'
  const [currentImgRatio, setCurrentImgRatio] = useState(1);

  // Background
  const [bgMode, setBgMode] = useState(initialMeta.bgMode ?? 'studio'); // 'studio' | 'paper' | 'dark' | 'custom'
  const [customBgColor, setCustomBgColor] = useState(initialMeta.customBgColor ?? '#0f172a');

  // Brush settings
  const [brushSize, setBrushSize] = useState(initialMeta.brushSize ?? 58);
  const [brushSoftness, setBrushSoftness] = useState(initialMeta.brushSoftness ?? 35);
  const [autoAdvancePct, setAutoAdvancePct] = useState(() => {
    const saved = initialMeta.autoAdvancePct;
    return saved !== undefined && saved !== 72 ? saved : 98;
  });
  const [showCursorRing, setShowCursorRing] = useState(initialMeta.showCursorRing ?? true);
  const [soundEnabled, setSoundEnabled] = useState(initialMeta.soundEnabled ?? true);
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta.pcStageRotation ?? 0);

  // UI state
  const [mobileTab, setMobileTab] = useState('stage'); // 'stage' | 'slides' | 'settings'
  const [activeRightSection, setActiveRightSection] = useState('brush'); // 'brush' | 'frame' | 'audio'
  const [dragUploadZone, setDragUploadZone] = useState(false);
  const bulkInputRef = useRef(null);
  const [dragSlideIdx, setDragSlideIdx] = useState(null);
  const [cursorLocal, setCursorLocal] = useState(null);
  const [stageScale, setStageScale] = useState(1);
  const [stageSize, setStageSize] = useState({ w: 540, h: 960 });
  const [isPortraitStage, setIsPortraitStage] = useState(true);

  const stageWrapRef = useRef(null);
  const canvasRef = useRef(null);
  const imageCacheRef = useRef(new Map());
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef(null);
  const gridRef = useRef(new Uint8Array(36 * 48));
  const drawnRectRef = useRef({ x: 0, y: 0, w: 200, h: 200 });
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
        s.isSample ? s : { id: s.id, name: s.name, isSample: false }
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
          brushSize,
          brushSoftness,
          autoAdvancePct,
          showCursorRing,
          soundEnabled,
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
    brushSize,
    brushSoftness,
    autoAdvancePct,
    showCursorRing,
    soundEnabled,
    pcStageRotation,
  ]);

  // Responsive stage scale (540x960 mobile-first)
  useEffect(() => {
    const updateScale = () => {
      if (!stageWrapRef.current) return;
      const rect = stageWrapRef.current.getBoundingClientRect();
      const rawW = is916Mode ? window.visualViewport?.width || window.innerWidth || rect.width : rect.width || window.innerWidth;
      const rawH = is916Mode ? window.visualViewport?.height || window.innerHeight || rect.height : rect.height || window.innerHeight;
      const pad = is916Mode ? 0 : rect.width < 640 ? 10 : 28;
      const portraitMode = is916Mode ? rawH >= rawW : pcStageRotation === 0;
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
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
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

  // Draw current top image onto eraser canvas synchronously when cached (no 1-frame flash)
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentSrc || !hasNext) return;
    let cancelled = false;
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
  }, [currentSrc, hasNext, frameW, frameH, imageFit, safeIdx]);

  const advanceToNext = useCallback(() => {
    if (safeIdx >= slides.length - 1) return;
    if (soundEnabled) playWipeChime();
    setCurrentIdx((idx) => Math.min(slides.length - 1, idx + 1));
  }, [safeIdx, slides.length, soundEnabled]);

  const resetStory = useCallback(() => {
    erasedPctRef.current = 0;
    setErasedPct(0);
    gridRef.current.fill(0);
    setCurrentIdx(0);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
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
  }, [is916Mode, setIs916Mode, resetStory]);

  const toCanvasLocal = useCallback(
    (clientX, clientY) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const rx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const ry = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      if (!isPortraitStage && is916Mode) {
        return {
          x: (1 - ry) * frameW,
          y: rx * frameH,
          cx: (1 - ry) * canvas.width,
          cy: rx * canvas.height,
        };
      }
      return {
        x: rx * frameW,
        y: ry * frameH,
        cx: rx * canvas.width,
        cy: ry * canvas.height,
      };
    },
    [frameW, frameH, isPortraitStage, is916Mode]
  );

  const stampEraseSegment = useCallback(
    (p1, p2) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const rCanvas = brushSize; // canvas is 2x frame, so radius = brushSize (diameter = 2*brushSize -> brushSize in stage px)
      const softRatio = Math.max(0, Math.min(0.95, brushSoftness / 100));

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      if (softRatio <= 0.05) {
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = rCanvas * 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.cx, p1.cy);
        ctx.lineTo(p2.cx, p2.cy);
        ctx.stroke();
      } else {
        const dist = Math.hypot(p2.cx - p1.cx, p2.cy - p1.cy);
        const stepPx = Math.max(4, rCanvas * 0.25);
        const steps = Math.max(1, Math.ceil(dist / stepPx));
        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const x = p1.cx + (p2.cx - p1.cx) * t;
          const y = p1.cy + (p2.cy - p1.cy) * t;
          const grad = ctx.createRadialGradient(x, y, rCanvas * (1 - softRatio), x, y, rCanvas);
          grad.addColorStop(0, 'rgba(0,0,0,1)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, rCanvas, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Update 36x48 coverage grid using effective opaque-erase radius
      const cols = 36;
      const rows = 48;
      const grid = gridRef.current;
      const cellW = canvas.width / cols;
      const cellH = canvas.height / rows;
      const dist = Math.hypot(p2.cx - p1.cx, p2.cy - p1.cy);
      const effectiveR = rCanvas * (1 - softRatio * 0.55);
      const samples = Math.max(1, Math.ceil(dist / Math.max(5, effectiveR * 0.35)));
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
      let pct = Math.round((covered / grid.length) * 100);
      if (pct >= Math.max(50, autoAdvancePct - 18)) {
        const dr = drawnRectRef.current;
        if (dr.w > 0 && dr.h > 0) {
          const imgData = ctx.getImageData(dr.x, dr.y, dr.w, dr.h).data;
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
    },
    [brushSize, brushSoftness, autoAdvancePct]
  );

  const handlePointerDown = (e) => {
    if (!hasNext) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pt = toCanvasLocal(e.clientX, e.clientY);
    if (!pt) return;
    isDrawingRef.current = true;
    lastPtRef.current = pt;
    setCursorLocal(pt);
    stampEraseSegment(pt, pt);
  };

  const handlePointerMove = (e) => {
    const pt = toCanvasLocal(e.clientX, e.clientY);
    if (pt) setCursorLocal(pt);
    if (!isDrawingRef.current || !pt || !lastPtRef.current) return;
    stampEraseSegment(lastPtRef.current, pt);
    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    const wasDrawing = isDrawingRef.current;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    if (wasDrawing && autoAdvancePct > 0 && erasedPctRef.current >= autoAdvancePct) {
      advanceToNext();
    }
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
        s.id === id ? { id: newId, name: file.name.replace(/\.[^.]+$/, ''), isSample: false } : s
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
    <div className="w-full h-full flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-hidden select-none">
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
          <div className="fixed top-3 left-3 z-50 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIs916Mode(false)}
              className="w-9 h-9 rounded-full bg-slate-900/75 hover:bg-slate-800 border border-white/20 text-white grid place-items-center cursor-pointer backdrop-blur"
              title="Thoát (Esc)"
            >
              <X size={16} />
            </button>
            <button
              type="button"
              onClick={resetStory}
              className="px-3 h-9 rounded-full bg-slate-900/75 hover:bg-slate-800 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer backdrop-blur"
              title="Tẩy lại từ đầu (R)"
            >
              <RotateCcw size={13} />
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
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onPointerLeave={() => setCursorLocal(null)}
                  className={`absolute inset-0 w-full h-full touch-none ${showCursorRing ? 'cursor-none' : 'cursor-crosshair'
                    }`}
                />
              )}

              {/* Brush Ring Cursor */}
              {hasNext && showCursorRing && cursorLocal && (
                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
                  style={{
                    left: cursorLocal.x,
                    top: cursorLocal.y,
                    width: brushSize,
                    height: brushSize,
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
                  onChange={setBrushSize}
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
                        onClick={() => setAspectRatio(r.id)}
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
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'contain', label: 'Vừa khung (Đủ ảnh)' },
                    { id: 'cover', label: 'Lấp đầy khung' },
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

          {/* Section 3: Audio & Orientation */}
          <div className="bg-slate-900/60 border border-slate-700/80 rounded-2xl p-3 flex flex-col gap-2.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`py-2 px-3 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-2 cursor-pointer ${soundEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {soundEnabled ? 'Âm thanh chuyển cảnh: Bật' : 'Âm thanh chuyển cảnh: Tắt'}
            </button>
            <div className="flex items-center justify-between pt-1">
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
