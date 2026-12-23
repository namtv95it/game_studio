import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Upload, RotateCcw, Sliders, Maximize2, Eye, Sparkles,
  Image as ImageIcon, Droplets, Play
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import { BluePanelCornerTextOverlay, BluePanelCornerTextSettings, DEFAULT_CORNER_TEXT } from './BluePanelCornerText';
import { PanelBgPresetGrid } from './PanelBgPresetGrid';
import darkTexture from '../assets/dual-bar/nen-den-van-doc.webp';
import handSpongeImg from '../assets/dual-bar/hand-sponge.webp';
import handSponge2dImg from '../assets/dual-bar/hand-sponge-2d.webp';
import handMatchstickImg from '../assets/dual-bar/hand-matchstick.webp';
import handMatchstick2dImg from '../assets/dual-bar/hand-matchstick-2d.webp';
import handZippoImg from '../assets/dual-bar/hand-zippo.webp';
import handZippo2dImg from '../assets/dual-bar/hand-zippo-2d.webp';
import handCandleImg from '../assets/dual-bar/hand-candle.webp';
import handCandle2dImg from '../assets/dual-bar/hand-candle-2d.webp';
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

const GLASS_STYLES = [
  { id: 'steam', label: 'Hơi nước trắng', c1: '#e2e8f0', c2: '#cbd5e1', c3: '#f8fafc' },
  { id: 'ice', label: 'Kính băng xanh', c1: '#bae6fd', c2: '#7dd3fc', c3: '#e0f2fe' },
  { id: 'warm', label: 'Kính mờ ấm', c1: '#fde68a', c2: '#fcd34d', c3: '#fef3c7' },
  { id: 'smoke', label: 'Kính khói tối', c1: '#334155', c2: '#1e293b', c3: '#475569' },
];

const WIPE_TOOLS = [
  { id: 'sponge', label: '🧽 Tay cầm mút', img: handSpongeImg, transform: 'translate(-37%, -19%)' },
  { id: 'sponge-2d', label: '🧽 Mút 2D', img: handSponge2dImg, transform: 'translate(-37%, -19%)' },
  { id: 'matchstick', label: '🔥 Tay cầm diêm', img: handMatchstickImg, transform: 'translate(-15%, -10%)' },
  { id: 'matchstick-2d', label: '🔥 Diêm 2D', img: handMatchstick2dImg, transform: 'translate(-12%, -8%)' },
  { id: 'zippo', label: '🪔 Tay cầm Zippo', img: handZippoImg, transform: 'translate(-29%, -5%)' },
  { id: 'zippo-2d', label: '🪔 Zippo 2D', img: handZippo2dImg, transform: 'translate(-29%, -5%)' },
  { id: 'candle', label: '🕯️ Tay cầm nến', img: handCandleImg, transform: 'translate(-27%, -4%)' },
  { id: 'candle-2d', label: '🕯️ Nến 2D', img: handCandle2dImg, transform: 'translate(-27%, -4%)' },
  { id: 'none', label: '🚫 Ẩn công cụ' },
];

const WIPE_SHAPES = [
  { id: 'circle', label: '⚪ Tròn' },
  { id: 'ellipse', label: '⬭ Bầu dục' },
  { id: 'rect', label: '▭ Chữ nhật' },
  { id: 'heart', label: '❤️ Trái tim' },
];

const CHOICE_KEYS = ['scratch_choice_left', 'scratch_choice_right'];
const STORAGE_BLUE_BG_IMG_KEY = 'scratch_blue_bg_img';
const HEART_EMOJIS = ['❤️', '🧡', '💛', '💚', '💙', '💜', '🩷', '🤍', '🖤', '🤎', '💖', '💘'];
const TOP_ITEMS = [
  { name: 'Ảnh trái', x: 170, y: 127, w: 202, h: 211 },
  { name: 'Ảnh phải', x: 386, y: 127, w: 202, h: 211 },
  { name: 'Emoji trái', x: 170, y: 252, w: 44, h: 44, icon: '💙' },
  { name: 'Emoji phải', x: 386, y: 252, w: 44, h: 44, icon: '❤️' },
];

const STORAGE_META_KEY = 'frosted_glass_meta_v2';
const STORAGE_REVEAL_IMG_KEY = 'scratch_card_reveal_img';
const STORAGE_COVER_IMG_KEY = 'scratch_card_cover_img';
const STORAGE_TOOL_IMG_KEY = 'scratch_custom_tool_img';

const makeSvgUrl = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

const DEMO_REVEAL_SVG = makeSvgUrl(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 620">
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

const clamp = (value, min, max) => Math.max(min, Math.min(max, Math.round(value)));

function defaultItem({ x, y, icon }) {
  return { x, y, size: 100, visible: true, ...(icon ? { icon } : {}) };
}

function itemStyle(i, item) {
  const width = (TOP_ITEMS[i].w * item.size) / 100;
  const height = (TOP_ITEMS[i].h * item.size) / 100;
  return { width, height, left: item.x - width / 2, top: item.y - height / 2 };
}

function drawImageContain(ctx, img, w, h) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const s = Math.min(w / iw, h / ih);
  const dw = iw * s;
  const dh = ih * s;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function buildFrostedBaseCanvas(w, h, glassStyleId, glassOpacity, labelText) {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  const style = GLASS_STYLES.find((s) => s.id === glassStyleId) || GLASS_STYLES[0];

  ctx.globalAlpha = Math.max(0.2, Math.min(1, glassOpacity / 100));
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, style.c1);
  grad.addColorStop(0.5, style.c3);
  grad.addColorStop(1, style.c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  for (let i = 0; i < 90; i++) {
    const sx = (((i * 89 + 17) % 103) / 103) * w;
    const sy = (((i * 151 + 31) % 107) / 107) * h;
    const sr = (i % 4) * 8 + 10;
    const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    rg.addColorStop(0, 'rgba(255,255,255,0.22)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (labelText) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = glassStyleId === 'smoke' ? '#f8fafc' : '#0f172a';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, w / 2, h / 2);
    ctx.restore();
  }
  return off;
}

function buildCoverImageBaseCanvas(w, h, img, coverMode, coverTintColor) {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');

  if (!img) return off;

  ctx.save();
  if (coverMode === 'auto_dark') {
    ctx.filter = 'brightness(0.28) contrast(1.15)';
    drawImageContain(ctx, img, w, h);
  } else if (coverMode === 'auto_bw') {
    ctx.filter = 'grayscale(1) brightness(0.55) contrast(1.2)';
    drawImageContain(ctx, img, w, h);
  } else if (coverMode === 'auto_tint') {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tCtx = tmp.getContext('2d');
    drawImageContain(tCtx, img, w, h);
    tCtx.globalCompositeOperation = 'source-atop';
    tCtx.globalAlpha = 0.72;
    tCtx.fillStyle = coverTintColor;
    tCtx.fillRect(0, 0, w, h);
    ctx.drawImage(tmp, 0, 0);
  } else {
    drawImageContain(ctx, img, w, h);
  }
  ctx.restore();
  return off;
}

export default function ScratchCardReveal({ is916Mode: propIs916Mode, setIs916Mode: propSetIs916Mode }) {
  const [internalIs916Mode, setInternalIs916Mode] = useState(false);
  const is916Mode = propIs916Mode !== undefined ? propIs916Mode : internalIs916Mode;
  const setIs916Mode = propSetIs916Mode || setInternalIs916Mode;

  const [initialMeta] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_META_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [mobileTab, setMobileTab] = useState('stage');
  const [activeSection, setActiveSection] = useState('images');
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta?.pcStageRotation ?? 0);
  const [darkStage, setDarkStage] = useState(initialMeta?.darkStage ?? true);
  const [revealImage, setRevealImage] = useState(DEMO_REVEAL_SVG);
  const [coverImage, setCoverImage] = useState(DEMO_COVER_SVG);
  const [customToolImg, setCustomToolImg] = useState(null);
  const [coverMode, setCoverMode] = useState(initialMeta?.coverMode ?? 'custom'); // 'custom' | 'auto_dark' | 'auto_bw' | 'auto_tint' | 'frosted'
  const [coverTintColor, setCoverTintColor] = useState(initialMeta?.coverTintColor ?? '#0284c7');

  // Top 2 images + 2 emojis
  const [choices, setChoices] = useState([null, null]);
  const [showChoices, setShowChoices] = useState(initialMeta?.showChoices ?? true);
  const [topItems, setTopItems] = useState(() => initialMeta?.topItems ?? TOP_ITEMS.map(defaultItem));
  const [selectedTop, setSelectedTop] = useState(0);
  const activeTopItem = topItems[selectedTop] || topItems[0];

  const updateTopItem = (i, patch) =>
    setTopItems((prev) => {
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

  const handleUploadReveal = async (file) => {
    if (!file) return;
    const url = await saveLocalImage(STORAGE_REVEAL_IMG_KEY, file);
    setRevealImage(url);
    setChoices([null, null]);
    await Promise.all(CHOICE_KEYS.map((key) => removeLocalImage(key)));
  };

  const restoreChoiceToReveal = (index) => {
    setChoices((prev) => prev.map((src, i) => (i === index ? null : src)));
    return removeLocalImage(CHOICE_KEYS[index]);
  };

  const resetTopItem = (index) => {
    updateTopItem(index, defaultItem(TOP_ITEMS[index]));
    if (index < CHOICE_KEYS.length) return restoreChoiceToReveal(index);
  };

  const resetAllTopItems = async () => {
    setTopItems(TOP_ITEMS.map(defaultItem));
    setChoices([null, null]);
    setEditing(false);
    await Promise.all(CHOICE_KEYS.map((key) => removeLocalImage(key)));
  };

  const [imageBox, setImageBox] = useState(initialMeta?.imageBox ?? { width: 442, height: 590, x: 0, y: 120 });
  const [bluePanel, setBluePanel] = useState(initialMeta?.bluePanel ?? { width: 442, height: 590, x: 0, y: 120, color: DEFAULT_BLUE });
  const [enableBluePanel, setEnableBluePanel] = useState(initialMeta?.enableBluePanel ?? true);
  const [blueBgImage, setBlueBgImage] = useState(() => initialMeta?.blueBgPreset || null);
  const [blueBgOpacity, setBlueBgOpacity] = useState(initialMeta?.blueBgOpacity ?? 100);
  const [cornerText, setCornerText] = useState(() => initialMeta?.cornerText ?? DEFAULT_CORNER_TEXT);

  // Frosted / wipe settings
  const [glassStyleId, setGlassStyleId] = useState(initialMeta?.glassStyleId ?? 'steam');
  const [glassLabel, setGlassLabel] = useState(initialMeta?.glassLabel ?? '');
  const [glassOpacity, setGlassOpacity] = useState(initialMeta?.glassOpacity ?? 94);
  const [brushSize, setBrushSize] = useState(initialMeta?.brushSize ?? 64);
  const [brushShape, setBrushShape] = useState(initialMeta?.brushShape ?? 'circle');
  const [brushWidth, setBrushWidth] = useState(initialMeta?.brushWidth ?? 120);
  const [brushHeight, setBrushHeight] = useState(initialMeta?.brushHeight ?? 70);
  const [brushAngle, setBrushAngle] = useState(initialMeta?.brushAngle ?? 0);
  const [brushSoftness, setBrushSoftness] = useState(initialMeta?.brushSoftness ?? 65);
  const [brushFeatherRange, setBrushFeatherRange] = useState(initialMeta?.brushFeatherRange ?? 24);
  const [brushOffsetX, setBrushOffsetX] = useState(initialMeta?.brushOffsetX ?? 0);
  const [brushOffsetY, setBrushOffsetY] = useState(initialMeta?.brushOffsetY ?? 0);
  const [calibratingWipe, setCalibratingWipe] = useState(false);
  const [fadeDurationMs, setFadeDurationMs] = useState(initialMeta?.fadeDurationMs ?? 1000);
  const [wipeTool, setWipeTool] = useState(initialMeta?.wipeTool || 'sponge');
  const [toolSize, setToolSize] = useState(initialMeta?.toolSize ?? 450);
  const [toolPos, setToolPos] = useState(null);
  const [editing, setEditing] = useState(false); // false | 'image' | 'blue' | 'choices' | 'choices_all'
  const [dragUploadZone, setDragUploadZone] = useState(null);

  const stageWrapperRef = useRef(null);
  const glassCanvasRef = useRef(null);
  const baseCanvasRef = useRef(null);
  const revealCanvasRef = useRef(null);
  const wipeMaskCanvasRef = useRef(null);
  const revealMaskCanvasRef = useRef(null);
  const wipeTrailRef = useRef([]);
  const lastPointRef = useRef(null);
  const isPointerDownRef = useRef(false);
  const animLoopRef = useRef(null);
  const teaseAnimRef = useRef(null);
  const dragLayoutRef = useRef(null);

  const [stageScale, setStageScale] = useState(1);
  const [isPortraitStage, setIsPortraitStage] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [rev, cov, toolImg, blueBg, ...savedChoices] = await Promise.all([
        loadLocalImage(STORAGE_REVEAL_IMG_KEY),
        loadLocalImage(STORAGE_COVER_IMG_KEY),
        loadLocalImage(STORAGE_TOOL_IMG_KEY),
        loadLocalImage(STORAGE_BLUE_BG_IMG_KEY),
        ...CHOICE_KEYS.map((key) => loadLocalImage(key)),
      ]);
      if (cancelled) return;
      setChoices(savedChoices);
      if (rev) setRevealImage(rev);
      if (cov) setCoverImage(cov);
      if (toolImg) setCustomToolImg(toolImg);
      if (blueBg) setBlueBgImage(blueBg);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_META_KEY,
        JSON.stringify({
          pcStageRotation,
          darkStage,
          coverMode,
          coverTintColor,
          showChoices,
          topItems,
          imageBox,
          bluePanel,
          enableBluePanel,
          blueBgOpacity,
          blueBgPreset: blueBgImage?.startsWith('data:') ? null : blueBgImage,
          cornerText,
          glassStyleId,
          glassLabel,
          glassOpacity,
          brushSize,
          brushShape,
          brushWidth,
          brushHeight,
          brushAngle,
          brushSoftness,
          brushFeatherRange,
          brushOffsetX,
          brushOffsetY,
          fadeDurationMs,
          wipeTool,
          toolSize,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [pcStageRotation, darkStage, coverMode, coverTintColor, showChoices, topItems, imageBox, bluePanel, enableBluePanel, blueBgOpacity, blueBgImage, cornerText, glassStyleId, glassLabel, glassOpacity, brushSize, brushShape, brushWidth, brushHeight, brushAngle, brushSoftness, brushFeatherRange, brushOffsetX, brushOffsetY, fadeDurationMs, wipeTool, toolSize]);

  React.useLayoutEffect(() => {
    const updateScale = () => {
      if (!stageWrapperRef.current) return;
      const rect = stageWrapperRef.current.getBoundingClientRect();
      const pad = is916Mode ? 0 : rect.width < 640 ? 12 : 32;
      const rawW = is916Mode ? window.visualViewport?.width || window.innerWidth || rect.width : rect.width;
      const rawH = is916Mode ? window.visualViewport?.height || window.innerHeight || rect.height : rect.height;
      const portraitMode = is916Mode ? rawH > rawW : rawW < 768 || pcStageRotation === 0;
      setIsPortraitStage(portraitMode);
      const baseW = portraitMode ? 540 : 960;
      const baseH = portraitMode ? 960 : 540;
      setStageScale(Math.min(Math.max(100, rawW - pad) / baseW, Math.max(100, rawH - pad) / baseH));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (stageWrapperRef.current) ro.observe(stageWrapperRef.current);
    window.addEventListener('resize', updateScale);
    return () => {
      window.removeEventListener('resize', updateScale);
      ro.disconnect();
    };
  }, [is916Mode, mobileTab, pcStageRotation]);

  const drawGlassFrame = useCallback(() => {
    const canvas = glassCanvasRef.current;
    const base = baseCanvasRef.current;
    if (!canvas || !base) return;
    const ctx = canvas.getContext('2d');
    const now = performance.now();
    const fadeMs = Math.max(100, fadeDurationMs);

    const activePts = wipeTrailRef.current.filter((p) => now - p.bornAt < fadeMs);
    wipeTrailRef.current = activePts;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);

    if (activePts.length > 0) {
      if (!wipeMaskCanvasRef.current) {
        wipeMaskCanvasRef.current = document.createElement('canvas');
      }
      const maskCanvas = wipeMaskCanvasRef.current;
      if (maskCanvas.width !== canvas.width || maskCanvas.height !== canvas.height) {
        maskCanvas.width = canvas.width;
        maskCanvas.height = canvas.height;
      }
      const mCtx = maskCanvas.getContext('2d');
      mCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);

      const drawRoundedRectPath = (targetCtx, w, h, r) => {
        const hw = w / 2;
        const hh = h / 2;
        const cr = Math.min(r, hw, hh);
        targetCtx.beginPath();
        targetCtx.moveTo(-hw + cr, -hh);
        targetCtx.lineTo(hw - cr, -hh);
        targetCtx.quadraticCurveTo(hw, -hh, hw, -hh + cr);
        targetCtx.lineTo(hw, hh - cr);
        targetCtx.quadraticCurveTo(hw, hh, hw - cr, hh);
        targetCtx.lineTo(-hw + cr, hh);
        targetCtx.quadraticCurveTo(-hw, hh, -hw, hh - cr);
        targetCtx.lineTo(-hw, -hh + cr);
        targetCtx.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
        targetCtx.closePath();
      };
      const drawHeartPath = (targetCtx, s) => {
        targetCtx.beginPath();
        targetCtx.moveTo(0, s * 0.35);
        targetCtx.bezierCurveTo(s * 0.05, -s * 0.15, s * 0.95, -s * 0.15, s * 0.95, s * 0.35);
        targetCtx.bezierCurveTo(s * 0.95, s * 0.72, s * 0.45, s * 0.95, 0, s * 1.15);
        targetCtx.bezierCurveTo(-s * 0.45, s * 0.95, -s * 0.95, s * 0.72, -s * 0.95, s * 0.35);
        targetCtx.bezierCurveTo(-s * 0.95, -s * 0.15, -s * 0.05, -s * 0.15, 0, s * 0.35);
        targetCtx.closePath();
      };

      const blurPx = brushFeatherRange * (brushSoftness / 100) * 0.55;
      const useCanvasBlur = blurPx > 0.5 && 'filter' in mCtx;

      for (let i = 0; i < activePts.length; i++) {
        const p = activePts[i];
        const ageRatio = (now - p.bornAt) / fadeMs;
        const alpha = Math.pow(Math.max(0, 1 - ageRatio), 1.35);
        if (alpha <= 0.01) continue;
        const shape = p.shape || 'circle';
        const softness = Math.max(0, Math.min(100, p.softness ?? brushSoftness)) / 100;

        if (shape === 'ellipse') {
          const rx = Math.max(4, p.rx || p.r);
          const ry = Math.max(4, p.ry || p.r);
          const baseR = Math.max(rx, ry);
          mCtx.save();
          mCtx.translate(p.x, p.y);
          if (p.angle) mCtx.rotate((p.angle * Math.PI) / 180);
          mCtx.scale(rx / baseR, ry / baseR);
          if (useCanvasBlur || softness <= 0.02) {
            mCtx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
          } else {
            const innerR = baseR * Math.max(0, 1 - softness);
            const rg = mCtx.createRadialGradient(0, 0, innerR, 0, 0, baseR);
            rg.addColorStop(0, `rgba(0,0,0,${alpha.toFixed(3)})`);
            rg.addColorStop(0.54, `rgba(0,0,0,${(alpha * 0.65).toFixed(3)})`);
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            mCtx.fillStyle = rg;
          }
          mCtx.beginPath();
          mCtx.arc(0, 0, baseR, 0, Math.PI * 2);
          mCtx.fill();
          mCtx.restore();
        } else if (shape === 'rect') {
          const w = Math.max(8, (p.rx || p.r) * 2);
          const h = Math.max(8, (p.ry || p.r) * 2);
          const cornerR = Math.min(w, h) * 0.24;
          mCtx.save();
          mCtx.translate(p.x, p.y);
          if (p.angle) mCtx.rotate((p.angle * Math.PI) / 180);
          if (useCanvasBlur || softness <= 0.02) {
            mCtx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
            drawRoundedRectPath(mCtx, w, h, cornerR);
            mCtx.fill();
          } else {
            const feather = softness * 0.48;
            const steps = [
              { scale: 1, mult: 0.22 },
              { scale: 1 - feather * 0.35, mult: 0.42 },
              { scale: 1 - feather * 0.7, mult: 0.68 },
              { scale: 1 - feather, mult: 1 },
            ];
            for (const st of steps) {
              mCtx.fillStyle = `rgba(0,0,0,${(alpha * st.mult).toFixed(3)})`;
              drawRoundedRectPath(mCtx, w * st.scale, h * st.scale, cornerR * st.scale);
              mCtx.fill();
            }
          }
          mCtx.restore();
        } else if (shape === 'heart') {
          const s = Math.max(8, p.r * 0.85);
          mCtx.save();
          mCtx.translate(p.x, p.y - s * 0.45);
          if (p.angle) mCtx.rotate((p.angle * Math.PI) / 180);
          if (useCanvasBlur || softness <= 0.02) {
            mCtx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
            drawHeartPath(mCtx, s);
            mCtx.fill();
          } else {
            const feather = softness * 0.36;
            const steps = [
              { scale: 1, mult: 0.26 },
              { scale: 1 - feather * 0.4, mult: 0.52 },
              { scale: 1 - feather * 0.75, mult: 0.78 },
              { scale: 1 - feather, mult: 1 },
            ];
            for (const st of steps) {
              mCtx.fillStyle = `rgba(0,0,0,${(alpha * st.mult).toFixed(3)})`;
              drawHeartPath(mCtx, s * st.scale);
              mCtx.fill();
            }
          }
          mCtx.restore();
        } else {
          if (useCanvasBlur || softness <= 0.02) {
            mCtx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
          } else {
            const innerR = p.r * Math.max(0, 1 - softness);
            const rg = mCtx.createRadialGradient(p.x, p.y, innerR, p.x, p.y, p.r);
            rg.addColorStop(0, `rgba(0,0,0,${alpha.toFixed(3)})`);
            rg.addColorStop(0.54, `rgba(0,0,0,${(alpha * 0.65).toFixed(3)})`);
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            mCtx.fillStyle = rg;
          }
          mCtx.beginPath();
          mCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          mCtx.fill();
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      if (useCanvasBlur) {
        ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
      }
      ctx.drawImage(maskCanvas, 0, 0);
      ctx.restore();

      if (coverMode !== 'frosted' && revealCanvasRef.current) {
        if (!revealMaskCanvasRef.current) {
          revealMaskCanvasRef.current = document.createElement('canvas');
        }
        const revMask = revealMaskCanvasRef.current;
        if (revMask.width !== canvas.width || revMask.height !== canvas.height) {
          revMask.width = canvas.width;
          revMask.height = canvas.height;
        }
        const rCtx = revMask.getContext('2d');
        rCtx.clearRect(0, 0, revMask.width, revMask.height);
        rCtx.globalCompositeOperation = 'source-over';
        rCtx.drawImage(revealCanvasRef.current, 0, 0);
        rCtx.save();
        rCtx.globalCompositeOperation = 'destination-in';
        if (useCanvasBlur) {
          rCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
        }
        rCtx.drawImage(maskCanvas, 0, 0);
        rCtx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(revMask, 0, 0);
        ctx.restore();
      }
    }

    if (activePts.length > 0) {
      animLoopRef.current = requestAnimationFrame(drawGlassFrame);
    } else {
      animLoopRef.current = null;
    }
  }, [fadeDurationMs, brushSoftness, brushFeatherRange, coverMode]);

  const ensureFadeLoop = useCallback(() => {
    if (!animLoopRef.current) {
      animLoopRef.current = requestAnimationFrame(drawGlassFrame);
    }
  }, [drawGlassFrame]);

  useEffect(() => {
    if (coverMode === 'frosted') {
      baseCanvasRef.current = buildFrostedBaseCanvas(
        imageBox.width,
        imageBox.height,
        glassStyleId,
        glassOpacity,
        glassLabel
      );
      drawGlassFrame();
      return;
    }

    let cancelled = false;
    const revImg = new Image();
    revImg.onload = () => {
      if (cancelled) return;
      revealCanvasRef.current = buildCoverImageBaseCanvas(
        imageBox.width,
        imageBox.height,
        revImg,
        'custom',
        coverTintColor
      );
      if (coverMode !== 'custom') {
        baseCanvasRef.current = buildCoverImageBaseCanvas(
          imageBox.width,
          imageBox.height,
          revImg,
          coverMode,
          coverTintColor
        );
      }
      drawGlassFrame();
    };
    revImg.src = revealImage;

    if (coverMode === 'custom') {
      const covImg = new Image();
      covImg.onload = () => {
        if (cancelled) return;
        baseCanvasRef.current = buildCoverImageBaseCanvas(
          imageBox.width,
          imageBox.height,
          covImg,
          coverMode,
          coverTintColor
        );
        drawGlassFrame();
      };
      covImg.src = coverImage;
    }

    return () => {
      cancelled = true;
    };
  }, [
    imageBox.width,
    imageBox.height,
    coverMode,
    coverImage,
    revealImage,
    coverTintColor,
    glassStyleId,
    glassOpacity,
    glassLabel,
    drawGlassFrame,
  ]);

  useEffect(
    () => () => {
      cancelAnimationFrame(animLoopRef.current);
      cancelAnimationFrame(teaseAnimRef.current);
    },
    []
  );

  const addWipeSegment = useCallback(
    (x0, y0, x1, y1, radiusOverride = null) => {
      const isDualSize = brushShape === 'ellipse' || brushShape === 'rect';
      const rx = radiusOverride ?? (isDualSize ? brushWidth / 2 : brushSize);
      const ry = radiusOverride ?? (isDualSize ? brushHeight / 2 : brushSize);
      const r = Math.max(rx, ry);
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const step = Math.max(8, Math.min(rx, ry) * 0.35);
      const steps = Math.max(1, Math.ceil(dist / step));
      const now = performance.now();
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        wipeTrailRef.current.push({
          x: x0 + (x1 - x0) * t,
          y: y0 + (y1 - y0) * t,
          r,
          rx,
          ry,
          shape: brushShape,
          angle: brushAngle,
          softness: brushSoftness,
          bornAt: now,
        });
      }
      if (wipeTrailRef.current.length > 900) {
        wipeTrailRef.current.splice(0, wipeTrailRef.current.length - 900);
      }
      ensureFadeLoop();
    },
    [brushSize, brushShape, brushWidth, brushHeight, brushAngle, brushSoftness, ensureFadeLoop]
  );

  const clearWipe = useCallback(() => {
    cancelAnimationFrame(teaseAnimRef.current);
    teaseAnimRef.current = null;
    wipeTrailRef.current = [];
    lastPointRef.current = null;
    setToolPos(null);
    drawGlassFrame();
  }, [drawGlassFrame]);

  const getCanvasPoint = (e) => {
    const canvas = glassCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    const isRotated90 = !isPortraitStage;
    const nx = isRotated90 ? 1 - ry : rx;
    const ny = isRotated90 ? rx : ry;
    return { x: nx * canvas.width, y: ny * canvas.height };
  };

  const handleGlassPointerDown = (e) => {
    if ((editing || calibratingWipe) && !is916Mode) return;
    cancelAnimationFrame(teaseAnimRef.current);
    e.stopPropagation();
    isPointerDownRef.current = true;
    const pt = getCanvasPoint(e);
    if (!pt) return;
    setToolPos(pt);
    const wipePt = { x: pt.x + brushOffsetX, y: pt.y + brushOffsetY };
    lastPointRef.current = wipePt;
    addWipeSegment(wipePt.x, wipePt.y, wipePt.x, wipePt.y);
  };

  const handleGlassPointerMove = (e) => {
    if ((editing || calibratingWipe) && !is916Mode) return;
    const pt = getCanvasPoint(e);
    if (!pt) return;
    if (e.pointerType === 'mouse' || isPointerDownRef.current) {
      setToolPos(pt);
      const wipePt = { x: pt.x + brushOffsetX, y: pt.y + brushOffsetY };
      const prev = lastPointRef.current || wipePt;
      addWipeSegment(prev.x, prev.y, wipePt.x, wipePt.y);
      lastPointRef.current = wipePt;
    }
  };

  const handleGlassPointerLeave = () => {
    isPointerDownRef.current = false;
    lastPointRef.current = null;
    setToolPos(null);
  };

  const playTeaseWipe = useCallback(() => {
    cancelAnimationFrame(teaseAnimRef.current);
    const canvas = glassCanvasRef.current;
    if (!canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    const pts = [
      [w * 0.32, h * 0.2],
      [w * 0.65, h * 0.18],
      [w * 0.38, h * 0.27],
      [w * 0.62, h * 0.25],
    ];
    let idx = 0;
    let t = 0;
    function step() {
      if (idx >= pts.length - 1) {
        setToolPos(null);
        return;
      }
      const [x0, y0] = pts[idx];
      const [x1, y1] = pts[idx + 1];
      const nextT = Math.min(1, t + 0.18);
      const cx0 = x0 + (x1 - x0) * t;
      const cy0 = y0 + (y1 - y0) * t;
      const cx1 = x0 + (x1 - x0) * nextT;
      const cy1 = y0 + (y1 - y0) * nextT;
      addWipeSegment(cx0, cy0, cx1, cy1, Math.max(36, brushSize * 0.85));
      setToolPos({ x: cx1 - brushOffsetX, y: cy1 - brushOffsetY });
      t = nextT;
      if (t >= 1) {
        idx++;
        t = 0;
      }
      teaseAnimRef.current = requestAnimationFrame(step);
    }
    teaseAnimRef.current = requestAnimationFrame(step);
  }, [addWipeSegment, brushSize, brushOffsetX, brushOffsetY]);

  const playFullWipe = useCallback(() => {
    cancelAnimationFrame(teaseAnimRef.current);
    const canvas = glassCanvasRef.current;
    if (!canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    const rows = 6;
    const pts = [];
    for (let r = 0; r <= rows; r++) {
      const y = (r / rows) * h;
      if (r % 2 === 0) pts.push([0, y], [w, y]);
      else pts.push([w, y], [0, y]);
    }
    let idx = 0;
    let t = 0;
    const r = Math.max(brushSize * 1.4, h / rows + 24);
    function step() {
      if (idx >= pts.length - 1) {
        setToolPos(null);
        return;
      }
      const [x0, y0] = pts[idx];
      const [x1, y1] = pts[idx + 1];
      const nextT = Math.min(1, t + 0.5);
      const cx0 = x0 + (x1 - x0) * t;
      const cy0 = y0 + (y1 - y0) * t;
      const cx1 = x0 + (x1 - x0) * nextT;
      const cy1 = y0 + (y1 - y0) * nextT;
      addWipeSegment(cx0, cy0, cx1, cy1, r);
      setToolPos({ x: cx1 - brushOffsetX, y: cy1 - brushOffsetY });
      t = nextT;
      if (t >= 1) {
        idx++;
        t = 0;
      }
      teaseAnimRef.current = requestAnimationFrame(step);
    }
    teaseAnimRef.current = requestAnimationFrame(step);
  }, [addWipeSegment, brushSize, brushOffsetX, brushOffsetY]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.isContentEditable) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'Escape') {
        setEditing(false);
        setIs916Mode(false);
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        if (!e.repeat) playTeaseWipe();
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        if (!e.repeat) playFullWipe();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        clearWipe();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearWipe, playFullWipe, playTeaseWipe, setIs916Mode]);

  const arranging = editing && !is916Mode;
  const arrangingTopAll = arranging && editing === 'choices_all';
  const arrangingTop = arranging && (editing === 'choices' || arrangingTopAll);

  const getTopGroupBounds = (items) => {
    const boxes = items.map((it, i) => (it.visible ? itemStyle(i, it) : null)).filter(Boolean);
    if (boxes.length === 0) return null;
    const left = Math.min(...boxes.map((b) => b.left));
    const top = Math.min(...boxes.map((b) => b.top));
    const right = Math.max(...boxes.map((b) => b.left + b.width));
    const bottom = Math.max(...boxes.map((b) => b.top + b.height));
    return { left, top, width: right - left, height: bottom - top, cx: (left + right) / 2, cy: (top + bottom) / 2 };
  };

  const beginLayoutDrag = (e, index, groupAll = false) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (!groupAll && index !== undefined) setSelectedTop(index);
    dragLayoutRef.current = {
      resize: e.target.dataset.resize === 'true',
      groupAll,
      groupBounds: groupAll ? getTopGroupBounds(topItems) : null,
      itemsSnapshot: groupAll ? topItems.map((it) => ({ ...it })) : null,
      index,
      item: !groupAll && index !== undefined ? { ...topItems[index] } : null,
      x: e.clientX,
      y: e.clientY,
      box: editing === 'blue' ? { ...bluePanel } : { ...imageBox },
    };
  };

  const handleLayoutMove = (e) => {
    const info = dragLayoutRef.current;
    if (!info || !arranging) return;
    const dx = (e.clientX - info.x) / (stageScale || 1);
    const dy = (e.clientY - info.y) / (stageScale || 1);
    const isRotated90 = !isPortraitStage;
    const x = isRotated90 ? -dy : dx;
    const y = isRotated90 ? dx : dy;

    if (info.groupAll && info.itemsSnapshot) {
      if (info.resize && info.groupBounds) {
        const { width: bw, height: bh, cx, cy } = info.groupBounds;
        const factor = Math.max(0.25, Math.min(3, 1 + (2 * (x * bw + y * bh)) / Math.max(1, bw * bw + bh * bh)));
        setTopItems(
          info.itemsSnapshot.map((it) => ({
            ...it,
            x: clamp(cx + (it.x - cx) * factor, 0, 540),
            y: clamp(cy + (it.y - cy) * factor, 0, 960),
            size: clamp(it.size * factor, 10, 300),
          }))
        );
      } else {
        setTopItems(
          info.itemsSnapshot.map((it) => ({
            ...it,
            x: clamp(it.x + x, 0, 540),
            y: clamp(it.y + y, 0, 960),
          }))
        );
      }
    } else if (info.item) {
      const { index, item } = info;
      if (info.resize) {
        const { w, h } = TOP_ITEMS[index];
        const delta = (200 * (x * w + y * h)) / (w * w + h * h);
        updateTopItem(index, { size: clamp(item.size + delta, 10, 300) });
      } else {
        updateTopItem(index, { x: clamp(item.x + x, 0, 540), y: clamp(item.y + y, 0, 960) });
      }
    } else {
      const setter = editing === 'blue' ? setBluePanel : setImageBox;
      if (info.resize) {
        setter((prev) => ({
          ...prev,
          width: clamp(info.box.width + 2 * x, 40, 540),
          height: clamp(info.box.height + 2 * y, 40, 960),
        }));
      } else {
        setter((prev) => ({
          ...prev,
          x: clamp(info.box.x + x, -270, 270),
          y: clamp(info.box.y + y, -480, 480),
        }));
      }
    }
  };

  const handleLayoutEnd = () => {
    dragLayoutRef.current = null;
  };

  const boxToStyle = (box) => ({
    width: box.width,
    height: box.height,
    left: (540 - box.width) / 2 + box.x,
    top: (960 - box.height) / 2 + box.y,
  });

  const activeTool =
    wipeTool === 'custom' && customToolImg
      ? { id: 'custom', label: '🖐️ Ảnh tự tải', img: customToolImg }
      : WIPE_TOOLS.find((t) => t.id === wipeTool) || WIPE_TOOLS[0];

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-hidden select-none">
      {!is916Mode && (
        <div className="md:hidden flex items-center bg-slate-900 border-b border-slate-800 px-2 py-1.5 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('stage')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'stage' ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow' : 'bg-slate-800 text-slate-300'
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
            <Sliders size={13} /> Lớp Phủ
          </button>
        </div>
      )}

      {/* SIDEBAR */}
      {!is916Mode && (
        <aside
          className={`${
            mobileTab === 'stage' ? 'hidden md:flex' : 'flex'
          } w-full md:w-[375px] flex-1 md:flex-initial min-h-0 bg-slate-900/95 border-r border-slate-800 p-3.5 flex-col gap-3 overflow-y-auto custom-scrollbar shrink-0 z-20`}
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-300 via-slate-100 to-cyan-400 flex items-center justify-center shadow text-slate-900">
                <Sparkles size={16} />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white leading-tight">Kính Mờ Hơi Nước</h2>
                <p className="text-[10px] text-slate-400">Lau tới đâu hiện tới đó rồi mờ dần</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIs916Mode(true)}
              className="py-1.5 px-3 rounded-lg bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Play size={13} /> Khởi chạy
            </button>
          </div>

          {/* SECTION 1: IMAGES & TOP CHOICES */}
          <div className={`${mobileTab === 'settings' ? 'hidden md:block' : 'block'} bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0`}>
            <button
              type="button"
              onClick={() => setActiveSection(activeSection === 'images' ? null : 'images')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ImageIcon size={15} className="text-sky-400" /> 1. Ảnh Nhân Vật & Lớp Phủ
              </span>
              <span className="text-xs text-slate-400">{activeSection === 'images' ? '▲' : '▼'}</span>
            </button>

            {(activeSection === 'images' || mobileTab === 'images') && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-3 text-xs">
                {/* Ảnh màu bên dưới */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragUploadZone('reveal');
                  }}
                  onDragLeave={() => setDragUploadZone(null)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setDragUploadZone(null);
                    const file = e.dataTransfer?.files?.[0];
                    if (file && file.type.startsWith('image/')) {
                      await handleUploadReveal(file);
                    }
                  }}
                  className={`p-2 rounded-xl border transition-colors ${
                    dragUploadZone === 'reveal' ? 'bg-sky-500/20 border-sky-400 border-dashed' : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <img src={revealImage} alt="" className="w-10 h-10 object-contain rounded-lg bg-slate-900 border border-slate-700" />
                    <label className="flex-1 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-center font-semibold cursor-pointer">
                      <Upload size={13} className="inline mr-1" /> Ảnh màu bên dưới
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          await handleUploadReveal(file);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Ảnh phủ trên (giống Tách Que) */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragUploadZone('cover');
                  }}
                  onDragLeave={() => setDragUploadZone(null)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setDragUploadZone(null);
                    const file = e.dataTransfer?.files?.[0];
                    if (file && file.type.startsWith('image/')) {
                      const url = await saveLocalImage(STORAGE_COVER_IMG_KEY, file);
                      setCoverImage(url);
                      setCoverMode('custom');
                    }
                  }}
                  className={`p-2 rounded-xl border transition-colors ${
                    dragUploadZone === 'cover' ? 'bg-sky-500/20 border-sky-400 border-dashed' : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <img src={coverMode === 'custom' ? coverImage : revealImage} alt="" className="w-10 h-10 object-contain rounded-lg bg-slate-900 border border-slate-700" />
                    <label className="flex-1 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-center font-semibold cursor-pointer">
                      <Upload size={13} className="inline mr-1" /> Ảnh phủ trên (nét vẽ)
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          const url = await saveLocalImage(STORAGE_COVER_IMG_KEY, file);
                          setCoverImage(url);
                          setCoverMode('custom');
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Kiểu lớp phủ trên */}
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'custom', label: 'Ảnh phủ riêng' },
                    { id: 'auto_dark', label: 'Bóng tối tự động' },
                    { id: 'auto_bw', label: 'Trắng đen' },
                    { id: 'auto_tint', label: 'Nhuộm màu' },
                    { id: 'frosted', label: 'Kính mờ hơi nước' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCoverMode(m.id)}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        coverMode === m.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                  {coverMode === 'auto_tint' && (
                    <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-950 border border-slate-700">
                      <span className="text-[11px]">Màu nhuộm</span>
                      <input type="color" value={coverTintColor} onChange={(e) => setCoverTintColor(e.target.value)} className="w-6 h-5 bg-transparent cursor-pointer" />
                    </div>
                  )}
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                  <input type="checkbox" className="accent-sky-500" checked={darkStage} onChange={(e) => setDarkStage(e.target.checked)} />
                  Nền đen vân dọc
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                  <input type="checkbox" className="accent-sky-500" checked={showChoices} onChange={(e) => setShowChoices(e.target.checked)} />
                  Hiện hai ảnh và emoji phía trên
                </label>

                {showChoices && (
                  <details open>
                    <summary className="cursor-pointer text-sky-300 font-semibold">Chỉnh ảnh và emoji phía trên</summary>
                    <div className="grid gap-2.5 mt-2 rounded-xl bg-slate-950/60 border border-slate-800 p-2.5">
                      <div className="grid grid-cols-2 gap-1">
                        {TOP_ITEMS.map((item, i) => (
                          <button
                            key={item.name}
                            type="button"
                            aria-pressed={selectedTop === i}
                            onClick={() => setSelectedTop(i)}
                            className="py-1.5 px-1.5 rounded-lg bg-slate-800 aria-pressed:bg-sky-600 text-[11px] font-semibold cursor-pointer"
                          >
                            {topItems[i]?.icon || item.icon} {item.name}
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-between items-center text-[11px]">
                        <label className="flex gap-1.5 items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeTopItem.visible}
                            onChange={(e) => updateTopItem(selectedTop, { visible: e.target.checked })}
                          />
                          Hiện {TOP_ITEMS[selectedTop].name.toLowerCase()}
                        </label>
                        <button type="button" onClick={() => resetTopItem(selectedTop)} className="hidden text-sky-300 hover:underline cursor-pointer">
                          Đặt lại
                        </button>
                      </div>
                      {CHOICE_KEYS.map(
                        (key, i) =>
                          i === selectedTop && (
                            <div
                              key={key}
                              onDragOver={(e) => {
                                if (e.dataTransfer?.types?.includes('Files')) {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = 'copy';
                                  if (dragUploadZone !== `choice_${i}`) setDragUploadZone(`choice_${i}`);
                                }
                              }}
                              onDragLeave={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget) && dragUploadZone === `choice_${i}`) {
                                  setDragUploadZone(null);
                                }
                              }}
                              onDrop={async (e) => {
                                const file = Array.from(e.dataTransfer?.files || []).find((f) => f.type.startsWith('image/'));
                                if (!file) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setDragUploadZone(null);
                                const url = await saveLocalImage(key, file);
                                setChoices((prev) => prev.map((v, j) => (i === j ? url : v)));
                              }}
                              className={`flex gap-2 items-center p-1.5 rounded-xl border transition-colors ${
                                dragUploadZone === `choice_${i}`
                                  ? 'bg-sky-500/20 border-sky-400 border-dashed'
                                  : 'border-transparent'
                              }`}
                            >
                              <img src={choices[i] || revealImage} alt="" className="w-9 h-9 object-contain rounded bg-slate-900" />
                              <label className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer">
                                {i ? 'Thay ảnh phải' : 'Thay ảnh trái'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!file) return;
                                    const url = await saveLocalImage(key, file);
                                    setChoices((prev) => prev.map((v, j) => (i === j ? url : v)));
                                  }}
                                />
                              </label>
                              {choices[i] && (
                                <button type="button" onClick={() => restoreChoiceToReveal(i)} className="text-[11px] text-emerald-300 cursor-pointer">
                                  Dùng ảnh gốc
                                </button>
                              )}
                            </div>
                          )
                      )}
                      {selectedTop >= 2 && (
                        <div className="grid grid-cols-6 gap-1">
                          {HEART_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => updateTopItem(selectedTop, { icon: em })}
                              className={`py-1 rounded-lg border text-sm cursor-pointer ${
                                (activeTopItem.icon || TOP_ITEMS[selectedTop].icon) === em
                                  ? 'bg-sky-500/25 border-sky-400'
                                  : 'bg-slate-800 border-slate-700'
                              }`}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px]">
                          <span>Cỡ</span>
                          <span className="font-mono text-sky-300">{Math.round(activeTopItem.size)}%</span>
                        </div>
                        <input type="range" min={10} max={300} value={activeTopItem.size} onChange={(e) => updateTopItem(selectedTop, { size: Number(e.target.value) })} className="accent-sky-400" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px]">
                            <span>Tâm X</span>
                            <span className="font-mono text-amber-300">{Math.round(activeTopItem.x)}</span>
                          </div>
                          <input type="range" min={0} max={540} value={activeTopItem.x} onChange={(e) => updateTopItem(selectedTop, { x: Number(e.target.value) })} className="accent-amber-400" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px]">
                            <span>Tâm Y</span>
                            <span className="font-mono text-amber-300">{Math.round(activeTopItem.y)}</span>
                          </div>
                          <input type="range" min={0} max={960} value={activeTopItem.y} onChange={(e) => updateTopItem(selectedTop, { y: Number(e.target.value) })} className="accent-amber-400" />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing(editing === 'choices' ? false : 'choices')}
                          className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${editing === 'choices' ? 'bg-sky-400 text-slate-950' : 'bg-sky-600 text-white'}`}
                        >
                          {editing === 'choices' ? 'Xong' : 'Kéo từng mục'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(editing === 'choices_all' ? false : 'choices_all')}
                          className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${editing === 'choices_all' ? 'bg-amber-400 text-slate-950' : 'bg-emerald-600 text-white'}`}
                        >
                          {editing === 'choices_all' ? 'Xong' : 'Kéo cả cụm'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={resetAllTopItems}
                        className="hidden w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        🔄 Đặt lại toàn bộ về mặc định
                      </button>
                    </div>
                  </details>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-800">
                  {[
                    { id: 'image', label: '✋ Kéo Ảnh & Lớp Phủ' },
                    { id: 'blue', label: '✋ Kéo Nền Màu' },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setEditing(editing === b.id ? false : b.id)}
                      className={`py-2 px-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        editing === b.id ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-sky-200'
                      }`}
                    >
                      {editing === b.id ? '✓ Xong' : b.label}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableBluePanel}
                    onChange={(e) => setEnableBluePanel(e.target.checked)}
                    className="accent-sky-400 cursor-pointer"
                  />
                  <span>Hiện nền xanh phía sau</span>
                </label>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-300">Màu nền sau</span>
                  <div className="flex items-center gap-1">
                    {PANEL_COLORS.slice(0, 6).map(([name, clr]) => (
                      <button
                        key={clr}
                        type="button"
                        title={name}
                        onClick={() => {
                          setBluePanel((p) => ({ ...p, color: clr }));
                          setBlueBgImage(null);
                          removeLocalImage(STORAGE_BLUE_BG_IMG_KEY);
                        }}
                        className={`w-5 h-5 rounded-full border cursor-pointer ${
                          !blueBgImage && bluePanel.color.toLowerCase() === clr.toLowerCase() ? 'ring-2 ring-white border-white' : 'border-slate-600'
                        }`}
                        style={{ backgroundColor: clr }}
                      />
                    ))}
                    <input
                      type="color"
                      value={bluePanel.color}
                      onChange={(e) => {
                        setBluePanel((p) => ({ ...p, color: e.target.value }));
                        setBlueBgImage(null);
                        removeLocalImage(STORAGE_BLUE_BG_IMG_KEY);
                      }}
                      className="w-6 h-6 rounded bg-transparent border border-slate-600 cursor-pointer"
                    />
                  </div>
                </div>
                <div
                  onDragOver={(e) => {
                    if (e.dataTransfer?.types?.includes('Files')) {
                      e.preventDefault();
                      setDragUploadZone('blue_bg');
                    }
                  }}
                  onDragLeave={() => setDragUploadZone((z) => (z === 'blue_bg' ? null : z))}
                  onDrop={async (e) => {
                    const file = Array.from(e.dataTransfer?.files || []).find((f) => f.type.startsWith('image/'));
                    if (!file) return;
                    e.preventDefault();
                    setDragUploadZone(null);
                    const url = await saveLocalImage(STORAGE_BLUE_BG_IMG_KEY, file);
                    if (url) setBlueBgImage(url);
                  }}
                  className={`flex items-center gap-2 p-1.5 rounded-xl border border-dashed transition-colors ${
                    dragUploadZone === 'blue_bg' ? 'border-sky-400 bg-sky-500/15' : 'border-slate-700 bg-slate-900/50'
                  }`}
                >
                  {blueBgImage && <img src={blueBgImage} alt="" className="w-8 h-8 object-cover rounded shrink-0 border border-slate-700" />}
                  <label className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-center text-[11px] font-semibold text-slate-200 cursor-pointer">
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
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>Độ mờ ảnh nền</span>
                      <span className="font-mono text-sky-300">{blueBgOpacity}%</span>
                    </div>
                    <input type="range" min={0} max={100} value={blueBgOpacity} onChange={(e) => setBlueBgOpacity(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                  </div>
                )}
                <PanelBgPresetGrid
                  selectedUrl={blueBgImage}
                  onSelect={(url) => {
                    setBlueBgImage(url);
                    removeLocalImage(STORAGE_BLUE_BG_IMG_KEY);
                  }}
                />
                <BluePanelCornerTextSettings value={cornerText} onChange={setCornerText} />
              </div>
            )}
          </div>

          {/* SECTION 2: WIPE & FADE SETTINGS */}
          <div className={`${mobileTab === 'images' ? 'hidden md:block' : 'block'} bg-slate-900/60 border border-slate-700/80 rounded-2xl p-3.5 flex flex-col gap-3 text-xs shrink-0`}>
            <div className="flex items-center justify-between">
              <span className="font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Droplets size={15} className="text-sky-400" /> 2. Hiệu Ứng Lau & Mờ Dần
              </span>
            </div>

            {coverMode === 'frosted' && (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {GLASS_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setGlassStyleId(st.id)}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer flex items-center gap-2 ${
                        glassStyleId === st.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full border border-white/30 shrink-0" style={{ background: `linear-gradient(135deg, ${st.c1}, ${st.c2})` }} />
                      {st.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">Chữ trên kính</span>
                  <input
                    type="text"
                    value={glassLabel}
                    onChange={(e) => setGlassLabel(e.target.value)}
                    placeholder="VD: LAU ĐỂ XEM ?"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Độ mờ của kính</span>
                    <span className="font-mono text-sky-300">{glassOpacity}%</span>
                  </div>
                  <input type="range" min={50} max={100} value={glassOpacity} onChange={(e) => setGlassOpacity(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                </div>
              </>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-slate-300">Hình dáng vùng lau</span>
              <div className="grid grid-cols-2 gap-1.5">
                {WIPE_SHAPES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setBrushShape(s.id)}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      brushShape === s.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {brushShape === 'ellipse' || brushShape === 'rect' ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Chiều rộng vùng lau</span>
                    <span className="font-mono text-sky-300">{brushWidth}px</span>
                  </div>
                  <input type="range" min={20} max={280} value={brushWidth} onChange={(e) => setBrushWidth(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Chiều cao vùng lau</span>
                    <span className="font-mono text-sky-300">{brushHeight}px</span>
                  </div>
                  <input type="range" min={20} max={280} value={brushHeight} onChange={(e) => setBrushHeight(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Cỡ vùng lau</span>
                  <span className="font-mono text-sky-300">{brushSize}px</span>
                </div>
                <input type="range" min={20} max={180} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
              </div>
            )}

            {brushShape !== 'circle' && (
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Góc xoay vùng lau</span>
                  <span className="font-mono text-sky-300">{brushAngle}°</span>
                </div>
                <input type="range" min={-90} max={90} value={brushAngle} onChange={(e) => setBrushAngle(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Độ mờ viền vùng lau</span>
                <span className="font-mono text-sky-300">{brushSoftness === 0 ? 'Sắc nét (0%)' : `${brushSoftness}%`}</span>
              </div>
              <input type="range" min={0} max={100} value={brushSoftness} onChange={(e) => setBrushSoftness(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Phạm vi độ mờ viền</span>
                <span className="font-mono text-sky-300">{brushFeatherRange}px</span>
              </div>
              <input type="range" min={0} max={120} value={brushFeatherRange} onChange={(e) => setBrushFeatherRange(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Thời gian mờ lại</span>
                <span className="font-mono text-amber-300">{(fadeDurationMs / 1000).toFixed(1)}s</span>
              </div>
              <input type="range" min={100} max={5000} step={100} value={fadeDurationMs} onChange={(e) => setFadeDurationMs(Number(e.target.value))} className="accent-amber-400 cursor-pointer" />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {WIPE_TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWipeTool(t.id)}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    wipeTool === t.id ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              {customToolImg && (
                <button
                  type="button"
                  onClick={() => setWipeTool('custom')}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer flex items-center justify-center gap-1.5 ${
                    wipeTool === 'custom' ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <img src={customToolImg} alt="Tay tự tải" className="w-4 h-4 object-contain rounded-sm" />
                  <span>Ảnh tự tải</span>
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragUploadZone('tool');
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setDragUploadZone((z) => (z === 'tool' ? null : z));
                }
              }}
              onDrop={async (e) => {
                e.preventDefault();
                setDragUploadZone(null);
                const file = e.dataTransfer?.files?.[0];
                if (!file || !file.type.startsWith('image/')) return;
                const url = await saveLocalImage(STORAGE_TOOL_IMG_KEY, file);
                if (url) {
                  setCustomToolImg(url);
                  setWipeTool('custom');
                }
              }}
              className={`flex items-center gap-2 p-2 rounded-lg border border-dashed transition-colors ${
                dragUploadZone === 'tool'
                  ? 'border-sky-400 bg-sky-500/15'
                  : 'border-slate-700 bg-slate-900/50 hover:border-slate-600'
              }`}
            >
              {customToolImg && (
                <img
                  src={customToolImg}
                  alt="Ảnh bàn tay tự tải"
                  className="w-8 h-8 object-contain rounded bg-slate-800 border border-slate-700 shrink-0"
                />
              )}
              <label className="flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer">
                <span>📤 Tải / kéo thả ảnh bàn tay</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const url = await saveLocalImage(STORAGE_TOOL_IMG_KEY, file);
                    if (url) {
                      setCustomToolImg(url);
                      setWipeTool('custom');
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              {customToolImg && (
                <button
                  type="button"
                  title="Xóa ảnh bàn tay tự tải"
                  onClick={() => {
                    setCustomToolImg(null);
                    removeLocalImage(STORAGE_TOOL_IMG_KEY);
                    if (wipeTool === 'custom') setWipeTool('sponge');
                  }}
                  className="w-7 h-7 rounded bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/50 text-slate-400 hover:text-rose-300 text-xs font-bold cursor-pointer shrink-0"
                >
                  ×
                </button>
              )}
            </div>

            {wipeTool !== 'none' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Cỡ tay cầm mút</span>
                    <span className="font-mono text-sky-300">{toolSize}px</span>
                  </div>
                  <input type="range" min={100} max={800} value={toolSize} onChange={(e) => setToolSize(Number(e.target.value))} className="accent-sky-400 cursor-pointer" />
                </div>

                <button
                  type="button"
                  onClick={() => setCalibratingWipe((v) => !v)}
                  className={`w-full py-2 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    calibratingWipe
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  {calibratingWipe ? '✅ Xong căn chỉnh vùng lau' : '🎯 Hiển thị & căn chỉnh vùng lau'}
                </button>
              </div>
            )}

            {(calibratingWipe || brushOffsetX !== 0 || brushOffsetY !== 0) && (
              <div className="flex flex-col gap-2 bg-slate-800/60 border border-amber-500/30 rounded-xl p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-200">Vị trí vùng lau so với mút</span>
                  <button
                    type="button"
                    onClick={() => {
                      setBrushOffsetX(0);
                      setBrushOffsetY(0);
                    }}
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer"
                  >
                    Đặt lại (0,0)
                  </button>
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Lệch ngang (X)</span>
                    <span className="font-mono text-amber-300">{brushOffsetX}px</span>
                  </div>
                  <input type="range" min={-150} max={150} value={brushOffsetX} onChange={(e) => setBrushOffsetX(Number(e.target.value))} className="accent-amber-400 cursor-pointer" />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Lệch dọc (Y)</span>
                    <span className="font-mono text-amber-300">{brushOffsetY}px</span>
                  </div>
                  <input type="range" min={-150} max={150} value={brushOffsetY} onChange={(e) => setBrushOffsetY(Number(e.target.value))} className="accent-amber-400 cursor-pointer" />
                </div>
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
          onDoubleClick={is916Mode ? () => setIs916Mode(false) : undefined}
          onPointerMove={arranging ? handleLayoutMove : undefined}
          onPointerUp={arranging ? handleLayoutEnd : undefined}
          onPointerCancel={arranging ? handleLayoutEnd : undefined}
          className={`relative overflow-hidden flex items-center justify-center touch-none ${
            is916Mode ? 'w-full h-full' : 'transition-all duration-300 rounded-2xl border border-slate-700/90 shadow-2xl'
          }`}
          style={{
            backgroundColor: is916Mode ? '#000' : '#0f172a',
            ...(is916Mode
              ? {}
              : {
                  width: `${Math.round((isPortraitStage ? 540 : 960) * stageScale)}px`,
                  height: `${Math.round((isPortraitStage ? 960 : 540) * stageScale)}px`,
                }),
          }}
        >
          {!darkStage && <StageBackgroundOverlay />}

          <div
            className="relative z-10 shrink-0 flex items-center justify-center overflow-hidden"
            style={{
              backgroundImage: darkStage ? `url(${darkTexture})` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              width: '540px',
              height: '960px',
              transform: `rotate(${isPortraitStage ? 0 : -90}deg) scale(${stageScale})`,
              transformOrigin: 'center center',
            }}
          >
            {/* Blue Panel (clips reveal & cover images inside its bounds) */}
            <div className="absolute overflow-hidden" style={{ ...boxToStyle(bluePanel), backgroundColor: enableBluePanel && !blueBgImage ? bluePanel.color : 'transparent' }}>
              {enableBluePanel && blueBgImage && (
                <img
                  src={blueBgImage}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                  style={{ opacity: blueBgOpacity / 100 }}
                />
              )}
              {(() => {
                const relStyle = {
                  width: imageBox.width,
                  height: imageBox.height,
                  left: (bluePanel.width - imageBox.width) / 2 + (imageBox.x - bluePanel.x),
                  top: (bluePanel.height - imageBox.height) / 2 + (imageBox.y - bluePanel.y),
                };
                return (
                  <>
                    {coverMode === 'frosted' && (
                      <div className="absolute pointer-events-none" style={relStyle}>
                        <img src={revealImage} alt="Nhân vật" className="w-full h-full object-contain select-none" />
                      </div>
                    )}
                    <div className="absolute z-20 overflow-hidden" style={relStyle}>
                      <canvas
                        ref={glassCanvasRef}
                        width={imageBox.width}
                        height={imageBox.height}
                        onPointerDown={handleGlassPointerDown}
                        onPointerMove={handleGlassPointerMove}
                        onPointerUp={() => { isPointerDownRef.current = false; lastPointRef.current = null; }}
                        onPointerLeave={handleGlassPointerLeave}
                        onPointerCancel={handleGlassPointerLeave}
                        className={`w-full h-full block touch-none ${wipeTool !== 'none' ? 'cursor-none' : 'cursor-crosshair'}`}
                      />
                    </div>
                    <BluePanelCornerTextOverlay
                      config={cornerText}
                      zIndexClass="z-[25]"
                      is916Mode={is916Mode}
                      onStartEdit={() => {
                        setActiveSection('images');
                        setTimeout(() => {
                          document.getElementById('corner-text-settings')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }, 50);
                      }}
                      onChangeText={(text) => setCornerText((prev) => ({ ...prev, text }))}
                    />
                  </>
                );
              })()}
            </div>

            {/* Hand holding sponge tool overlay (not clipped by imageBox so arm extends naturally) */}
            {toolPos && activeTool.img && !calibratingWipe && (
              <img
                src={activeTool.img}
                alt="Tay cầm mút"
                className="pointer-events-none absolute z-30 select-none drop-shadow-2xl"
                style={{
                  left: (540 - imageBox.width) / 2 + imageBox.x + toolPos.x,
                  top: (960 - imageBox.height) / 2 + imageBox.y + toolPos.y,
                  width: `${toolSize}px`,
                  height: 'auto',
                  transform: activeTool.transform || 'translate(-37%, -19%)',
                }}
              />
            )}

            {/* Calibration preview: semi-transparent sponge + draggable wipe shape */}
            {calibratingWipe && !is916Mode && (() => {
              const anchorX = (540 - imageBox.width) / 2 + imageBox.x + imageBox.width / 2;
              const anchorY = (960 - imageBox.height) / 2 + imageBox.y + imageBox.height / 2;
              const isDualSize = brushShape === 'ellipse' || brushShape === 'rect';
              const previewW = isDualSize ? brushWidth : brushSize * 2;
              const previewH = isDualSize ? brushHeight : brushSize * 2;
              const previewAngle = brushShape === 'circle' ? 0 : brushAngle;

              const handleStartDragOffset = (e) => {
                e.preventDefault();
                e.stopPropagation();
                const startClientX = e.clientX;
                const startClientY = e.clientY;
                const startOffX = brushOffsetX;
                const startOffY = brushOffsetY;
                const rotated = !isPortraitStage;
                const onMove = (ev) => {
                  const dx = (ev.clientX - startClientX) / Math.max(0.1, stageScale);
                  const dy = (ev.clientY - startClientY) / Math.max(0.1, stageScale);
                  const stageDx = rotated ? -dy : dx;
                  const stageDy = rotated ? dx : dy;
                  setBrushOffsetX(Math.max(-150, Math.min(150, Math.round(startOffX + stageDx))));
                  setBrushOffsetY(Math.max(-150, Math.min(150, Math.round(startOffY + stageDy))));
                };
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              };

              return (
                <>
                  {activeTool.img && (
                    <img
                      src={activeTool.img}
                      alt="Mẫu tay cầm mút"
                      className="pointer-events-none absolute z-30 select-none opacity-45"
                      style={{
                        left: anchorX,
                        top: anchorY,
                        width: `${toolSize}px`,
                        height: 'auto',
                        transform: activeTool.transform || 'translate(-37%, -19%)',
                      }}
                    />
                  )}
                  <div
                    onPointerDown={handleStartDragOffset}
                    title="Kéo để chỉnh vị trí vùng lau so với miếng mút"
                    className="absolute z-[35] cursor-move touch-none select-none flex items-center justify-center"
                    style={{
                      left: anchorX + brushOffsetX,
                      top: anchorY + brushOffsetY,
                      width: `${previewW}px`,
                      height: `${previewH}px`,
                      transform: `translate(-50%, -50%) rotate(${previewAngle}deg)`,
                    }}
                  >
                    {brushShape === 'heart' ? (
                      <svg viewBox="-100 -15 200 135" className="w-full h-full overflow-visible">
                        <path
                          d="M 0,35 C 5,-15 95,-15 95,35 C 95,72 45,95 0,115 C -45,95 -95,72 -95,35 C -95,-15 -5,-15 0,35 Z"
                          fill="rgba(56, 189, 248, 0.28)"
                          stroke="#38bdf8"
                          strokeWidth="4"
                          strokeDasharray="10 6"
                        />
                      </svg>
                    ) : (
                      <div
                        className="w-full h-full border-2 border-dashed border-sky-400 bg-sky-400/25 shadow-[0_0_0_1px_rgba(15,23,42,0.5)]"
                        style={{
                          borderRadius:
                            brushShape === 'rect'
                              ? `${Math.round(Math.min(previewW, previewH) * 0.24)}px`
                              : '9999px',
                        }}
                      />
                    )}
                    <div className="pointer-events-none absolute w-3 h-3 flex items-center justify-center">
                      <span className="w-2.5 h-0.5 bg-amber-300 block" />
                      <span className="h-2.5 w-0.5 bg-amber-300 absolute block" />
                    </div>
                  </div>
                </>
              );
            })()}

            {/* Top 2 images + 2 emojis */}
            {showChoices &&
              topItems.map(
                (item, i) =>
                  item.visible && (
                    <div key={i} className="absolute z-[5] pointer-events-none grid place-items-center" style={itemStyle(i, item)}>
                      {i < 2 ? (
                        <img className="absolute inset-0 w-full h-full object-contain" src={choices[i] || revealImage} alt={TOP_ITEMS[i].name} />
                      ) : (
                        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-center" style={{ fontSize: (37 * item.size) / 100, lineHeight: 1 }}>
                          {item.icon || TOP_ITEMS[i].icon}
                        </span>
                      )}
                    </div>
                  )
              )}

            {/* Layout edit overlays */}
            {arrangingTopAll && (() => {
              const gb = getTopGroupBounds(topItems);
              return (
                <div className="absolute inset-0 z-40 cursor-move touch-none" onPointerDown={(e) => beginLayoutDrag(e, undefined, true)}>
                  {gb && (
                    <div className="absolute border-2 border-dashed border-emerald-400" style={{ left: gb.left, top: gb.top, width: gb.width, height: gb.height }}>
                      <span data-resize="true" className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-emerald-500 text-slate-950 font-bold border-2 border-white grid place-items-center cursor-nwse-resize">
                        ↘
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
            {arrangingTop &&
              !arrangingTopAll &&
              topItems.map(
                (item, i) =>
                  item.visible && (
                    <div
                      key={i}
                      className="absolute z-40 cursor-move touch-none"
                      style={{ ...itemStyle(i, item), outline: selectedTop === i ? '2px dashed #38bdf8' : '1px dashed #ffffff80' }}
                      onPointerDown={(e) => beginLayoutDrag(e, i)}
                    >
                      {selectedTop === i && (
                        <span data-resize="true" className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize">
                          ↘
                        </span>
                      )}
                    </div>
                  )
              )}
            {arranging && !arrangingTop && (
              <div className="absolute inset-0 z-40 cursor-move touch-none" onPointerDown={(e) => beginLayoutDrag(e)}>
                <div
                  className="absolute border-2 border-dashed border-sky-300 outline outline-slate-900/50"
                  style={boxToStyle(editing === 'blue' ? bluePanel : imageBox)}
                >
                  <span data-resize="true" className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize">
                    ↘
                  </span>
                </div>
              </div>
            )}
          </div>

          {arranging && (
            <div className="absolute bottom-3 z-50 flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs">
              <span>Kéo để di chuyển · Kéo góc ↘ để đổi cỡ</span>
              <button type="button" onClick={() => setEditing(false)} className="px-3 py-1.5 rounded-lg bg-sky-600 font-bold cursor-pointer">
                Xong
              </button>
            </div>
          )}

          {!arranging && !is916Mode && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 whitespace-nowrap bg-slate-900/85 backdrop-blur-md px-2 py-1.5 rounded-full border border-white/15 shadow-xl"
            >
              <button type="button" onClick={playTeaseWipe} title="Lau nhứ 1-2 nét (P)" className="px-2.5 py-1 rounded-full bg-sky-600 text-white text-[11px] font-bold cursor-pointer">
                Nhứ (P)
              </button>
              <button type="button" onClick={clearWipe} title="Phủ lại ngay (R)" className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer">
                <RotateCcw size={12} /> Phủ lại
              </button>
              <button type="button" onClick={playFullWipe} title="Lau sạch toàn bộ rồi mờ dần (T)" className="px-3 py-1 rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white text-[11px] font-bold cursor-pointer shadow">
                Lau hết (T)
              </button>
              <button type="button" onClick={() => setIs916Mode(true)} className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer" title="Khởi chạy">
                <Maximize2 size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
