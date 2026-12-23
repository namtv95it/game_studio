import React, { useState, useEffect, useRef, useCallback } from 'react';
import { setUserStorageItem } from '../utils/userStorage';
import { createPortal } from 'react-dom';
import StoryMovieStudio from './StoryMovieStudio';
import {
  BookOpen, RotateCcw, Upload, Plus, Trash2,
  ArrowUp, ArrowDown, ArrowUpDown, Volume2, VolumeX, Sparkles, Sliders,
  Layers, ChevronDown, ChevronUp, MessageSquare, FileText,
  Maximize2, ImagePlus, ChevronRight, ChevronLeft, X,
  Hand, FlipHorizontal2, FlipVertical2, RotateCw, GripVertical, Download, Film
} from 'lucide-react';
import { StageBackgroundOverlay } from '../context/StageBackgroundContext';
import NumberInput from './NumberInput';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';
import sfxPaperFoldUrl from '../assets/sound/paper-fold.mp3';
import sfxFoldMatchUrl from '../assets/sound/fold-match.mp3';
import sfxPaperMoveUrl from '../assets/sound/paper-move.mp3';
import sfxMergeCompleteUrl from '../assets/sound/merge-complete.mp3';

/* Auto-discover all 3-in-1 hand sprite sheets in src/assets/hand/
   Frame order (left -> right): [0] tay bình thường | [1] tay di chuyển | [2] tay gấp */
const HAND_SPRITE_MODULES = import.meta.glob('../assets/hand/*.{webp,png,jpg,jpeg,svg}', {
  eager: true,
  import: 'default'
});

const DEFAULT_HAND_PACK_ID = '3-ban-tay-that';
// Normalized contact points in the three 724px frames: index, glide, pinch.
const REAL_HAND_ANCHORS = [[0.39, 0.04], [0.365, 0.065], [0.275, 0.125]];
const HAND_PACKS = Object.entries(HAND_SPRITE_MODULES)
  .filter(([filePath]) => !filePath.endsWith('/tay-gap-anh.png'))
  .map(([filePath, url]) => {
    const fileName = filePath.split('/').pop() || 'hand';
    const id = fileName.replace(/\.[^/.]+$/, '');
    const label = id === DEFAULT_HAND_PACK_ID ? 'Tay thật' :
      id === '3-ban-tay-mac-dinh' ? 'Tay minh họa' : id.replace(/^3-ban-tay-/, 'Mẫu ');
    return { id, label, url };
  })
  .sort((a, b) => {
    if (a.id === DEFAULT_HAND_PACK_ID) return -1;
    if (b.id === DEFAULT_HAND_PACK_ID) return 1;
    return a.id.localeCompare(b.id);
  });


const getHandSpriteBgPos = (stateKey) => {
  if (stateKey === 'move') return '50% 50%';
  if (stateKey === 'fold') return '100% 50%';
  return '0% 50%';
};

/* ──────────────── AUDIO SFX: CUSTOM MP3 EFFECTS (AUTO-TRIM SILENCE) ──────────────── */
const getAudioCtx = () => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!window._storyAudioCtx) {
    window._storyAudioCtx = new AudioCtx();
  }
  if (window._storyAudioCtx.state === 'suspended') {
    window._storyAudioCtx.resume();
  }
  return window._storyAudioCtx;
};

const sfxBufferCache = {};
const loadTrimmedSfx = (src) => {
  if (sfxBufferCache[src]) return sfxBufferCache[src];
  sfxBufferCache[src] = (async () => {
    const ctx = getAudioCtx();
    if (!ctx) return null;
    const res = await fetch(src);
    const arrBuf = await res.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrBuf);
    const threshold = 0.008;
    let firstSample = audioBuf.length;
    let lastSample = 0;
    for (let ch = 0; ch < audioBuf.numberOfChannels; ch++) {
      const data = audioBuf.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        if (Math.abs(data[i]) > threshold) {
          if (i < firstSample) firstSample = i;
          if (i > lastSample) lastSample = i;
        }
      }
    }
    const padSamples = Math.floor(audioBuf.sampleRate * 0.005);
    const startIdx = Math.max(0, firstSample - padSamples);
    const endIdx = Math.min(audioBuf.length, lastSample + padSamples);
    const offset = startIdx < endIdx ? startIdx / audioBuf.sampleRate : 0;
    const duration = startIdx < endIdx ? (endIdx - startIdx) / audioBuf.sampleRate : audioBuf.duration;
    return { audioBuf, offset, duration };
  })().catch(() => null);
  return sfxBufferCache[src];
};

// Preload & trim all 4 SFX buffers
[sfxPaperFoldUrl, sfxFoldMatchUrl, sfxPaperMoveUrl, sfxMergeCompleteUrl].forEach((url) => {
  loadTrimmedSfx(url);
});

const playSfxAudio = async (src, volume = 0.85) => {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const entry = await loadTrimmedSfx(src);
    if (!entry) return;
    const source = ctx.createBufferSource();
    source.buffer = entry.audioBuf;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0, entry.offset, entry.duration);
  } catch {
    // Ignore audio errors on restricted devices
  }
};

const playPaperFoldStartSfx = () => playSfxAudio(sfxPaperFoldUrl, 0.85);
const playPaperFoldSfx = () => playSfxAudio(sfxFoldMatchUrl, 0.85);
const playPaperUnfoldSfx = () => playSfxAudio(sfxPaperMoveUrl, 0.8);
const playMergeCompleteSfx = () => playSfxAudio(sfxMergeCompleteUrl, 0.9);

/* ──────────────── DEMO SVG STORY PANELS ──────────────── */
const makeSvgUrl = (svgContent) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svgContent)}`;

const DEMO_PANELS = [
  {
    id: 'story-1',
    caption: 'Bé mèo bị kẹt trên cành cây cao!',
    image: makeSvgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280">
        <defs>
          <linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#bae6fd"/>
            <stop offset="100%" stop-color="#e0f2fe"/>
          </linearGradient>
        </defs>
        <rect width="400" height="280" fill="url(#sky1)"/>
        <rect y="230" width="400" height="50" fill="#86efac"/>
        <path d="M55 250 L55 70 Q55 30 95 30 L130 30" stroke="#92400e" stroke-width="28" fill="none" stroke-linecap="round"/>
        <circle cx="135" cy="52" r="46" fill="#4ade80"/>
        <circle cx="95" cy="45" r="38" fill="#22c55e"/>
        <circle cx="170" cy="62" r="34" fill="#22c55e"/>
        <line x1="165" y1="240" x2="195" y2="95" stroke="#f43f5e" stroke-width="7" stroke-linecap="round"/>
        <line x1="195" y1="240" x2="225" y2="95" stroke="#f43f5e" stroke-width="7" stroke-linecap="round"/>
        <line x1="171" y1="210" x2="201" y2="210" stroke="#fda4af" stroke-width="5"/>
        <line x1="177" y1="180" x2="207" y2="180" stroke="#fda4af" stroke-width="5"/>
        <line x1="183" y1="150" x2="213" y2="150" stroke="#fda4af" stroke-width="5"/>
        <line x1="189" y1="120" x2="219" y2="120" stroke="#fda4af" stroke-width="5"/>
        <circle cx="148" cy="76" r="18" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <polygon points="134,63 139,47 147,60" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
        <polygon points="150,60 158,47 162,63" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
        <circle cx="142" cy="75" r="2.2" fill="#0f172a"/>
        <circle cx="154" cy="75" r="2.2" fill="#0f172a"/>
        <circle cx="275" cy="165" r="22" fill="#fde68a" stroke="#334155" stroke-width="3"/>
        <path d="M250 162 Q275 130 300 162" fill="#7c3aed" stroke="#334155" stroke-width="3"/>
        <rect x="255" y="187" width="40" height="48" rx="14" fill="#a855f7" stroke="#334155" stroke-width="3"/>
        <text x="275" y="128" font-size="18" text-anchor="middle">❗</text>
      </svg>
    `)
  },
  {
    id: 'story-2',
    caption: 'Giải cứu thành công, ôm thật ấm áp!',
    image: makeSvgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280">
        <rect width="400" height="280" fill="#fef3c7"/>
        <circle cx="200" cy="140" r="110" fill="#fde68a" opacity="0.55"/>
        <circle cx="170" cy="115" r="34" fill="#fde68a" stroke="#334155" stroke-width="3.5"/>
        <path d="M134 112 Q170 68 206 112" fill="#7c3aed" stroke="#334155" stroke-width="3.5"/>
        <path d="M158 118 Q163 113 168 118" stroke="#0f172a" stroke-width="2.5" fill="none"/>
        <path d="M174 118 Q179 113 184 118" stroke="#0f172a" stroke-width="2.5" fill="none"/>
        <rect x="136" y="150" width="68" height="80" rx="22" fill="#a855f7" stroke="#334155" stroke-width="3.5"/>
        <circle cx="222" cy="150" r="26" fill="#ffffff" stroke="#334155" stroke-width="3.5"/>
        <polygon points="202,132 208,112 218,128" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <polygon points="226,128 236,112 242,132" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <path d="M212 150 Q216 146 220 150" stroke="#0f172a" stroke-width="2.5" fill="none"/>
        <path d="M225 150 Q229 146 233 150" stroke="#0f172a" stroke-width="2.5" fill="none"/>
        <text x="120" y="75" font-size="26">💖</text>
        <text x="275" y="95" font-size="22">💕</text>
      </svg>
    `)
  },
  {
    id: 'story-3',
    caption: 'Cùng nhau chơi cuộn len mỗi ngày!',
    image: makeSvgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280">
        <rect width="400" height="280" fill="#fce7f3"/>
        <ellipse cx="200" cy="225" rx="150" ry="30" fill="#f9a8d4"/>
        <circle cx="195" cy="205" r="24" fill="#ec4899" stroke="#831843" stroke-width="3"/>
        <path d="M178 195 Q195 215 215 198 M175 210 Q198 195 214 214" stroke="#fbcfe8" stroke-width="2.5" fill="none"/>
        <ellipse cx="268" cy="185" rx="34" ry="24" fill="#ffffff" stroke="#334155" stroke-width="3.5"/>
        <circle cx="288" cy="148" r="24" fill="#ffffff" stroke="#334155" stroke-width="3.5"/>
        <polygon points="270,130 274,112 284,126" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <polygon points="292,126 302,112 306,130" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <circle cx="120" cy="155" r="26" fill="#fde68a" stroke="#334155" stroke-width="3.5"/>
        <path d="M92 152 Q120 116 148 152" fill="#7c3aed" stroke="#334155" stroke-width="3.5"/>
        <rect x="85" y="182" width="70" height="32" rx="14" fill="#a855f7" stroke="#334155" stroke-width="3.5"/>
        <text x="200" y="75" font-size="24" text-anchor="middle">✨🎵✨</text>
      </svg>
    `)
  },
  {
    id: 'story-4',
    caption: 'Dù đi xa, tình bạn vẫn mãi bên nhau!',
    image: makeSvgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280">
        <defs>
          <linearGradient id="sunset" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fed7aa"/>
            <stop offset="100%" stop-color="#fde68a"/>
          </linearGradient>
        </defs>
        <rect width="400" height="280" fill="url(#sunset)"/>
        <rect y="210" width="400" height="70" fill="#cbd5e1"/>
        <line x1="0" y1="210" x2="400" y2="210" stroke="#94a3b8" stroke-width="4"/>
        <rect x="265" y="160" width="44" height="58" rx="8" fill="#c084fc" stroke="#334155" stroke-width="3"/>
        <circle cx="240" cy="128" r="22" fill="#fde68a" stroke="#334155" stroke-width="3"/>
        <path d="M216 125 Q240 94 264 125" fill="#7c3aed" stroke="#334155" stroke-width="3"/>
        <rect x="220" y="150" width="40" height="60" rx="14" fill="#a855f7" stroke="#334155" stroke-width="3"/>
        <circle cx="115" cy="170" r="24" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <polygon points="97,153 102,136 111,149" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
        <polygon points="119,149 128,136 133,153" fill="#ffffff" stroke="#334155" stroke-width="2.5"/>
        <ellipse cx="115" cy="206" rx="22" ry="18" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <text x="200" y="62" font-size="24" text-anchor="middle">🥹💛</text>
      </svg>
    `)
  }
];

const PAPER_THEMES = {
  white: {
    label: 'Giấy Trắng',
    bg: '#ffffff',
    border: '#e2e8f0',
    foldShadow: 'rgba(15, 23, 42, 0.25)',
    text: '#1e293b',
    captionBg: '#f8fafc',
    captionBorder: '#cbd5e1'
  },
  cream: {
    label: 'Giấy Kem',
    bg: '#fef9ef',
    border: '#eadbc8',
    foldShadow: 'rgba(120, 80, 40, 0.22)',
    text: '#451a03',
    captionBg: '#fffbeb',
    captionBorder: '#fde68a'
  },
  kraft: {
    label: 'Giấy Kraft',
    bg: '#e7d3b5',
    border: '#c4a47c',
    foldShadow: 'rgba(69, 26, 3, 0.28)',
    text: '#451a03',
    captionBg: '#fef3c7',
    captionBorder: '#d97706'
  },
  pastel: {
    label: 'Hồng Pastel',
    bg: '#fff1f2',
    border: '#fecdd3',
    foldShadow: 'rgba(159, 18, 57, 0.2)',
    text: '#881337',
    captionBg: '#ffffff',
    captionBorder: '#fda4af'
  }
};

const STORAGE_META_KEY = 'game_studio_progressive_fold_v3';
const STORAGE_IMG_PREFIX = 'progressive_fold_img_';

/* ──────────────── MAIN COMPONENT ──────────────── */
export default function AccordionStoryStudio({ is916Mode: propIs916Mode, setIs916Mode: propSetIs916Mode }) {
  const [internalIs916Mode, setInternalIs916Mode] = useState(false);
  const is916Mode = propIs916Mode !== undefined ? propIs916Mode : internalIs916Mode;
  const setIs916Mode = propSetIs916Mode || setInternalIs916Mode;

  const loadInitialMeta = () => {
    try {
      const raw = localStorage.getItem(STORAGE_META_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore parse errors
    }
    return null;
  };
  const [initialMeta] = useState(loadInitialMeta);
  const [movieOpen, setMovieOpen] = useState(false);
  const [movie, setMovie] = useState(() => initialMeta?.movie ?? { scenes: {}, hand: true });
  const clipKeys = useRef(new Set());
  const [imagesReady, setImagesReady] = useState(false);
  const [introReady, setIntroReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  // Story Images List (1..N)
  const [panels, setPanels] = useState(() => {
    if (Array.isArray(initialMeta?.panels)) {
      return initialMeta.panels.map((p, idx) => ({
        id: p.id || `story-${idx}`,
        caption: p.caption || '',
        image: (DEMO_PANELS.find(item => item.id === p.id) ?? DEMO_PANELS[idx % DEMO_PANELS.length]).image,
        hasCustomImage: Boolean(p.hasCustomImage)
      }));
    }
    return DEMO_PANELS;
  });
  const [channelIntroImage, setChannelIntroImage] = useState(null);
  const [channelIntroMode, setChannelIntroMode] = useState(initialMeta?.channelIntroMode ?? 'image'); // 'image' | 'text'
  const [channelIntroTitle, setChannelIntroTitle] = useState(initialMeta?.channelIntroTitle ?? 'SpeedyFlip');
  const [channelIntroSubtitle, setChannelIntroSubtitle] = useState(initialMeta?.channelIntroSubtitle ?? 'Flip Fast. Feel Every Story.');
  const [channelIntroTextColor, setChannelIntroTextColor] = useState(initialMeta?.channelIntroTextColor ?? '#ffffff');
  const [channelIntroBgColor, setChannelIntroBgColor] = useState(initialMeta?.channelIntroBgColor ?? '#0f172a');
  const [channelIntroUsePaperBg, setChannelIntroUsePaperBg] = useState(initialMeta?.channelIntroUsePaperBg ?? false);
  const [channelIntroTitleSize, setChannelIntroTitleSize] = useState(initialMeta?.channelIntroTitleSize ?? 26);
  const [channelIntroSubtitleSize, setChannelIntroSubtitleSize] = useState(initialMeta?.channelIntroSubtitleSize ?? 13);
  const [channelIntroTitleWeight, setChannelIntroTitleWeight] = useState(initialMeta?.channelIntroTitleWeight ?? '900');
  const [channelIntroAlign, setChannelIntroAlign] = useState(initialMeta?.channelIntroAlign ?? 'center'); // 'top' | 'center' | 'bottom'
  const [channelIntroGap, setChannelIntroGap] = useState(initialMeta?.channelIntroGap ?? 8);
  const [channelIntroTemplate, setChannelIntroTemplate] = useState(initialMeta?.channelIntroTemplate ?? 'gradient'); // 'minimal' | 'gradient' | 'comic'
  const [channelIntroTransform, setChannelIntroTransform] = useState(initialMeta?.channelIntroTransform ?? 'none'); // 'none' | 'uppercase' | 'lowercase' | 'capitalize'
  const [isChannelIntroExpanded, setIsChannelIntroExpanded] = useState(false);
  const channelIntroCardRef = useRef(null);

  // Visual & Playback Settings
  const [paperTheme, setPaperTheme] = useState(initialMeta?.paperTheme ?? 'cream');
  const [panelAspect, setPanelAspect] = useState(initialMeta?.panelAspect ?? '1/1');
  const [showCaptions, setShowCaptions] = useState(initialMeta?.showCaptions ?? false);
  const [captionStyle, setCaptionStyle] = useState(initialMeta?.captionStyle ?? 'glass'); // 'glass' | 'solid' | 'outline' | 'comic'
  const [captionPosition, setCaptionPosition] = useState(initialMeta?.captionPosition ?? 'bottom'); // 'bottom' | 'top'
  const [captionBgColor, setCaptionBgColor] = useState(initialMeta?.captionBgColor ?? '#0f172a');
  const [captionBgOpacity, setCaptionBgOpacity] = useState(initialMeta?.captionBgOpacity ?? 0.78);
  const [captionTextColor, setCaptionTextColor] = useState(initialMeta?.captionTextColor ?? '#ffffff');
  const [captionFontSize, setCaptionFontSize] = useState(initialMeta?.captionFontSize ?? 12);
  const [captionRadius, setCaptionRadius] = useState(initialMeta?.captionRadius ?? 12);
  const [captionOffsetPx, setCaptionOffsetPx] = useState(initialMeta?.captionOffsetPx ?? 10);
  const [showPaperBg, setShowPaperBg] = useState(initialMeta?.showPaperBg ?? true);
  const [showFoldCrease, setShowFoldCrease] = useState(initialMeta?.showFoldCrease ?? false);
  const [endingEffect, setEndingEffect] = useState(initialMeta?.endingEffect ?? false);
  const [endingMotion, setEndingMotion] = useState(initialMeta?.endingMotion ?? 'pop'); // 'none' | 'pop' | 'pulse' | 'wiggle' | 'heartbeat' | 'float' | 'jello'
  const [endingMotionSpeed, setEndingMotionSpeed] = useState(initialMeta?.endingMotionSpeed ?? 1.2);
  const [endingMotionIntensity, setEndingMotionIntensity] = useState(initialMeta?.endingMotionIntensity ?? 1.0);
  const [endingOverlay, setEndingOverlay] = useState(initialMeta?.endingOverlay ?? 'confetti'); // 'none' | 'confetti' | 'shine' | 'glow' | 'rainbow' | 'ripple' | 'hearts'
  const [endingOverlaySpeed, setEndingOverlaySpeed] = useState(initialMeta?.endingOverlaySpeed ?? 1.4);
  const [endingOverlayScale, setEndingOverlayScale] = useState(initialMeta?.endingOverlayScale ?? 1.0);
  const [enableSound, setEnableSound] = useState(initialMeta?.enableSound ?? true);
  const [sfxEnabledMap, setSfxEnabledMap] = useState(
    initialMeta?.sfxEnabledMap ?? {
      foldStart: true,
      foldMatch: true,
      paperMove: true,
      mergeComplete: true
    }
  );
  const [paperWidthPct, setPaperWidthPct] = useState(initialMeta?.paperWidthPct ?? 63);
  const [contentMarginTopPx, setContentMarginTopPx] = useState(initialMeta?.contentMarginTopPx ?? 80);
  const [paperRoundedCorners, setPaperRoundedCorners] = useState(initialMeta?.paperRoundedCorners ?? true);
  const [showIntroBlankPanel, setShowIntroBlankPanel] = useState(initialMeta?.showIntroBlankPanel ?? true);
  const [autoPullUpOnFold, setAutoPullUpOnFold] = useState(initialMeta?.autoPullUpOnFold ?? false);
  const [allowMouseDragMove, setAllowMouseDragMove] = useState(initialMeta?.allowMouseDragMove ?? true);
  const [showGapDivider, setShowGapDivider] = useState(initialMeta?.showGapDivider ?? false);
  const [gapDividerText, setGapDividerText] = useState(initialMeta?.gapDividerText ?? '');
  const [gapDividerIcon, setGapDividerIcon] = useState(initialMeta?.gapDividerIcon ?? 'none'); // 'none' | 'youtube' | 'facebook' | 'tiktok' | 'instagram'
  const [gapDividerFontSize, setGapDividerFontSize] = useState(initialMeta?.gapDividerFontSize ?? 11);
  const [gapDividerColor, setGapDividerColor] = useState(initialMeta?.gapDividerColor ?? '#64748b');
  const [gapDividerOpacity, setGapDividerOpacity] = useState(initialMeta?.gapDividerOpacity ?? 0.7);
  const [gapDividerDecor, setGapDividerDecor] = useState(initialMeta?.gapDividerDecor ?? 'dashed'); // 'none' | 'dashed' | 'solid' | 'dots' | 'stars' | 'custom'
  const [gapDividerDecorCustom, setGapDividerDecorCustom] = useState(initialMeta?.gapDividerDecorCustom ?? '✨');
  const [gapDividerDecorRepeat, setGapDividerDecorRepeat] = useState(initialMeta?.gapDividerDecorRepeat ?? false);
  const [panelGapPx, setPanelGapPx] = useState(initialMeta?.panelGapPx ?? 0);
  const [pcStageRotation, setPcStageRotation] = useState(initialMeta?.pcStageRotation ?? -90); // -90 (Quay Dọc 9:16) | 0 (Quay Ngang 16:9)
  const [imageBorderWidth, setImageBorderWidth] = useState(initialMeta?.imageBorderWidth ?? 0);
  const [imageBorderColor, setImageBorderColor] = useState(initialMeta?.imageBorderColor ?? '#0f172a');
  const [imageBorderStyle, setImageBorderStyle] = useState(initialMeta?.imageBorderStyle ?? 'solid');
  const [handSize, setHandSize] = useState(initialMeta?.realHandVersion ? initialMeta.handSize ?? 144 : 144);
  const [handFlipX, setHandFlipX] = useState(initialMeta?.handFlipX ?? false);
  const [handFlipY, setHandFlipY] = useState(initialMeta?.handFlipY ?? false);
  const [handRotation, setHandRotation] = useState(initialMeta?.handRotation ?? 0);
  const [selectedHandPackId, setSelectedHandPackId] = useState(
    initialMeta?.realHandVersion ? initialMeta.selectedHandPackId ?? DEFAULT_HAND_PACK_ID : DEFAULT_HAND_PACK_ID
  );
  const [handGridCols, setHandGridCols] = useState(initialMeta?.handGridCols ?? 3);
  const [customHandSheet, setCustomHandSheet] = useState(null);

  // Active full image index:
  // 0 = Ảnh 1 hiển thị toàn bộ, Ảnh 2..N chỉ hiển thị Nửa Dưới
  // 1 = Ảnh 1 gấp ẩn đi, Nửa Trên Ảnh 2 ghép vào Nửa Dưới Ảnh 2 thành Ảnh 2 đầy đủ; Ảnh 3..N chỉ hiển thị Nửa Dưới
  // ...
  const [activeIndex, setActiveIndex] = useState(() => (initialMeta?.showIntroBlankPanel ?? true ? -1 : 0));
  const [dragProgress, setDragProgress] = useState(0); // 0..1 while dragging top-to-bottom
  const [isDragging, setIsDragging] = useState(false);
  const [topSpacerPx, setTopSpacerPx] = useState(0);
  const [foldPullHeight, setFoldPullHeight] = useState(0);

  // UI Navigation
  const [activeSection, setActiveSection] = useState('panels'); // panels | style
  const [mobileTab, setMobileTab] = useState('stage'); // stage | panels | settings
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [draggedPanelIdx, setDraggedPanelIdx] = useState(null);
  const [dragOverPanelIdx, setDragOverPanelIdx] = useState(null);

  const dragStartY = useRef(null);
  const dragModeRef = useRef(null); // 'fold_down' | 'pull_up'
  const startSpacerRef = useRef(0);
  const isDraggingRef = useRef(false);
  const stageWrapperRef = useRef(null);
  const stageBoxRef = useRef(null);
  const [stageScale, setStageScale] = useState(0.95);
  const [isPortraitStage, setIsPortraitStage] = useState(false);
  const [activeDragMode, setActiveDragMode] = useState(null); // 'fold_down' | 'pull_up' | null
  const [dragPointerPos, setDragPointerPos] = useState(null); // { x, y } chỉ hiện bàn tay/ngón tay khi đang giữ & kéo
  const rotateImagesUpright = !isPortraitStage && pcStageRotation === 0;

  // Tự động tính toán scale & chiều xoay giống Soi Đèn Pin (PC/Ngang: -90deg | Mobile dọc khi Khởi chạy: 0deg)
  useEffect(() => {
    const updateScale = () => {
      if (!stageWrapperRef.current) return;
      const rect = stageWrapperRef.current.getBoundingClientRect();
      const pad = is916Mode ? 0 : (rect.width < 640 ? 12 : 32);
      const rawW = is916Mode ? (window.visualViewport?.width || window.innerWidth || rect.width) : rect.width;
      const rawH = is916Mode ? (window.visualViewport?.height || window.innerHeight || rect.height) : rect.height;
      const mobileTopOffset = is916Mode && rawW < 768 ? 28 : 0;
      const availW = Math.max(100, rawW - pad);
      const availH = Math.max(100, rawH - pad - mobileTopOffset);

      const portraitMode = is916Mode && availH > availW;
      setIsPortraitStage(portraitMode);

      const baseW = portraitMode ? 540 : 960;
      const baseH = portraitMode ? 960 : 540;
      setStageScale(Math.min(availW / baseW, availH / baseH));
    };

    updateScale();
    const timer1 = setTimeout(updateScale, 60);
    const timer2 = setTimeout(updateScale, 320);
    window.addEventListener('resize', updateScale);
    window.visualViewport?.addEventListener('resize', updateScale);
    const ro = new ResizeObserver(updateScale);
    if (stageWrapperRef.current) {
      ro.observe(stageWrapperRef.current);
    }
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      window.removeEventListener('resize', updateScale);
      window.visualViewport?.removeEventListener('resize', updateScale);
      ro.disconnect();
    };
  }, [is916Mode, mobileTab]);
  const dragProgressRef = useRef(0);
  const activeTopHalfRef = useRef(null);
  const paperBodyRef = useRef(null);
  const activeCaptionRef = useRef(null);
  const tweenRafRef = useRef(null);
  const bulkInputRef = useRef(null);
  const addPanelInputRef = useRef(null);

  // Auto-collapse Channel Intro settings card when clicking outside
  useEffect(() => {
    if (!isChannelIntroExpanded) return;
    const handleClickOutside = (e) => {
      if (channelIntroCardRef.current && !channelIntroCardRef.current.contains(e.target)) {
        setIsChannelIntroExpanded(false);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, [isChannelIntroExpanded]);

  // Preload hand sprite sheets so pack & state transitions have zero flicker
  useEffect(() => {
    HAND_PACKS.forEach((pack) => {
      const img = new Image();
      img.src = pack.url;
    });
  }, []);

  // Hydrate custom 3-in-1 hand sprite sheet & channel intro image from IndexedDB
  useEffect(() => {
    let cancelled = false;
    const hydrateHands = async () => {
      const [savedSheet, savedIntro] = await Promise.all([
        loadLocalImage('story_hand_sheet'),
        loadLocalImage('story_channel_intro')
      ]);
      if (!cancelled) {
        setCustomHandSheet(savedSheet || null);
        setChannelIntroImage(savedIntro || null);
        setIntroReady(true);
      }
    };
    hydrateHands();
    return () => {
      cancelled = true;
    };
  }, []);

  const displayPanels =
    channelIntroMode === 'text'
      ? [{ id: 'channel-intro', caption: '', isChannelIntro: true, isChannelIntroText: true }, ...panels]
      : channelIntroMode === 'image' && channelIntroImage
        ? [{ id: 'channel-intro', caption: '', image: channelIntroImage, isChannelIntro: true, isChannelIntroText: false }, ...panels]
        : panels;

  const introCount = displayPanels.length - panels.length;
  const minActiveIndex = showIntroBlankPanel ? -1 : 0;
  const safeActiveIndex =
    displayPanels.length === 0 ? minActiveIndex : Math.max(minActiveIndex, Math.min(activeIndex, displayPanels.length - 1));
  const isAtEnd = displayPanels.length === 0 || safeActiveIndex >= displayPanels.length - 1;
  const activePhoto = safeActiveIndex - introCount;
  const currentLabel = safeActiveIndex < 0 ? 'Bìa trắng' : activePhoto < 0 ? 'Giới thiệu'
    : panels.length ? 'Ảnh ' + (activePhoto + 1) + '/' + panels.length : '0/0';
  const activeSceneId = safeActiveIndex < 0 ? 'blank' : displayPanels[safeActiveIndex]?.id;
  const foldDuration = (movie.scenes[activeSceneId]?.turn ?? 0.42) * 1000;

  // Compute exact half aspect ratio (e.g. 4/3 -> 8/3) so Top + Bottom halves merge seamlessly!
  const [aw, ah] = panelAspect.split('/').map(Number);
  const halfAspect = `${(aw || 4) * 2}/${ah || 3}`;

  // Hydrate custom images from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      if (!Array.isArray(initialMeta?.panels) || initialMeta.panels.length === 0) return;
      const hydrated = await Promise.all(
        initialMeta.panels.map(async (p, idx) => {
          if (p.hasCustomImage) {
            const img = await loadLocalImage(`${STORAGE_IMG_PREFIX}${p.id}`);
            if (img) return { id: p.id, caption: p.caption || '', image: img, hasCustomImage: true };
          }
          return {
            id: p.id,
            caption: p.caption || '',
            image: (DEMO_PANELS.find(item => item.id === p.id) ?? DEMO_PANELS[idx % DEMO_PANELS.length]).image,
            hasCustomImage: false
          };
        })
      );
      if (!cancelled) setPanels(hydrated);
    };
    hydrate().finally(() => { if (!cancelled) setImagesReady(true); });
    return () => {
      cancelled = true;
    };
  }, [initialMeta]);

  // A scene follows its image ID through reordering. Retire audio only after the new list is saved.
  useEffect(() => {
    let disposed = false;
    const keep = new Set(['blank', 'channel-intro', ...panels.map(panel => panel.id)]);
    const scenes = Object.fromEntries(Object.entries(movie.scenes).filter(([id]) => keep.has(id)));
    const persist = async () => {
      for (const scene of Object.values(movie.scenes)) {
        if (scene.clip?.key?.startsWith('fold-audio-')) clipKeys.current.add(scene.clip.key);
      }
      const payload = {
        movie: { ...movie, scenes },
        paperTheme,
        panelAspect,
        showCaptions,
        captionStyle,
        captionPosition,
        captionBgColor,
        captionBgOpacity,
        captionTextColor,
        captionFontSize,
        captionRadius,
        captionOffsetPx,
        showPaperBg,
        showFoldCrease,
        endingEffect,
        endingMotion,
        endingMotionSpeed,
        endingMotionIntensity,
        endingOverlay,
        endingOverlaySpeed,
        endingOverlayScale,
        enableSound,
        sfxEnabledMap,
        paperWidthPct,
        contentMarginTopPx,
        paperRoundedCorners,
        showIntroBlankPanel,
        autoPullUpOnFold,
        allowMouseDragMove,
        showGapDivider,
        gapDividerText,
        gapDividerIcon,
        gapDividerFontSize,
        gapDividerColor,
        gapDividerOpacity,
        gapDividerDecor,
        gapDividerDecorCustom,
        gapDividerDecorRepeat,
        panelGapPx,
        pcStageRotation,
        imageBorderWidth,
        imageBorderColor,
        imageBorderStyle,
        realHandVersion: 1,
        handSize,
        handFlipX,
        handFlipY,
        handRotation,
        selectedHandPackId,
        handGridCols,
        channelIntroMode,
        channelIntroTitle,
        channelIntroSubtitle,
        channelIntroTextColor,
        channelIntroBgColor,
        channelIntroUsePaperBg,
        channelIntroTitleSize,
        channelIntroSubtitleSize,
        channelIntroTitleWeight,
        channelIntroAlign,
        channelIntroGap,
        channelIntroTemplate,
        channelIntroTransform,
        panels: panels.map((p) => ({
          id: p.id,
          caption: p.caption,
          hasCustomImage: Boolean(p.hasCustomImage)
        }))
      };
      setUserStorageItem(STORAGE_META_KEY, JSON.stringify(payload));
      const retained = new Set(Object.values(scenes).map(scene => scene.clip?.key));
      const retired = [...clipKeys.current].filter(key => !retained.has(key));
      await Promise.all(retired.map(async key => {
        if (await removeLocalImage(key)) clipKeys.current.delete(key);
      }));
    };
    persist().then(() => {
      if (disposed) return;
      setSaveFailed(false);
      if (Object.keys(scenes).length !== Object.keys(movie.scenes).length) {
        setMovie(current => current === movie ? { ...movie, scenes } : current);
      }
    }).catch(() => { if (!disposed) setSaveFailed(true); });
    return () => { disposed = true; };
  }, [
    movie,
    paperTheme, panelAspect, showCaptions, captionStyle, captionPosition, captionBgColor, captionBgOpacity, captionTextColor, captionFontSize, captionRadius, captionOffsetPx, showPaperBg, showFoldCrease,
    endingEffect, endingMotion, endingMotionSpeed, endingMotionIntensity,
    endingOverlay, endingOverlaySpeed, endingOverlayScale, enableSound, sfxEnabledMap,
    paperWidthPct, contentMarginTopPx, paperRoundedCorners, showIntroBlankPanel, autoPullUpOnFold, allowMouseDragMove, showGapDivider, gapDividerText, gapDividerIcon, gapDividerFontSize, gapDividerColor, gapDividerOpacity, gapDividerDecor, gapDividerDecorCustom, gapDividerDecorRepeat, panelGapPx, pcStageRotation,
    imageBorderWidth, imageBorderColor, imageBorderStyle,
    handSize, handFlipX, handFlipY, handRotation, selectedHandPackId, handGridCols,
    channelIntroMode, channelIntroTitle, channelIntroSubtitle, channelIntroTextColor, channelIntroBgColor, channelIntroUsePaperBg, channelIntroTitleSize, channelIntroSubtitleSize, channelIntroTitleWeight, channelIntroAlign, channelIntroGap, channelIntroTemplate, channelIntroTransform, panels
  ]);

  const commitFoldNext = useCallback(() => {
    const topH = activeTopHalfRef.current?.offsetHeight || 0;
    const capH = activeCaptionRef.current?.offsetHeight ? activeCaptionRef.current.offsetHeight + 6 : 0;
    const deltaPx = topH + capH;

    if (!autoPullUpOnFold && deltaPx > 0) {
      setTopSpacerPx((prev) => prev + deltaPx);
    }

    setActiveIndex((prev) => {
      if (prev >= displayPanels.length - 1) {
        return prev;
      }
      const next = prev + 1;
      if (enableSound) {
        if (next === displayPanels.length - 1 && sfxEnabledMap.mergeComplete) {
          playMergeCompleteSfx();
        } else if (sfxEnabledMap.foldMatch) {
          playPaperFoldSfx();
        }
      }
      return next;
    });
  }, [displayPanels.length, autoPullUpOnFold, enableSound, sfxEnabledMap]);

  const animateFoldFrom = useCallback(
    (startProgress) => {
      if (safeActiveIndex >= displayPanels.length - 1) return;
      if (tweenRafRef.current) cancelAnimationFrame(tweenRafRef.current);
      if (autoPullUpOnFold) {
        const topH = activeTopHalfRef.current?.offsetHeight || 0;
        const capH = activeCaptionRef.current?.offsetHeight ? activeCaptionRef.current.offsetHeight + 6 : 0;
        setFoldPullHeight(topH + capH);
      }

      const duration = Math.max(120, (1 - startProgress) * foldDuration);
      const startTime = performance.now();

      const step = (now) => {
        const t = Math.min(1, (now - startTime) / duration);
        // Smooth easeOutCubic
        const eased = 1 - Math.pow(1 - t, 3);
        const current = startProgress + (1 - startProgress) * eased;
        setDragProgress(current);

        if (t < 1) {
          tweenRafRef.current = requestAnimationFrame(step);
        } else {
          tweenRafRef.current = null;
          setDragProgress(0);
          commitFoldNext();
        }
      };

      tweenRafRef.current = requestAnimationFrame(step);
    },
    [safeActiveIndex, displayPanels.length, autoPullUpOnFold, commitFoldNext, foldDuration]
  );

  useEffect(() => {
    return () => {
      if (tweenRafRef.current) cancelAnimationFrame(tweenRafRef.current);
    };
  }, []);

  const handleFoldNext = useCallback(() => {
    if (isAtEnd || tweenRafRef.current || isDraggingRef.current) return;
    if (enableSound && sfxEnabledMap.foldStart) playPaperFoldStartSfx();
    animateFoldFrom(0);
  }, [isAtEnd, enableSound, sfxEnabledMap.foldStart, animateFoldFrom]);

  const cancelFold = useCallback(() => {
    if (tweenRafRef.current) cancelAnimationFrame(tweenRafRef.current);
    tweenRafRef.current = null;
    isDraggingRef.current = false;
    dragModeRef.current = null;
    dragProgressRef.current = 0;
    setActiveDragMode(null);
    setIsDragging(false);
    setDragProgress(0);
  }, []);

  const handleUnfoldPrev = useCallback(() => {
    cancelFold();
    setTopSpacerPx(0);
    setActiveIndex((prev) => {
      if (prev <= minActiveIndex) return minActiveIndex;
      if (enableSound && sfxEnabledMap.paperMove) playPaperUnfoldSfx();
      return prev - 1;
    });
  }, [minActiveIndex, enableSound, sfxEnabledMap.paperMove, cancelFold]);

  const handleReset = useCallback(() => {
    cancelFold();
    setTopSpacerPx(0);
    setActiveIndex(minActiveIndex);
    if (enableSound && sfxEnabledMap.paperMove) playPaperUnfoldSfx();
  }, [minActiveIndex, enableSound, sfxEnabledMap.paperMove, cancelFold]);

  // Keyboard shortcuts for PC
  useEffect(() => {
    if (movieOpen) return;
    const onKeyDown = (e) => {
      if (e.target.matches('input,textarea,select,[contenteditable=true]')) return;
      if (e.key === 'Escape') {
        setIs916Mode(false);
      } else if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        handleFoldNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleUnfoldPrev();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFoldNext, handleUnfoldPrev, handleReset, setIs916Mode, movieOpen]);

  // Image CRUD handlers
  const handleUploadChannelIntro = async (file) => {
    if (!file) return;
    const dataUrl = await saveLocalImage('story_channel_intro', file);
    setChannelIntroImage(dataUrl);
    setActiveIndex(0);
    setTopSpacerPx(0);
  };

  const handleClearChannelIntro = async () => {
    await removeLocalImage('story_channel_intro');
    setChannelIntroImage(null);
    setActiveIndex(0);
    setTopSpacerPx(0);
  };

  const handleReplaceImage = async (panelId, file) => {
    if (!file) return;
    const dataUrl = await saveLocalImage(`${STORAGE_IMG_PREFIX}${panelId}`, file);
    setPanels((prev) =>
      prev.map((p) => (p.id === panelId ? { ...p, image: dataUrl, hasCustomImage: true } : p))
    );
  };

  const handleBulkUpload = async (files) => {
    if (!files || files.length === 0) return;
    const newItems = await Promise.all(
      Array.from(files).map(async (file, i) => {
        const id = `story-${Date.now()}-${i}`;
        const dataUrl = await saveLocalImage(`${STORAGE_IMG_PREFIX}${id}`, file);
        return { id, caption: '', image: dataUrl, hasCustomImage: true };
      })
    );
    setPanels(newItems);
    setActiveIndex(minActiveIndex);
    setTopSpacerPx(0);
  };

  const handleAppendImages = async (files, insertAtIdx = null) => {
    const imageFiles = Array.from(files || []).filter((f) => f.type?.startsWith('image/'));
    if (imageFiles.length === 0) return;
    const newItems = await Promise.all(
      imageFiles.map(async (file, i) => {
        const id = `story-${crypto.randomUUID()}-${i}`;
        const dataUrl = await saveLocalImage(`${STORAGE_IMG_PREFIX}${id}`, file);
        return { id, caption: '', image: dataUrl, hasCustomImage: true };
      })
    );
    setPanels((prev) => {
      if (insertAtIdx === null || insertAtIdx < 0 || insertAtIdx >= prev.length) {
        return [...prev, ...newItems];
      }
      const next = [...prev];
      next.splice(insertAtIdx, 0, ...newItems);
      return next;
    });
  };

  const handleDeletePanel = async (id) => {
    await removeLocalImage(`${STORAGE_IMG_PREFIX}${id}`);
    setPanels((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (next.length === 0) {
        setActiveIndex(minActiveIndex);
        setTopSpacerPx(0);
      } else {
        setActiveIndex((curr) => Math.min(curr, next.length + introCount - 1));
      }
      return next;
    });
  };

  const handleClearAllPanels = async () => {
    await Promise.all(panels.map((p) => removeLocalImage(`${STORAGE_IMG_PREFIX}${p.id}`)));
    setPanels([]);
    setActiveIndex(minActiveIndex);
    setTopSpacerPx(0);
  };

  const handleReversePanels = () => {
    if (panels.length < 2) return;
    setPanels((prev) => [...prev].reverse());
    setActiveIndex(minActiveIndex);
    setTopSpacerPx(0);
  };

  const handleMovePanel = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= panels.length) return;
    setPanels((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const handleRestoreDemo = async () => {
    for (const p of panels) {
      await removeLocalImage(`${STORAGE_IMG_PREFIX}${p.id}`);
    }
    setPanels(DEMO_PANELS);
    setActiveIndex(minActiveIndex);
    setTopSpacerPx(0);
  };

  const handFrame = !isDragging ? 0 : activeDragMode === 'fold_down' ? 2 : activeDragMode === 'pull_up' ? 1 : 0;
  const realistic = selectedHandPackId === DEFAULT_HAND_PACK_ID;
  const [fingerX, fingerY] = realistic ? REAL_HAND_ANCHORS[handFrame] : [0.5, 0.45];
  const anchorX = 100 * (handFlipX ? 1 - fingerX : fingerX);
  const anchorY = 100 * (handFlipY ? 1 - fingerY : fingerY);
  const activeHandSheetUrl =
    (selectedHandPackId === 'custom' && customHandSheet) ||
    HAND_PACKS.find((p) => p.id === selectedHandPackId)?.url ||
    HAND_PACKS[0]?.url ||
    '';

  const handleUploadCustomHandSheet = async (file) => {
    if (!file) return;
    const dataUrl = await saveLocalImage('story_hand_sheet', file);
    setCustomHandSheet(dataUrl);
    setSelectedHandPackId('custom');
  };

  const handleClearCustomHandSheet = async () => {
    await removeLocalImage('story_hand_sheet');
    setCustomHandSheet(null);
    if (selectedHandPackId === 'custom') {
      setSelectedHandPackId(DEFAULT_HAND_PACK_ID);
    }
  };

  const handleResetHandSettings = async () => {
    await removeLocalImage('story_hand_sheet');
    setCustomHandSheet(null);
    setSelectedHandPackId(DEFAULT_HAND_PACK_ID);
    setHandSize(144);
    setHandFlipX(false);
    setHandFlipY(false);
    setHandRotation(0);
  };

  const updatePcPointerPos = (e) => {
    if (e.pointerType === 'mouse' && stageBoxRef.current) {
      const rect = stageBoxRef.current.getBoundingClientRect();
      setDragPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    } else if (e.pointerType !== 'mouse') {
      setDragPointerPos(null);
    }
  };

  const handlePointerEnter = (e) => {
    updatePcPointerPos(e);
  };

  const handlePointerLeave = (e) => {
    if (!isDraggingRef.current && e.pointerType === 'mouse') {
      setDragPointerPos(null);
    }
  };

  // Pointer drag:
  // Phân chia vùng kéo rõ ràng:
  // - Điểm bắt đầu ở nửa trên ảnh hiện tại (activeTopHalfRef) -> Kéo để gập (fold_down)
  // - Điểm bắt đầu ở nửa dưới ảnh hiện tại (hoặc vùng bên dưới) -> Kéo để di chuyển dải giấy (pull_up)
  const handlePointerDown = (e) => {
    if (tweenRafRef.current) {
      cancelAnimationFrame(tweenRafRef.current);
      tweenRafRef.current = null;
    }
    dragStartY.current = isPortraitStage ? e.clientY : e.clientX;
    startSpacerRef.current = topSpacerPx;
    const startedOnTopHalf = Boolean(activeTopHalfRef.current && activeTopHalfRef.current.contains(e.target));
    const startedOnPaper = Boolean(paperBodyRef.current && paperBodyRef.current.contains(e.target));
    const nextMode = startedOnTopHalf && !isAtEnd ? 'fold_down' : 'pull_up';
    if (nextMode === 'pull_up' && !allowMouseDragMove) {
      return;
    }
    if (nextMode === 'fold_down' && autoPullUpOnFold) {
      const topH = activeTopHalfRef.current?.offsetHeight || 0;
      const capH = activeCaptionRef.current?.offsetHeight ? activeCaptionRef.current.offsetHeight + 6 : 0;
      setFoldPullHeight(topH + capH);
    }
    if (enableSound) {
      if (nextMode === 'fold_down') {
        if (sfxEnabledMap.foldStart) playPaperFoldStartSfx();
      } else {
        if (startedOnPaper && sfxEnabledMap.paperMove) playPaperUnfoldSfx();
      }
    }
    dragModeRef.current = nextMode;
    setActiveDragMode(nextMode);
    isDraggingRef.current = true;
    dragProgressRef.current = 0;
    setIsDragging(true);
    setDragProgress(0);
    if (e.pointerType === 'mouse' && stageBoxRef.current) {
      const rect = stageBoxRef.current.getBoundingClientRect();
      setDragPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    } else {
      setDragPointerPos(null);
    }
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  };

  const handlePointerMove = (e) => {
    updatePcPointerPos(e);
    if (!isDraggingRef.current || dragStartY.current === null) return;
    const rawDelta = (isPortraitStage ? e.clientY : e.clientX) - dragStartY.current;
    const deltaY = rawDelta / Math.max(0.25, stageScale);

    if (dragModeRef.current === 'fold_down') {
      // Top edge travels 2 * TopHalf height from 0deg to -180deg, so matching that gives 1:1 finger tracking
      const foldDistance = Math.max(240, (activeTopHalfRef.current?.offsetHeight || 160) * 2);
      const p = Math.max(0, Math.min(1, deltaY / foldDistance));
      dragProgressRef.current = p;
      setDragProgress(p);
    } else if (dragModeRef.current === 'pull_up') {
      const nextSpacer = Math.max(0, Math.round(startSpacerRef.current + deltaY));
      setTopSpacerPx(nextSpacer);
    }
  };

  const handlePointerEnd = (e) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    if (e?.pointerType === 'mouse' && stageBoxRef.current) {
      const rect = stageBoxRef.current.getBoundingClientRect();
      setDragPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    } else {
      setDragPointerPos(null);
    }
    dragStartY.current = null;

    const mode = dragModeRef.current;
    dragModeRef.current = null;
    setActiveDragMode(null);

    if (mode === 'fold_down') {
      const finalP = dragProgressRef.current;
      dragProgressRef.current = 0;
      if (finalP >= 0.4) {
        animateFoldFrom(finalP);
      } else {
        if (finalP > 0.12 && enableSound && sfxEnabledMap.paperMove) {
          playPaperUnfoldSfx();
        }
        setDragProgress(0);
      }
    } else {
      dragProgressRef.current = 0;
      setDragProgress(0);
    }
  };

  const theme = PAPER_THEMES[paperTheme] || PAPER_THEMES.white;

  const openMovie = () => {
    cancelFold();
    setDragPointerPos(null);
    setMovieOpen(true);
  };

  const movieButton = (
    <button type="button" onClick={openMovie} disabled={!imagesReady || !introReady || !panels.length}
      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-300 hover:bg-emerald-200 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-40">
      <Film size={16} /> Dựng Shorts &amp; xuất MP4
    </button>
  );

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-slate-950 text-slate-100 overflow-hidden select-none" inert={movieOpen}>
      {movieOpen && createPortal(
        <StoryMovieStudio
          panels={[
            ...(showIntroBlankPanel ? [{ id: 'blank', isBlank: true }] : []),
            ...displayPanels.map((panel, i) => ({ ...panel, number: i + 1 - introCount })),
          ]}
          preferences={movie}
          onChange={setMovie}
          onClose={() => setMovieOpen(false)}
          saveFailed={saveFailed}
          audio={{
            context: getAudioCtx,
            load: loadTrimmedSfx,
            enabled: enableSound,
            enabledMap: sfxEnabledMap,
            sounds: {
              foldStart: sfxPaperFoldUrl, foldMatch: sfxFoldMatchUrl,
              paperMove: sfxPaperMoveUrl, mergeComplete: sfxMergeCompleteUrl,
            },
          }}
          style={{
            theme, width: paperWidthPct, aspect: aw / ah, margin: contentMarginTopPx,
            paper: showPaperBg, crease: showFoldCrease, round: paperRoundedCorners, gap: panelGapPx,
            borderWidth: imageBorderWidth, borderColor: imageBorderColor, borderStyle: imageBorderStyle,
            hand: { src: activeHandSheetUrl, size: handSize, flipX: handFlipX, flipY: handFlipY, rotation: handRotation,
              anchors: realistic ? REAL_HAND_ANCHORS : undefined },
            intro: {
              title: channelIntroTitle, subtitle: channelIntroSubtitle, color: channelIntroTextColor,
              bg: channelIntroBgColor, paper: channelIntroUsePaperBg, template: channelIntroTemplate,
              align: channelIntroAlign, size: channelIntroTitleSize, subSize: channelIntroSubtitleSize,
              gap: channelIntroGap, weight: channelIntroTitleWeight, transform: channelIntroTransform,
            },
            caption: {
              show: showCaptions, position: captionPosition, offset: captionOffsetPx, type: captionStyle,
              bg: captionBgColor, color: captionTextColor, opacity: captionBgOpacity, size: captionFontSize, radius: captionRadius,
            },
            divider: {
              show: showGapDivider, text: gapDividerText, size: gapDividerFontSize, color: gapDividerColor, opacity: gapDividerOpacity,
              icon: gapDividerIcon, decor: gapDividerDecor, custom: gapDividerDecorCustom, repeat: gapDividerDecorRepeat,
            },
            ending: endingEffect && {
              motion: endingMotion, speed: endingMotionSpeed, intensity: endingMotionIntensity,
              overlay: endingOverlay, period: endingOverlaySpeed, scale: endingOverlayScale,
            },
          }}
        />, document.body)}
      {/* MOBILE TOP TAB BAR */}
      {!is916Mode && (
        <div className="md:hidden flex items-center bg-slate-900 border-b border-slate-800 px-2 py-1.5 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('stage')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${mobileTab === 'stage'
                ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow'
                : 'bg-slate-800 text-slate-300'
              }`}
          >
            <BookOpen size={14} /> Sân Khấu
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('panels')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${mobileTab === 'panels'
                ? 'bg-sky-600 text-white shadow'
                : 'bg-slate-800 text-slate-300'
              }`}
          >
            <Layers size={14} /> Ảnh ({panels.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('settings')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${mobileTab === 'settings'
                ? 'bg-purple-600 text-white shadow'
                : 'bg-slate-800 text-slate-300'
              }`}
          >
            <Sliders size={14} /> Tùy Chỉnh
          </button>
        </div>
      )}

      {!is916Mode && mobileTab === 'stage' && <div className="md:hidden px-2 pt-1">{movieButton}</div>}
      {/* LEFT SIDEBAR */}
      {!is916Mode && (
        <aside
          className={`${mobileTab === 'stage' ? 'hidden md:flex' : 'flex'
            } w-full md:w-[370px] lg:w-[400px] bg-slate-900/95 border-r border-slate-800 flex-col h-full overflow-y-auto p-3.5 sm:p-4 gap-3.5 shrink-0`}
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-slate-800/70 border border-slate-700/80 rounded-2xl p-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white shadow">
                <BookOpen size={18} />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white leading-tight">Gấp Giấy Ghép Ảnh</h2>
                <p className="text-[11px] text-slate-400">Gấp ẩn ảnh trên, ghép nửa ảnh dưới</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEnableSound((v) => !v)}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${enableSound
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              title={enableSound ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {enableSound ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>

          {/* Playback Controls */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300">
                Đang hiện đầy đủ:{' '}
                <span className="text-amber-300">
                  {currentLabel}
                </span>
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 bg-slate-700/70 hover:bg-slate-700 px-2 py-1 rounded-lg cursor-pointer"
              >
                <RotateCcw size={12} /> Về Ảnh 1 (R)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleUnfoldPrev}
                disabled={safeActiveIndex <= minActiveIndex}
                className="py-2.5 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer border border-slate-700"
              >
                <ChevronLeft size={15} /> Lùi Lại
              </button>
              <button
                type="button"
                onClick={handleFoldNext}
                disabled={isAtEnd}
                className="py-2.5 px-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 disabled:opacity-45 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer shadow-lg shadow-amber-500/20"
              >
                Gấp Tiếp <ChevronRight size={15} />
              </button>
            </div>
            {movieButton}
            {saveFailed && <p role="alert" className="text-amber-300 text-xs">Bộ nhớ trình duyệt đầy. Cài đặt chưa được lưu.</p>}
          </div>

          {/* PC ONLY: Zoom / Size Control outside Sections 1, 2, 3 */}
          <div className="hidden md:flex flex-col gap-2 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300">
                Phóng to / Thu nhỏ: <span className="text-amber-300 tabular-nums">{paperWidthPct}%</span>
              </span>
              <button
                type="button"
                onClick={() => setPcStageRotation((r) => (r === -90 ? 0 : -90))}
                className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-700/80 hover:bg-slate-700 text-[11px] font-bold text-sky-300 cursor-pointer border border-slate-600/80"
                title="Đổi chiều xoay nội dung trên PC (Quay Dọc -90° / Quay Ngang 0°)"
              >
                {pcStageRotation === 0 ? '🖥️ Ngang' : '📱 Dọc'}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaperWidthPct((v) => Math.max(40, v - 4))}
                className="w-6 h-6 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0 border border-slate-600"
                title="Thu nhỏ"
              >
                -
              </button>
              <input
                type="range"
                min="40"
                max="100"
                value={paperWidthPct}
                onChange={(e) => setPaperWidthPct(Number(e.target.value))}
                className="flex-1 accent-amber-400 cursor-pointer h-1.5"
                title="Điều chỉnh kích thước phần gấp giấy"
              />
              <button
                type="button"
                onClick={() => setPaperWidthPct((v) => Math.min(100, v + 4))}
                className="w-6 h-6 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0 border border-slate-600"
                title="Phóng to"
              >
                +
              </button>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-700/60">
              <span className="font-bold text-slate-300">
                Margin top nội dung: <span className="text-sky-300 tabular-nums">{contentMarginTopPx}px</span>
              </span>
              <button
                type="button"
                onClick={() => setContentMarginTopPx(80)}
                className="px-2 py-0.5 rounded-lg bg-slate-700/80 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer border border-slate-600/80"
                title="Đặt lại về mặc định 80px"
              >
                Mặc định
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setContentMarginTopPx((v) => Math.max(0, v - 8))}
                className="w-6 h-6 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0 border border-slate-600"
                title="Giảm margin top"
              >
                -
              </button>
              <input
                type="range"
                min="0"
                max="320"
                step="2"
                value={contentMarginTopPx}
                onChange={(e) => setContentMarginTopPx(Number(e.target.value))}
                className="flex-1 accent-sky-400 cursor-pointer h-1.5"
                title="Kéo chỉnh margin top của phần nội dung"
              />
              <button
                type="button"
                onClick={() => setContentMarginTopPx((v) => Math.min(320, v + 8))}
                className="w-6 h-6 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0 border border-slate-600"
                title="Tăng margin top"
              >
                +
              </button>
            </div>
          </div>

          {/* SECTION 1: STORY IMAGES LIST */}
          <div
            className={`${mobileTab === 'settings' ? 'hidden md:block' : 'block'
              } bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0`}
          >
            <button
              type="button"
              onClick={() => setActiveSection(activeSection === 'panels' ? null : 'panels')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Layers size={15} className="text-sky-400" /> 1. Danh Sách Ảnh ({panels.length})
              </span>
              {activeSection === 'panels' ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {(activeSection === 'panels' || mobileTab === 'panels') && (
              <div
                onDragOver={(e) => {
                  if (e.dataTransfer?.types?.includes('Files')) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    if (!isFileDragOver) setIsFileDragOver(true);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setIsFileDragOver(false);
                    setDragOverPanelIdx(null);
                  }
                }}
                onDrop={(e) => {
                  if (e.dataTransfer?.files?.length) {
                    e.preventDefault();
                    setIsFileDragOver(false);
                    setDragOverPanelIdx(null);
                    handleAppendImages(e.dataTransfer.files);
                  }
                }}
                className={`p-3.5 pt-2 md:pt-0 flex flex-col gap-2.5 transition-colors rounded-b-2xl ${isFileDragOver ? 'bg-amber-500/10 ring-1 ring-inset ring-amber-400/50' : ''
                  }`}
              >
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Ban đầu <b className="text-slate-200">Ảnh #1</b> hiện đầy đủ, các ảnh dưới chỉ lộ <b className="text-slate-200">nửa dưới</b>. Mỗi lần gấp sẽ ẩn ảnh trên và ghép nửa trên của ảnh tiếp theo thành ảnh đầy đủ!
                </p>

                {/* Ô ảnh đặc biệt: Giới thiệu kênh (luôn ở vị trí #1) */}
                <div
                  ref={channelIntroCardRef}
                  className="p-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (channelIntroMode !== 'off') setIsChannelIntroExpanded((v) => !v);
                      }}
                      className="text-[11px] font-bold text-amber-200 truncate flex items-center gap-1 cursor-pointer text-left"
                      title={channelIntroMode !== 'off' ? 'Bấm để mở rộng / thu gọn' : undefined}
                    >
                      <span>Giới thiệu kênh (#1)</span>
                      {channelIntroMode !== 'off' && (
                        isChannelIntroExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />
                      )}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setChannelIntroMode('off');
                          setIsChannelIntroExpanded(false);
                        }}
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          channelIntroMode === 'off'
                            ? 'bg-slate-600/60 border-slate-400 text-white'
                            : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        Tắt
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setChannelIntroMode('image');
                          setIsChannelIntroExpanded(true);
                        }}
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          channelIntroMode === 'image'
                            ? 'bg-amber-500/30 border-amber-400 text-amber-100'
                            : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        🖼️ Ảnh
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setChannelIntroMode('text');
                          setIsChannelIntroExpanded(true);
                        }}
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                          channelIntroMode === 'text'
                            ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                            : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        📝 Văn bản
                      </button>
                    </div>
                  </div>

                  {isChannelIntroExpanded && channelIntroMode === 'image' && (
                    <div className="flex items-center gap-2">
                      <div className="relative w-12 h-10 rounded-lg overflow-hidden bg-slate-900 border border-amber-400/40 shrink-0 flex items-center justify-center">
                        {channelIntroImage ? (
                          <img src={channelIntroImage} alt="Giới thiệu kênh" className="w-full h-full object-cover" />
                        ) : (
                          <Sparkles size={15} className="text-amber-300/70" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <label className="px-2 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 text-[10px] font-semibold text-amber-100 cursor-pointer flex items-center gap-1">
                          <Upload size={10} /> {channelIntroImage ? 'Đổi ảnh' : 'Tải ảnh lên'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              handleUploadChannelIntro(e.target.files?.[0]);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                        {channelIntroImage && (
                          <button
                            type="button"
                            onClick={handleClearChannelIntro}
                            className="p-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 cursor-pointer"
                            title="Xóa ảnh giới thiệu kênh"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {isChannelIntroExpanded && channelIntroMode === 'text' && (
                    <div className="flex flex-col gap-1.5 pt-1 border-t border-amber-400/20">
                      <input
                        type="text"
                        value={channelIntroTitle}
                        onChange={(e) => setChannelIntroTitle(e.target.value)}
                        placeholder="Title (VD: SpeedyFlip)..."
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                      />
                      <input
                        type="text"
                        value={channelIntroSubtitle}
                        onChange={(e) => setChannelIntroSubtitle(e.target.value)}
                        placeholder="Subtitle (VD: Flip Fast. Feel Every Story.)..."
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-amber-400"
                      />
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setChannelIntroUsePaperBg((v) => !v)}
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                            channelIntroUsePaperBg
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                        >
                          📄 Dùng nền giấy: {channelIntroUsePaperBg ? 'Bật' : 'Tắt'}
                        </button>
                        {!channelIntroUsePaperBg && (
                          <div className="flex items-center gap-1 text-[10px] text-slate-300">
                            <span>Nền:</span>
                            <input
                              type="color"
                              value={channelIntroBgColor}
                              onChange={(e) => setChannelIntroBgColor(e.target.value)}
                              className="w-5 h-5 rounded border border-slate-600 bg-transparent cursor-pointer"
                            />
                            {['#0f172a', '#000000', '#ffffff', '#dc2626', '#0284c7'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setChannelIntroBgColor(c)}
                                className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                                  channelIntroBgColor.toLowerCase() === c ? 'border-white ring-1 ring-amber-400' : 'border-white/30'
                                }`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-1 text-[10px] text-slate-300">
                          <span>Chữ:</span>
                          <input
                            type="color"
                            value={channelIntroTextColor}
                            onChange={(e) => setChannelIntroTextColor(e.target.value)}
                            className="w-5 h-5 rounded border border-slate-600 bg-transparent cursor-pointer"
                          />
                          {['#ffffff', '#000000', '#fde047', '#38bdf8'].map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setChannelIntroTextColor(c)}
                              className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                                channelIntroTextColor.toLowerCase() === c ? 'border-white ring-1 ring-amber-400' : 'border-white/30'
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <label className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>Cỡ Title: <b className="text-amber-300">{channelIntroTitleSize}px</b></span>
                          <input
                            type="range"
                            min="14"
                            max="52"
                            value={channelIntroTitleSize}
                            onChange={(e) => setChannelIntroTitleSize(Number(e.target.value))}
                            className="accent-amber-400 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>Cỡ Subtitle: <b className="text-amber-300">{channelIntroSubtitleSize}px</b></span>
                          <input
                            type="range"
                            min="10"
                            max="30"
                            value={channelIntroSubtitleSize}
                            onChange={(e) => setChannelIntroSubtitleSize(Number(e.target.value))}
                            className="accent-amber-400 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>Khoảng cách: <b className="text-sky-300">{channelIntroGap}px</b></span>
                          <input
                            type="range"
                            min="0"
                            max="36"
                            value={channelIntroGap}
                            onChange={(e) => setChannelIntroGap(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer"
                          />
                        </label>
                        <div className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>Độ đậm Title:</span>
                          <div className="grid grid-cols-3 gap-1">
                            {[
                              { id: '500', label: 'Vừa' },
                              { id: '700', label: 'Đậm' },
                              { id: '900', label: 'Cực đậm' }
                            ].map((w) => (
                              <button
                                key={w.id}
                                type="button"
                                onClick={() => setChannelIntroTitleWeight(w.id)}
                                className={`py-0.5 rounded border text-[9px] font-semibold cursor-pointer ${
                                  channelIntroTitleWeight === w.id
                                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                                    : 'bg-slate-800 border-slate-700 text-slate-400'
                                }`}
                              >
                                {w.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'top', label: '⬆️ Trên' },
                          { id: 'center', label: '⏺️ Giữa' },
                          { id: 'bottom', label: '⬇️ Dưới' }
                        ].map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => setChannelIntroAlign(pos.id)}
                            className={`py-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                              channelIntroAlign === pos.id
                                ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                                : 'bg-slate-800/80 border-slate-700 text-slate-400'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col gap-1 pt-0.5">
                        <span className="text-[9px] text-slate-300">Kiểu thiết kế:</span>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'gradient', label: '🌈 Gradient' },
                            { id: 'comic', label: '💥 Truyện' },
                            { id: 'minimal', label: 'Tối giản' }
                          ].map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => setChannelIntroTemplate(tpl.id)}
                              className={`py-1 px-1 rounded-lg border text-[9px] font-semibold cursor-pointer truncate ${
                                channelIntroTemplate === tpl.id
                                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                                  : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              {tpl.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[9px] text-slate-300 shrink-0">Kiểu chữ:</span>
                        <select
                          value={channelIntroTransform}
                          onChange={(e) => setChannelIntroTransform(e.target.value)}
                          className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none cursor-pointer"
                        >
                          <option value="none">Nguyên bản</option>
                          <option value="uppercase">CHỮ HOA (UPPER)</option>
                          <option value="lowercase">chữ thường (lower)</option>
                          <option value="capitalize">Viết Hoa Đầu Từ</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    ref={bulkInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      handleBulkUpload(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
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
                    onClick={handleReversePanels}
                    disabled={panels.length < 2}
                    className="flex-1 py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowUpDown size={13} /> Đảo Chiều
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAllPanels}
                    disabled={panels.length === 0}
                    className="py-1.5 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 disabled:opacity-40 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={13} /> Xóa Tất Cả
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 bg-slate-800/50 border border-slate-700/70 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">Tỉ lệ mỗi ảnh</span>
                  <select
                    value={panelAspect}
                    onChange={(e) => setPanelAspect(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="4/3">4:3 (Chuẩn truyện)</option>
                    <option value="1/1">1:1 (Vuông)</option>
                    <option value="16/9">16:9 (Ngang)</option>
                    <option value="3/4">3:4 (Dọc)</option>
                    <option value="9/16">9:16 (Dọc Shorts)</option>
                  </select>
                </div>

                {/* Bật/tắt & Cấu hình Style Lời Dẫn Ảnh */}
                <div className="flex flex-col gap-2 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCaptions((v) => !v)}
                    className={`w-full py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${showCaptions
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                      }`}
                  >
                    <MessageSquare size={13} /> Lời dẫn ảnh: {showCaptions ? 'Bật' : 'Tắt'}
                  </button>

                  {showCaptions && (
                    <div className="flex flex-col gap-2 pt-1 border-t border-slate-700/60">
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { id: 'glass', label: '✨ Kính mờ' },
                          { id: 'solid', label: '🎨 Nền đặc' },
                          { id: 'outline', label: '🔲 Viền sáng' },
                          { id: 'comic', label: '💬 Truyện tranh' }
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCaptionStyle(opt.id)}
                            className={`py-1 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer ${captionStyle === opt.id
                                ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                                : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                              }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCaptionPosition('bottom')}
                          className={`py-1 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer ${captionPosition === 'bottom'
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-slate-900/70 border-slate-700 text-slate-400'
                            }`}
                        >
                          ⬇️ Dưới ảnh
                        </button>
                        <button
                          type="button"
                          onClick={() => setCaptionPosition('top')}
                          className={`py-1 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer ${captionPosition === 'top'
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-slate-900/70 border-slate-700 text-slate-400'
                            }`}
                        >
                          ⬆️ Trên ảnh
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1 text-[10px] text-slate-300 shrink-0">
                          <span>Nền:</span>
                          <input
                            type="color"
                            value={captionBgColor}
                            onChange={(e) => setCaptionBgColor(e.target.value)}
                            className="w-5 h-5 rounded border border-slate-600 bg-transparent cursor-pointer"
                          />
                        </label>
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          {['#000000', '#0f172a', '#ffffff', '#fef08a', '#dc2626', '#0284c7', '#7c3aed'].map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setCaptionBgColor(c)}
                              className={`w-4 h-4 rounded-full border cursor-pointer ${captionBgColor.toLowerCase() === c ? 'border-white ring-1 ring-sky-400' : 'border-white/30'
                                }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1 text-[10px] text-slate-300 shrink-0">
                          <span>Chữ:</span>
                          <input
                            type="color"
                            value={captionTextColor}
                            onChange={(e) => setCaptionTextColor(e.target.value)}
                            className="w-5 h-5 rounded border border-slate-600 bg-transparent cursor-pointer"
                          />
                        </label>
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          {['#ffffff', '#000000', '#0f172a', '#fde047', '#38bdf8', '#f43f5e', '#4ade80'].map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setCaptionTextColor(c)}
                              className={`w-4 h-4 rounded-full border cursor-pointer ${captionTextColor.toLowerCase() === c ? 'border-white ring-1 ring-sky-400' : 'border-white/30'
                                }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>Cỡ: <b className="text-sky-300">{captionFontSize}px</b></span>
                          <input
                            type="range"
                            min="10"
                            max="24"
                            value={captionFontSize}
                            onChange={(e) => setCaptionFontSize(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>Mờ nền: <b className="text-sky-300">{Math.round(captionBgOpacity * 100)}%</b></span>
                          <input
                            type="range"
                            min="0.2"
                            max="1"
                            step="0.05"
                            value={captionBgOpacity}
                            onChange={(e) => setCaptionBgOpacity(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>Bo góc: <b className="text-sky-300">{captionRadius}px</b></span>
                          <input
                            type="range"
                            min="0"
                            max="20"
                            value={captionRadius}
                            onChange={(e) => setCaptionRadius(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[9px] text-slate-300">
                          <span>{captionPosition === 'top' ? 'Cách trên' : 'Cách dưới'}: <b className="text-amber-300">{captionOffsetPx}px</b></span>
                          <input
                            type="range"
                            min="0"
                            max="80"
                            value={captionOffsetPx}
                            onChange={(e) => setCaptionOffsetPx(Number(e.target.value))}
                            className="accent-amber-400 cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
                  {panels.map((panel, idx) => {
                    const isFoldedAway = idx < activePhoto;
                    const isCurrentFull = idx === activePhoto;

                    return (
                      <div
                        key={panel.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedPanelIdx(idx);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedPanelIdx(null);
                          setDragOverPanelIdx(null);
                        }}
                        onDragOver={(e) => {
                          if (e.dataTransfer?.types?.includes('Files') || draggedPanelIdx !== null) {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragOverPanelIdx !== idx) setDragOverPanelIdx(idx);
                          }
                        }}
                        onDrop={(e) => {
                          if (e.dataTransfer?.files?.length) {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsFileDragOver(false);
                            setDragOverPanelIdx(null);
                            handleAppendImages(e.dataTransfer.files);
                            return;
                          }
                          if (draggedPanelIdx !== null && draggedPanelIdx !== idx) {
                            e.preventDefault();
                            e.stopPropagation();
                            setPanels((prev) => {
                              const next = [...prev];
                              const [moved] = next.splice(draggedPanelIdx, 1);
                              next.splice(idx, 0, moved);
                              return next;
                            });
                          }
                          setDraggedPanelIdx(null);
                          setDragOverPanelIdx(null);
                        }}
                        className={`p-2 rounded-xl border flex items-center gap-2 transition-colors ${dragOverPanelIdx === idx
                            ? 'bg-amber-500/15 border-amber-400 ring-1 ring-amber-400/60'
                            : isCurrentFull
                              ? 'bg-slate-800/90 border-amber-500/70'
                              : isFoldedAway
                                ? 'bg-slate-900/30 border-slate-800 opacity-55'
                                : 'bg-slate-800/50 border-slate-700/80'
                          } ${draggedPanelIdx === idx ? 'opacity-45' : ''}`}
                      >
                        <span
                          className="text-slate-500 hover:text-slate-300 cursor-grab active:cursor-grabbing shrink-0"
                          title="Kéo để đổi thứ tự hoặc thả ảnh mới vào đây"
                        >
                          <GripVertical size={13} />
                        </span>
                        <div className="relative w-14 h-11 rounded-lg overflow-hidden bg-slate-900 border border-slate-700 shrink-0">
                          <img src={panel.image} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute top-0.5 left-0.5 bg-black/75 text-[9px] font-bold px-1 rounded text-white">
                            #{idx + 1}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          {showCaptions && (
                            <div className="relative">
                              <textarea
                                rows={2}
                                value={panel.caption}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPanels((prev) =>
                                    prev.map((p) => (p.id === panel.id ? { ...p, caption: val } : p))
                                  );
                                }}
                                placeholder={`Nhập lời dẫn ảnh #${idx + 1}...`}
                                className="w-full bg-slate-900/80 border border-slate-700 rounded-lg px-2 py-1 pr-6 text-[11px] text-white focus:outline-none focus:border-sky-400 resize-none leading-snug"
                              />
                              {panel.caption && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPanels((prev) =>
                                      prev.map((p) => (p.id === panel.id ? { ...p, caption: '' } : p))
                                    )
                                  }
                                  title="Xóa lời dẫn"
                                  className="absolute top-1 right-1 w-4 h-4 rounded-full bg-slate-700 hover:bg-rose-500 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                                >
                                  <X size={10} />
                                </button>
                              )}
                            </div>
                          )}
                          <div className="flex items-center gap-1">
                            <label className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-semibold text-slate-200 cursor-pointer flex items-center gap-1">
                              <Upload size={10} /> Đổi ảnh
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleReplaceImage(panel.id, e.target.files?.[0])}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleMovePanel(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded bg-slate-700/70 hover:bg-slate-600 disabled:opacity-30 text-slate-200 cursor-pointer"
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePanel(idx, 1)}
                              disabled={idx === panels.length - 1}
                              className="p-1 rounded bg-slate-700/70 hover:bg-slate-600 disabled:opacity-30 text-slate-200 cursor-pointer"
                            >
                              <ArrowDown size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePanel(panel.id)}
                              className="p-1 rounded bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 cursor-pointer ml-auto"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {panels.length === 0 && (
                  <div className="py-4 px-3 rounded-xl border border-dashed border-slate-700 bg-slate-900/40 text-center text-[11px] text-slate-400">
                    Chưa có ảnh nào. Bấm <span className="text-amber-300 font-semibold">+ Thêm Ảnh Mới</span> để tải ảnh lên.
                  </div>
                )}

                <input
                  ref={addPanelInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    handleAppendImages(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => addPanelInputRef.current?.click()}
                  className={`w-full py-2.5 px-3 rounded-xl border-2 border-dashed text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${isFileDragOver
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-600 hover:border-amber-400 text-slate-300 hover:text-amber-300'
                    }`}
                >
                  <Plus size={14} /> {isFileDragOver ? 'Thả ảnh vào đây để thêm vào cuối' : 'Kéo thả ảnh (thêm vào cuối) hoặc bấm để thêm'}
                </button>
              </div>
            )}
          </div>

          {/* SECTION 2: STYLE SETTINGS */}
          <div
            className={`${mobileTab === 'panels' ? 'hidden md:block' : 'block'
              } bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0`}
          >
            <button
              type="button"
              onClick={() => setActiveSection(activeSection === 'style' ? null : 'style')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Sliders size={15} className="text-amber-400" /> 2. Chất Liệu Giấy & Hiệu Ứng
              </span>
              {activeSection === 'style' ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {(activeSection === 'style' || mobileTab === 'settings') && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-3 text-xs">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Màu chất liệu giấy</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {Object.entries(PAPER_THEMES).map(([key, t]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPaperTheme(key)}
                        className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border flex flex-col items-center gap-1 cursor-pointer ${paperTheme === key
                            ? 'border-sky-400 bg-sky-500/15 text-white'
                            : 'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full border border-black/20"
                          style={{ backgroundColor: t.bg }}
                        />
                        {t.label.replace('Giấy ', '')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Kích thước phần gấp (chỉ hiện trên mobile, trên PC đã đặt ở ngoài sidebar) */}
                <div className="flex md:hidden flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-400">
                      Kích thước ({paperWidthPct}%)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPaperWidthPct((v) => Math.max(40, v - 4))}
                        className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
                        title="Thu nhỏ"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaperWidthPct((v) => Math.min(100, v + 4))}
                        className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
                        title="Phóng to"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaperWidthPct(63)}
                        className="px-1.5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer"
                        title="Mặc định 63%"
                      >
                        Mặc định
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="40"
                    max="100"
                    value={paperWidthPct}
                    onChange={(e) => setPaperWidthPct(Number(e.target.value))}
                    className="accent-amber-400 cursor-pointer"
                  />
                </div>

                {/* Chiều xoay nội dung trên PC (Quay Dọc 9:16 vs Quay Ngang 16:9) */}
                <div className="flex flex-col gap-1.5 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2.5">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Hướng quay video trên PC:
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPcStageRotation(-90)}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${pcStageRotation === -90
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                    >
                      📱 Quay Dọc (-90°)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPcStageRotation(0)}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${pcStageRotation === 0
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                    >
                      🖥️ Quay Ngang (0°)
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Khoảng cách giữa các ảnh (px)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPanelGapPx((v) => Math.max(0, v - 2))}
                        className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
                        title="Giảm khoảng cách"
                      >
                        -
                      </button>
                      <NumberInput
                        value={panelGapPx}
                        onChange={(v) => setPanelGapPx(Math.max(0, v))}
                        min={0}
                        step={2}
                        className="w-14 text-xs text-center bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-sky-300 font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => setPanelGapPx((v) => v + 2)}
                        className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
                        title="Tăng khoảng cách"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={Math.max(120, panelGapPx)}
                    value={panelGapPx}
                    onChange={(e) => setPanelGapPx(Number(e.target.value))}
                    className="accent-sky-400 cursor-pointer"
                  />

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-700/60">
                    <button
                      type="button"
                      onClick={() => setShowGapDivider((v) => !v)}
                      className={`flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${showGapDivider
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                    >
                      📝 Chữ chèn khoảng trống: {showGapDivider ? 'Bật' : 'Tắt'}
                    </button>
                  </div>

                  {showGapDivider && (
                    <div className="flex flex-col gap-2 pt-1">
                      <input
                        type="text"
                        value={gapDividerText}
                        onChange={(e) => setGapDividerText(e.target.value)}
                        placeholder="Nhập chữ chèn giữa các ảnh..."
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
                      />
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] text-slate-400">Icon trước chữ:</span>
                        <div className="grid grid-cols-5 gap-1">
                          {[
                            { id: 'none', label: 'Không' },
                            { id: 'youtube', label: 'YouTube' },
                            { id: 'facebook', label: 'Facebook' },
                            { id: 'tiktok', label: 'TikTok' },
                            { id: 'instagram', label: 'Insta' }
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setGapDividerIcon(opt.id)}
                              className={`py-1 px-1 rounded-lg border text-[10px] font-semibold cursor-pointer truncate ${gapDividerIcon === opt.id
                                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                                }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-0.5 text-[10px] text-slate-300">
                          <span>Cỡ chữ: <b className="text-sky-300">{gapDividerFontSize}px</b></span>
                          <input
                            type="range"
                            min="8"
                            max="24"
                            step="1"
                            value={gapDividerFontSize}
                            onChange={(e) => setGapDividerFontSize(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[10px] text-slate-300">
                          <span>Độ mờ: <b className="text-sky-300">{Math.round(gapDividerOpacity * 100)}%</b></span>
                          <input
                            type="range"
                            min="0.2"
                            max="1"
                            step="0.05"
                            value={gapDividerOpacity}
                            onChange={(e) => setGapDividerOpacity(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer"
                          />
                        </label>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-[10px] text-slate-300 shrink-0">
                            <span>Màu chữ:</span>
                            <input
                              type="color"
                              value={gapDividerColor}
                              onChange={(e) => setGapDividerColor(e.target.value)}
                              className="w-6 h-5 rounded border border-slate-600 bg-transparent cursor-pointer"
                            />
                          </label>
                          <div className="flex items-center gap-1 flex-wrap justify-end">
                            {['#000000', '#64748b', '#1e293b', '#dc2626', '#d97706', '#16a34a', '#0284c7', '#7c3aed', '#db2777'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setGapDividerColor(c)}
                                className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${gapDividerColor.toLowerCase() === c
                                    ? 'border-white scale-115 ring-1 ring-sky-400'
                                    : 'border-white/30 hover:scale-110'
                                  }`}
                                style={{ backgroundColor: c }}
                                title={c}
                              />
                            ))}
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400">Trang trí 2 bên:</span>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'none', label: 'Không' },
                            { id: 'dashed', label: '- - Nét đứt' },
                            { id: 'solid', label: '── Nét liền' },
                            { id: 'dots', label: '••• Chấm' },
                            { id: 'stars', label: '✦ Ngôi sao' },
                            { id: 'custom', label: '😀 Tự nhập' }
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setGapDividerDecor(opt.id)}
                              className={`py-1 px-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer truncate ${gapDividerDecor === opt.id
                                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                                }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        {gapDividerDecor === 'custom' && (
                          <div className="flex flex-col gap-1.5">
                            <input
                              type="text"
                              value={gapDividerDecorCustom}
                              onChange={(e) => setGapDividerDecorCustom(e.target.value)}
                              placeholder="Nhập ký tự hoặc emoji (VD: 🔥, ⚡, ✂️)..."
                              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-sky-400"
                            />
                            <div className="flex flex-wrap gap-1">
                              {['😄', '😂', '😍', '😢', '😡', '😱', '😎', '🥳', '✨', '🔥', '⚡', '💖', '⭐', '✂️', '🎉', '👑', '💎', '🌸', '🦋', '👉'].map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => setGapDividerDecorCustom(em)}
                                  className={`w-7 h-6 rounded-md border text-xs flex items-center justify-center cursor-pointer transition-all ${gapDividerDecorCustom === em
                                      ? 'bg-sky-500/25 border-sky-400 scale-105'
                                      : 'bg-slate-800/80 border-slate-700 hover:border-slate-500'
                                    }`}
                                  title={`Chọn ${em}`}
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {(gapDividerDecor === 'dots' || gapDividerDecor === 'stars' || gapDividerDecor === 'custom') && (
                          <button
                            type="button"
                            onClick={() => setGapDividerDecorRepeat((v) => !v)}
                            className={`py-1 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer ${gapDividerDecorRepeat
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                          >
                            ↔️ Lặp đầy thanh ngang: {gapDividerDecorRepeat ? 'Bật' : 'Tắt'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Khung viền cho hình ảnh */}
                <div className="flex flex-col gap-2 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Khung viền hình ảnh
                    </span>
                    <span className="text-[11px] font-bold text-amber-300 tabular-nums">
                      {imageBorderWidth === 0 ? 'Tắt' : `${imageBorderWidth}px`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="12"
                    step="1"
                    value={imageBorderWidth}
                    onChange={(e) => setImageBorderWidth(Number(e.target.value))}
                    className="accent-amber-400 cursor-pointer"
                  />
                  {imageBorderWidth > 0 && (
                    <>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'solid', label: 'Nét liền' },
                          { id: 'dashed', label: 'Nét đứt' },
                          { id: 'double', label: 'Viền đôi' }
                        ].map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setImageBorderStyle(st.id)}
                            className={`py-1 px-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${imageBorderStyle === st.id
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : 'bg-slate-800 border-slate-700 text-slate-300'
                              }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 pt-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {['#000000', '#0f172a', '#ffffff', '#64748b', '#ef4444', '#f97316', '#f59e0b', '#eab308', '#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'].map(
                            (clr) => (
                              <button
                                key={clr}
                                type="button"
                                onClick={() => setImageBorderColor(clr)}
                                className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${imageBorderColor.toLowerCase() === clr
                                    ? 'ring-2 ring-amber-400 scale-110 border-white'
                                    : 'border-slate-500/70'
                                  }`}
                                style={{ backgroundColor: clr }}
                                title={clr}
                              />
                            )
                          )}
                        </div>
                        <input
                          type="color"
                          value={imageBorderColor}
                          onChange={(e) => setImageBorderColor(e.target.value)}
                          className="w-6 h-6 rounded bg-transparent border border-slate-600 cursor-pointer shrink-0"
                          title="Chọn màu viền tùy ý"
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCaptions((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${showCaptions
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                  >
                    <MessageSquare size={14} /> Lời dẫn
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPaperBg((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${showPaperBg
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                  >
                    <FileText size={14} /> Nền giả giấy
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFoldCrease((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${showFoldCrease
                        ? 'bg-purple-500/15 border-purple-400/50 text-purple-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                  >
                    <Layers size={14} /> Đường nếp gấp
                  </button>
                  <button
                    type="button"
                    onClick={() => setEndingEffect((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${endingEffect
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                  >
                    <Sparkles size={14} /> Hiệu ứng kết
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperRoundedCorners((v) => !v)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${paperRoundedCorners
                        ? 'bg-teal-500/15 border-teal-400/50 text-teal-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                  >
                    <FileText size={14} /> Bo góc giấy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showIntroBlankPanel;
                      setShowIntroBlankPanel(next);
                      setTopSpacerPx(0);
                      setActiveIndex((curr) => {
                        if (!next && curr < 0) return 0;
                        if (next && curr === 0) return -1;
                        return curr;
                      });
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${showIntroBlankPanel
                        ? 'bg-indigo-500/15 border-indigo-400/50 text-indigo-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    title="Bật để mở đầu bằng 1 trang giấy trống trước khi gấp ra Ảnh 1"
                  >
                    <BookOpen size={14} /> Trang giấy đầu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !autoPullUpOnFold;
                      setAutoPullUpOnFold(next);
                      if (next && topSpacerPx > 0) {
                        setTopSpacerPx(0);
                      }
                    }}
                    className={`col-span-2 py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${autoPullUpOnFold
                        ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    title="Tự động trượt dải giấy lên mượt mà ngay sau khi gấp xong"
                  >
                    <ArrowUp size={14} /> Tự thu lên sau khi gấp: {autoPullUpOnFold ? 'Bật' : 'Tắt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllowMouseDragMove((v) => !v)}
                    className={`col-span-2 py-2 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${allowMouseDragMove
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    title="Cho phép hoặc khóa thao tác kéo di chuyển dải giấy bằng chuột"
                  >
                    <Hand size={14} /> Di chuyển bằng chuột: {allowMouseDragMove ? 'Bật' : 'Tắt'}
                  </button>
                </div>

                {endingEffect && (
                  <div className="flex flex-col gap-2.5 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2.5">
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                        <Sparkles size={12} /> 1. Chuyển động ảnh cuối
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'none', label: 'Không' },
                          { id: 'pop', label: '💥 Bật nảy' },
                          { id: 'pulse', label: '🔍 Phóng to thu nhỏ' },
                          { id: 'wiggle', label: '🎈 Lắc lượn' },
                          { id: 'heartbeat', label: '💓 Nhịp tim' },
                          { id: 'float', label: '☁️ Bồng bềnh' },
                          { id: 'jello', label: '🍮 Thạch nhún' }
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setEndingMotion(opt.id)}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${endingMotion === opt.id
                                ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
                              }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {endingMotion !== 'none' && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <label className="flex flex-col gap-0.5 text-[10px] text-slate-300">
                            <span>Tốc độ: <b className="text-amber-300">{endingMotionSpeed}s</b></span>
                            <input
                              type="range"
                              min="0.4"
                              max="3.0"
                              step="0.1"
                              value={endingMotionSpeed}
                              onChange={(e) => setEndingMotionSpeed(Number(e.target.value))}
                              className="accent-amber-400 cursor-pointer"
                            />
                          </label>
                          <label className="flex flex-col gap-0.5 text-[10px] text-slate-300">
                            <span>Phạm vi: <b className="text-amber-300">{endingMotionIntensity}x</b></span>
                            <input
                              type="range"
                              min="0.5"
                              max="2.5"
                              step="0.1"
                              value={endingMotionIntensity}
                              onChange={(e) => setEndingMotionIntensity(Number(e.target.value))}
                              className="accent-amber-400 cursor-pointer"
                            />
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                        <Sparkles size={12} /> 2. Hiệu ứng trang trí
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'none', label: 'Không' },
                          { id: 'confetti', label: '🎉 Pháo giấy' },
                          { id: 'shine', label: '✨ Vệt sáng quét' },
                          { id: 'glow', label: '🌟 Hào quang vàng' },
                          { id: 'rainbow', label: '🌈 Viền cầu vồng' },
                          { id: 'ripple', label: '💫 Sóng lan tỏa' },
                          { id: 'hearts', label: '💖 Tim bay lên' }
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setEndingOverlay(opt.id)}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${endingOverlay === opt.id
                                ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
                              }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {endingOverlay !== 'none' && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <label className="flex flex-col gap-0.5 text-[10px] text-slate-300">
                            <span>Tốc độ: <b className="text-sky-300">{endingOverlaySpeed}s</b></span>
                            <input
                              type="range"
                              min="0.5"
                              max="3.5"
                              step="0.1"
                              value={endingOverlaySpeed}
                              onChange={(e) => setEndingOverlaySpeed(Number(e.target.value))}
                              className="accent-sky-400 cursor-pointer"
                            />
                          </label>
                          <label className="flex flex-col gap-0.5 text-[10px] text-slate-300">
                            <span>Phạm vi: <b className="text-sky-300">{endingOverlayScale}x</b></span>
                            <input
                              type="range"
                              min="0.5"
                              max="2.5"
                              step="0.1"
                              value={endingOverlayScale}
                              onChange={(e) => setEndingOverlayScale(Number(e.target.value))}
                              className="accent-sky-400 cursor-pointer"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {/* Bật/tắt từng hiệu ứng âm thanh */}
                <div className="flex flex-col gap-1.5 bg-slate-800/50 border border-slate-700/70 rounded-xl p-2.5">
                  <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                    <Volume2 size={12} className="text-sky-400" /> Bật/tắt từng âm thanh
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { key: 'foldStart', label: '📄 Gấp giấy' },
                      { key: 'foldMatch', label: '✨ Gập khớp' },
                      { key: 'paperMove', label: '✋ Di chuyển giấy' },
                      { key: 'mergeComplete', label: '🎉 Hoàn tất cuối' }
                    ].map((item) => {
                      const isOn = Boolean(sfxEnabledMap[item.key]);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setSfxEnabledMap((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                          }
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${isOn
                              ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                              : 'bg-slate-800/80 border-slate-700 text-slate-500 line-through'
                            }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* SECTION 3: HAND CURSOR SETTINGS (PC) */}
          <div
            className={`${mobileTab === 'panels' ? 'hidden md:block' : 'block'
              } bg-slate-900/60 border border-slate-700/80 rounded-2xl overflow-hidden shrink-0`}
          >
            <button
              type="button"
              onClick={() => setActiveSection(activeSection === 'hand' ? null : 'hand')}
              className="hidden md:flex w-full p-3.5 items-center justify-between text-left hover:bg-slate-800/50 cursor-pointer"
            >
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Hand size={15} className="text-emerald-400" /> 3. Cài Đặt Bàn Tay (PC)
              </span>
              {activeSection === 'hand' ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {(activeSection === 'hand' || mobileTab === 'settings') && (
              <div className="p-3.5 pt-2 md:pt-0 flex flex-col gap-3 text-xs">
                {/* Preview 3 trạng thái từ ảnh gộp (Bình thường | Di chuyển | Gấp) */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'normal', label: '1. Bình thường' },
                    { key: 'move', label: '2. Di chuyển' },
                    { key: 'fold', label: '3. Tay gấp' }
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-col items-center gap-1 p-2 rounded-xl bg-slate-800/70 border border-slate-700/80"
                    >
                      <div className="w-11 h-11 rounded-lg bg-slate-900/90 border border-slate-700 flex items-center justify-center overflow-hidden">
                        <div
                          className="w-8 h-8"
                          style={{
                            backgroundImage: activeHandSheetUrl ? `url("${activeHandSheetUrl}")` : undefined,
                            backgroundSize: '300% 100%',
                            backgroundPosition: getHandSpriteBgPos(item.key),
                            backgroundRepeat: 'no-repeat',
                            transform: `rotate(${handRotation}deg) scale(${handFlipX ? -1 : 1}, ${handFlipY ? -1 : 1})`
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-300 text-center leading-tight">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Danh sách mẫu bàn tay 3-trong-1 trong src/assets/hand + tải lên */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <span className="text-[11px] font-semibold text-slate-400">
                      Mẫu bàn tay ({HAND_PACKS.length + (customHandSheet ? 1 : 0)})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {HAND_PACKS[0]?.url && (
                        <a
                          href={HAND_PACKS[0].url}
                          download="3-ban-tay-that.png"
                          className="px-2 py-0.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[10px] font-semibold cursor-pointer flex items-center gap-1"
                          title="Tải về ảnh bàn tay mặc định để tham khảo kích thước"
                        >
                          <Download size={10} /> Tải về mẫu
                        </a>
                      )}
                      <label className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-semibold cursor-pointer flex items-center gap-1">
                        <Upload size={10} /> Tải mẫu 3 tay
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            handleUploadCustomHandSheet(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] text-slate-400">Hiển thị:</span>
                    <div className="grid grid-cols-3 gap-1">
                      {[2, 3, 4].map((cols) => (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => setHandGridCols(cols)}
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                            handGridCols === cols
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                              : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          {cols} cột
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    className={`grid gap-2 ${
                      handGridCols === 2 ? 'grid-cols-2' : handGridCols === 3 ? 'grid-cols-3' : 'grid-cols-4'
                    }`}
                  >
                    {HAND_PACKS.map((pack) => {
                      const active = selectedHandPackId === pack.id;
                      const iconSizeClass =
                        handGridCols === 2 ? 'w-20 h-20' : handGridCols === 3 ? 'w-14 h-14' : 'w-11 h-11';
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          onClick={() => setSelectedHandPackId(pack.id)}
                          title={pack.label}
                          className={`relative aspect-square p-1.5 rounded-xl border flex items-center justify-center cursor-pointer transition-all ${active
                              ? 'bg-emerald-500/20 border-emerald-400 ring-1 ring-emerald-400/60'
                              : 'bg-slate-800/70 border-slate-700 hover:border-slate-500'
                            }`}
                        >
                          <div
                            className={iconSizeClass}
                            style={{
                              backgroundImage: `url("${pack.url}")`,
                              backgroundSize: '300% 100%',
                              backgroundPosition: '0% 50%',
                              backgroundRepeat: 'no-repeat'
                            }}
                          />
                          {pack.id === DEFAULT_HAND_PACK_ID && <span className="absolute bottom-0.5 rounded bg-slate-950/90 px-1 text-[10px] text-emerald-300">Tay thật</span>}
                        </button>
                      );
                    })}

                    {customHandSheet && (
                      <div
                        className={`relative aspect-square p-1.5 rounded-xl border flex items-center justify-center cursor-pointer ${selectedHandPackId === 'custom'
                            ? 'bg-emerald-500/20 border-emerald-400 ring-1 ring-emerald-400/60'
                            : 'bg-slate-800/70 border-slate-700 hover:border-slate-500'
                          }`}
                        onClick={() => setSelectedHandPackId('custom')}
                        title="Mẫu tự tải"
                      >
                        <div
                          className={handGridCols === 2 ? 'w-20 h-20' : handGridCols === 3 ? 'w-14 h-14' : 'w-11 h-11'}
                          style={{
                            backgroundImage: `url("${customHandSheet}")`,
                            backgroundSize: '300% 100%',
                            backgroundPosition: '0% 50%',
                            backgroundRepeat: 'no-repeat'
                          }}
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleClearCustomHandSheet();
                          }}
                          title="Xóa mẫu tự tải"
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer shadow"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Kích thước bàn tay */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                    <span>Kích thước bàn tay (px)</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setHandSize((v) => Math.max(0, v - 4))}
                        className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <NumberInput
                        value={handSize}
                        onChange={(v) => setHandSize(Math.max(0, v))}
                        min={0}
                        step={2}
                        className="w-14 text-xs text-center bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-emerald-300 font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => setHandSize((v) => v + 4)}
                        className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="16"
                    max={Math.max(200, handSize)}
                    step="2"
                    value={handSize}
                    onChange={(e) => setHandSize(Number(e.target.value))}
                    className="accent-emerald-400 cursor-pointer"
                  />
                </div>

                {/* Xoay bàn tay */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                    <span className="flex items-center gap-1">
                      <RotateCw size={12} /> Góc xoay
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-sky-300 font-bold">{handRotation}°</span>
                      <button
                        type="button"
                        onClick={() => setHandRotation((v) => (v - 15 < -180 ? 180 : v - 15))}
                        className="px-1.5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer"
                      >
                        -15°
                      </button>
                      <button
                        type="button"
                        onClick={() => setHandRotation((v) => (v + 15 > 180 ? -180 : v + 15))}
                        className="px-1.5 h-5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer"
                      >
                        +15°
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="5"
                    value={handRotation}
                    onChange={(e) => setHandRotation(Number(e.target.value))}
                    className="accent-sky-400 cursor-pointer"
                  />
                </div>

                {/* Lật & Reset */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setHandFlipX((v) => !v)}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${handFlipX
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                  >
                    <FlipHorizontal2 size={13} /> Lật ngang
                  </button>
                  <button
                    type="button"
                    onClick={() => setHandFlipY((v) => !v)}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${handFlipY
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                  >
                    <FlipVertical2 size={13} /> Lật dọc
                  </button>
                  <button
                    type="button"
                    onClick={handleResetHandSettings}
                    className="py-2 px-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <RotateCcw size={12} /> Mặc định
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* RIGHT STAGE PREVIEW / 9:16 FULLSCREEN STAGE */}
      <div
        ref={stageWrapperRef}
        className={`${!is916Mode && mobileTab !== 'stage' ? 'hidden md:flex' : 'flex'
          } items-center justify-center overflow-hidden ${is916Mode
            ? 'fixed inset-0 w-full h-[100dvh] z-50 bg-slate-950 pt-[max(28px,env(safe-area-inset-top))] md:pt-[env(safe-area-inset-top)]'
            : 'flex-1 min-h-0 w-full relative bg-slate-950 p-1.5 sm:p-4'
          }`}
      >
        {/* Subtle translucent Exit button in top-right corner when in 9:16 Mode */}
        {is916Mode && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setIs916Mode(false)}
            className="hidden [@media(pointer:coarse)]:flex fixed top-[max(32px,calc(env(safe-area-inset-top)+8px))] md:top-[max(12px,calc(env(safe-area-inset-top)+8px))] right-3 z-[60] p-2 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white border border-white/20 backdrop-blur-sm opacity-25 hover:opacity-100 active:opacity-100 transition-opacity cursor-pointer items-center justify-center shadow-lg"
            title="Thoát chế độ 9:16 (ESC)"
          >
            <X size={16} />
          </button>
        )}

        {/* STAGE CONTAINER (PC/Ngang: 960x540 xoay nội dung -90deg | Mobile dọc Khởi chạy: 540x960 đứng 0deg) */}
        <div
          ref={stageBoxRef}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className={`relative overflow-hidden flex items-center justify-center touch-none [@media(any-pointer:fine)]:cursor-none ${dragPointerPos ? '[&_*]:!cursor-none' : ''
            } ${is916Mode
              ? 'w-full h-full bg-white'
              : 'transition-all duration-300 bg-white rounded-2xl border border-slate-700/90 shadow-2xl'
            }`}
          style={{
            backgroundColor: '#16a34a',
            touchAction: 'none',
            cursor: dragPointerPos ? 'none' : undefined,
            ...(is916Mode
              ? {}
              : {
                width: `${Math.round((isPortraitStage ? 540 : 960) * stageScale)}px`,
                height: `${Math.round((isPortraitStage ? 960 : 540) * stageScale)}px`
              })
          }}
        >
          <StageBackgroundOverlay />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/20 z-[1]" />

          {/* Floating Stage Size Control (mobile editor only; hidden on PC and in 9:16 launch mode) */}
          {!is916Mode && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="flex md:hidden absolute top-2.5 left-1/2 -translate-x-1/2 z-30 w-[90%] sm:w-auto sm:min-w-[230px] items-center gap-2 bg-slate-900/75 hover:bg-slate-900/95 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/15 shadow-lg"
            >
              <button
                type="button"
                onClick={() => setPaperWidthPct((v) => Math.max(40, v - 4))}
                className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0"
                title="Thu nhỏ"
              >
                -
              </button>
              <input
                type="range"
                min="40"
                max="100"
                value={paperWidthPct}
                onChange={(e) => setPaperWidthPct(Number(e.target.value))}
                className="flex-1 accent-amber-400 cursor-pointer h-1.5"
                title="Điều chỉnh kích thước phần gấp giấy"
              />
              <button
                type="button"
                onClick={() => setPaperWidthPct((v) => Math.min(100, v + 4))}
                className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0"
                title="Phóng to"
              >
                +
              </button>
              <span className="text-[10px] font-bold text-amber-300 tabular-nums w-8 text-right shrink-0">
                {paperWidthPct}%
              </span>
              <button
                type="button"
                onClick={() => setPcStageRotation((r) => (r === -90 ? 0 : -90))}
                className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-bold text-sky-300 cursor-pointer shrink-0 border border-white/10"
                title="Đổi chiều xoay nội dung trên PC (Quay Dọc -90° / Quay Ngang 0°)"
              >
                {pcStageRotation === 0 ? '🖥️ Ngang' : '📱 Dọc'}
              </button>
            </div>
          )}

          {/* KHUNG GIẤY 540x960 LUÔN XOAY -90° TRÊN PC (GẤP TỪ TRÁI SANG PHẢI) | 0° TRÊN MOBILE DỌC */}
          <div
            className="relative z-10 shrink-0 flex items-center justify-center"
            style={{
              width: '540px',
              height: '960px',
              transform: `rotate(${isPortraitStage ? 0 : -90}deg) scale(${stageScale})`,
              transformOrigin: 'center center'
            }}
          >
            {/* PAPER STRIP */}
            <div
              className="relative z-10 w-full h-full overflow-visible touch-none flex flex-col items-center pt-0 pb-0 px-2"
              style={{ touchAction: 'none' }}
            >
              <div
                className="relative flex flex-col items-center"
                style={{
                  width: `${paperWidthPct}%`,
                  marginTop: `${contentMarginTopPx}px`,
                  perspective: '1200px'
                }}
              >
                {/* Dynamic top spacer keeps merged image stationary until user drags upward (no transition so it matches activeIndex change in 0ms) */}
                {topSpacerPx > 0 && (
                  <div style={{ height: `${topSpacerPx}px` }} />
                )}

                {/* PAPER BODY */}
                <div
                  ref={paperBodyRef}
                  className="relative w-full flex flex-col"
                  style={{
                    transform:
                      autoPullUpOnFold && dragProgress > 0 && foldPullHeight > 0
                        ? `translateY(${-dragProgress * foldPullHeight}px)`
                        : undefined
                  }}
                >
                  {displayPanels.length === 0 ? (
                    <div className="w-full py-12 px-4 rounded-xl border-2 border-dashed border-slate-400/50 bg-white/70 text-center text-slate-600 text-xs font-semibold">
                      Danh sách ảnh đang trống. Hãy tải ảnh lên ở cột bên trái.
                    </div>
                  ) : (
                    <>
                      {/* PURE WHITE INTRO PANEL (shown when safeActiveIndex === -1; folds down once to reveal Image 1) */}
                      {showIntroBlankPanel && safeActiveIndex === -1 && displayPanels[0] && (() => {
                        const introP = dragProgress;
                        const firstPanel = displayPanels[0];
                        const introBorderCss =
                          imageBorderWidth > 0 ? `${imageBorderWidth}px ${imageBorderStyle} ${imageBorderColor}` : 'none';
                        return (
                          <div key="intro-white-panel" className="relative w-full">
                            <div className="relative w-full flex flex-col" style={{ transformStyle: 'preserve-3d' }}>
                              {/* TOP HALF FLAP: Pure white front -> Top Half of Image 1 on back */}
                              <div
                                ref={activeTopHalfRef}
                                className="relative w-full origin-bottom z-20"
                                style={{
                                  transform: introP > 0 ? `rotateX(${-180 * introP}deg)` : undefined,
                                  transformStyle: introP > 0 ? 'preserve-3d' : undefined
                                }}
                              >
                                {/* FRONT FACE: Pure white */}
                                <div
                                  className={`relative w-full overflow-hidden ${showPaperBg
                                      ? `px-2.5 pt-1 ${paperRoundedCorners ? 'rounded-t-xl' : ''} ${showFoldCrease ? 'shadow-md' : ''}`
                                      : 'rounded-t-lg'
                                    }`}
                                  style={{
                                    backfaceVisibility: 'hidden',
                                    borderTopLeftRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                    borderTopRightRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                    ...(showPaperBg
                                      ? {
                                        backgroundColor: theme.bg,
                                        borderLeft: `1px solid ${theme.border}`,
                                        borderRight: `1px solid ${theme.border}`,
                                        borderTop: `1px solid ${theme.border}`,
                                        backgroundImage:
                                          'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(0,0,0,0.025) 22px, rgba(0,0,0,0.025) 23px)'
                                      }
                                      : { backgroundColor: '#ffffff' })
                                  }}
                                >
                                  <div
                                    className="relative w-full overflow-hidden rounded-t-lg"
                                    style={{ aspectRatio: halfAspect }}
                                  />
                                  {introP > 0 && (
                                    <div
                                      className="pointer-events-none absolute inset-0"
                                      style={{
                                        background: `linear-gradient(to bottom, ${theme.foldShadow}, rgba(0,0,0,0.35))`,
                                        opacity: Math.min(1, introP * 1.4) * 0.55
                                      }}
                                    />
                                  )}
                                </div>

                                {/* BACK FACE: Top Half of Image 1 */}
                                <div
                                  className={`absolute inset-0 overflow-hidden ${showPaperBg
                                      ? `px-2.5 pt-1 ${paperRoundedCorners ? 'rounded-t-xl' : ''} ${showFoldCrease ? 'shadow-md' : ''}`
                                      : 'rounded-t-lg'
                                    }`}
                                  style={{
                                    backfaceVisibility: 'hidden',
                                    transform: 'rotateX(180deg)',
                                    borderTopLeftRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                    borderTopRightRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                    ...(showPaperBg
                                      ? {
                                        backgroundColor: theme.bg,
                                        borderLeft: `1px solid ${theme.border}`,
                                        borderRight: `1px solid ${theme.border}`,
                                        borderTop: `1px solid ${theme.border}`,
                                        backgroundImage:
                                          'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(0,0,0,0.025) 22px, rgba(0,0,0,0.025) 23px)'
                                      }
                                      : {})
                                  }}
                                >
                                  <div
                                    className="relative w-full overflow-hidden rounded-t-lg"
                                    style={{
                                      aspectRatio: halfAspect,
                                      borderTop: introBorderCss,
                                      borderLeft: introBorderCss,
                                      borderRight: introBorderCss
                                    }}
                                  >
                                    <div
                                      className="absolute top-0 left-0 w-full h-[200%]"
                                      style={{ containerType: 'size' }}
                                    >
                                      {firstPanel.isChannelIntroText ? (
                                        <div className="w-full h-full flex items-center justify-center text-center"
                                          style={{ color: channelIntroTextColor, fontSize: channelIntroTitleSize, fontWeight: channelIntroTitleWeight,
                                            background: channelIntroUsePaperBg ? theme.bg : channelIntroBgColor }}>
                                          {channelIntroTitle}
                                        </div>
                                      ) : <img
                                        src={firstPanel.image}
                                        alt="Nửa trên ảnh 1"
                                        className={
                                          rotateImagesUpright
                                            ? 'absolute left-1/2 top-1/2 max-w-none object-cover object-center pointer-events-none'
                                            : 'w-full h-full object-cover object-center pointer-events-none'
                                        }
                                        style={
                                          rotateImagesUpright
                                            ? {
                                              width: '100cqh',
                                              height: '100cqw',
                                              transform: 'translate(-50%, -50%) rotate(90deg)'
                                            }
                                            : undefined
                                        }
                                      />}
                                    </div>
                                  </div>
                                  <div
                                    className="pointer-events-none absolute inset-0"
                                    style={{
                                      backgroundColor: '#000000',
                                      opacity: Math.max(0, (1 - introP) * 0.45)
                                    }}
                                  />
                                </div>
                              </div>

                              {/* BOTTOM HALF OF PURE WHITE PANEL */}
                              <div
                                className={`relative w-full overflow-hidden ${showPaperBg ? 'px-2.5' : 'shadow-lg'
                                  }`}
                                style={{
                                  marginTop: introP < 0.05 ? '-1px' : '0px',
                                  paddingBottom: showPaperBg ? '4px' : '0px',
                                  borderTopLeftRadius:
                                    introP > 0.5 ? (showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px') : '0px',
                                  borderTopRightRadius:
                                    introP > 0.5 ? (showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px') : '0px',
                                  borderBottomLeftRadius: showPaperBg ? '0px' : '8px',
                                  borderBottomRightRadius: showPaperBg ? '0px' : '8px',
                                  ...(showPaperBg
                                    ? {
                                      backgroundColor: theme.bg,
                                      borderLeft: `1px solid ${theme.border}`,
                                      borderRight: `1px solid ${theme.border}`,
                                      borderTop: introP > 0.5 ? `1px solid ${theme.border}` : 'none',
                                      backgroundImage:
                                        'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(0,0,0,0.025) 22px, rgba(0,0,0,0.025) 23px)'
                                    }
                                    : { backgroundColor: '#ffffff' })
                                }}
                              >
                                <div
                                  className="relative w-full overflow-hidden"
                                  style={{
                                    aspectRatio: halfAspect,
                                    borderTopLeftRadius: introP > 0.5 ? '8px' : '0px',
                                    borderTopRightRadius: introP > 0.5 ? '8px' : '0px',
                                    borderBottomLeftRadius: '8px',
                                    borderBottomRightRadius: '8px'
                                  }}
                                >
                                  {introP > 0 && (
                                    <div
                                      className="pointer-events-none absolute inset-0"
                                      style={{
                                        backgroundColor: '#000000',
                                        opacity: introP * 0.35
                                      }}
                                    />
                                  )}
                                  {showFoldCrease && (
                                    <div className="pointer-events-none absolute top-0 inset-x-0 h-[1px] bg-black/20 z-10" />
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {displayPanels.map((panel, idx) => {
                        const isFoldedAway = idx < safeActiveIndex;
                        const isCurrentFull = idx === safeActiveIndex;
                        const isNextIncoming = idx === safeActiveIndex + 1;
                        const isWaitingBelow = idx > safeActiveIndex;
                        const isLastPanel = idx === displayPanels.length - 1;
                        const isFinalSparkle = isAtEnd && isCurrentFull && endingEffect;

                        // Only the TOP HALF of the current image folds downward (0deg -> -180deg)
                        // around the middle seam, landing directly over BottomHalf(idx) with TopHalf(idx + 1) on its back!
                        const p = isCurrentFull ? dragProgress : 0;
                        const nextP = isNextIncoming ? dragProgress : 0;
                        const nextPanel = displayPanels[idx + 1];
                        const imgBorderCss =
                          imageBorderWidth > 0 ? `${imageBorderWidth}px ${imageBorderStyle} ${imageBorderColor}` : 'none';

                        if (isFoldedAway) return null;

                        return (
                          <div
                            key={panel.id}
                            className="relative w-full"
                            style={{
                              marginTop: showPaperBg
                                ? (isWaitingBelow ? '-1px' : '0px')
                                : isCurrentFull
                                  ? '0px'
                                  : isNextIncoming
                                    ? `${(1 - nextP) * panelGapPx}px`
                                    : `${panelGapPx}px`
                            }}
                          >
                            {/* Fold crease separator above waiting bottom-half images */}
                            {isWaitingBelow && !showPaperBg && (
                              <div
                                className="w-full h-[2px] mb-1.5"
                                style={{
                                  backgroundColor: theme.foldShadow,
                                  opacity: isNextIncoming ? 0.6 * (1 - nextP) : 0.6
                                }}
                              />
                            )}

                            {/* IMAGE CONTAINER */}
                            <div
                              className={`relative w-full flex flex-col ${isFinalSparkle ? 'ring-2 ring-amber-400 shadow-lg shadow-amber-400/30 rounded-lg' : ''
                                }`}
                              style={{
                                transformStyle: 'preserve-3d',
                                '--m-amp': endingMotionIntensity,
                                '--o-amp': endingOverlayScale,
                                animation: isFinalSparkle
                                  ? endingMotion === 'pop'
                                    ? `storyCardPop ${endingMotionSpeed}s cubic-bezier(0.22, 1, 0.36, 1) infinite`
                                    : endingMotion === 'pulse'
                                      ? `storyCardPulse ${endingMotionSpeed}s ease-in-out infinite`
                                      : endingMotion === 'wiggle'
                                        ? `storyCardWiggle ${endingMotionSpeed}s ease-in-out infinite`
                                        : endingMotion === 'heartbeat'
                                          ? `storyCardHeartbeat ${endingMotionSpeed}s ease-in-out infinite`
                                          : endingMotion === 'float'
                                            ? `storyCardFloat ${endingMotionSpeed}s ease-in-out infinite`
                                            : endingMotion === 'jello'
                                              ? `storyCardJello ${endingMotionSpeed}s ease-in-out infinite`
                                              : undefined
                                  : undefined
                              }}
                            >
                              {/* TOP HALF FLAP (ONLY on the active image!):
                            Rotates 0deg -> -180deg around its bottom edge (middle seam).
                            Paper backing is attached directly to the flap so the paper folds WITH the image! */}
                              {isCurrentFull && (
                                <div
                                  ref={activeTopHalfRef}
                                  className="relative w-full origin-bottom z-20"
                                  style={{
                                    transform: p > 0 ? `rotateX(${-180 * p}deg)` : undefined,
                                    transformStyle: p > 0 ? 'preserve-3d' : undefined
                                  }}
                                >
                                  {/* FRONT FACE: Top Half of current image + paper backing */}
                                  <div
                                    className={`relative w-full overflow-hidden ${showPaperBg
                                        ? `px-2.5 pt-1 ${paperRoundedCorners ? 'rounded-t-xl' : ''} ${showFoldCrease ? 'shadow-md' : ''}`
                                        : 'rounded-t-lg'
                                      }`}
                                    style={{
                                      backfaceVisibility: 'hidden',
                                      borderTopLeftRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                      borderTopRightRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                      ...(showPaperBg
                                        ? {
                                          backgroundColor: theme.bg,
                                          borderLeft: `1px solid ${theme.border}`,
                                          borderRight: `1px solid ${theme.border}`,
                                          borderTop: `1px solid ${theme.border}`,
                                          backgroundImage:
                                            'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(0,0,0,0.025) 22px, rgba(0,0,0,0.025) 23px)'
                                        }
                                        : {})
                                    }}
                                  >
                                    <div
                                      className="relative w-full overflow-hidden rounded-t-lg"
                                      style={{
                                        aspectRatio: halfAspect,
                                        borderTop: imgBorderCss,
                                        borderLeft: imgBorderCss,
                                        borderRight: imgBorderCss
                                      }}
                                    >
                                      <div
                                        className="absolute top-0 left-0 w-full h-[200%]"
                                        style={{ containerType: 'size' }}
                                      >
                                        {panel.isChannelIntroText ? (
                                          <div
                                            className={`${
                                              rotateImagesUpright
                                                ? 'absolute left-1/2 top-1/2'
                                                : 'w-full h-full'
                                            } flex flex-col items-center text-center px-6 select-none pointer-events-none ${
                                              channelIntroAlign === 'top'
                                                ? 'justify-start pt-7'
                                                : channelIntroAlign === 'bottom'
                                                  ? 'justify-end pb-7'
                                                  : 'justify-center py-4'
                                            }`}
                                            style={{
                                              backgroundColor: channelIntroUsePaperBg ? 'transparent' : channelIntroBgColor,
                                              color: channelIntroTextColor,
                                              gap: `${channelIntroGap}px`,
                                              fontFamily: 'ui-sans-serif, system-ui, sans-serif',
                                              textTransform: channelIntroTransform,
                                              ...(rotateImagesUpright
                                                ? {
                                                    width: '100cqh',
                                                    height: '100cqw',
                                                    transform: 'translate(-50%, -50%) rotate(90deg)'
                                                  }
                                                : {})
                                            }}
                                          >
                                            <div
                                              className={`flex flex-col items-center justify-center ${
                                                channelIntroTemplate === 'badge'
                                                  ? 'px-6 py-4 rounded-2xl border-2 border-dashed'
                                                  : ''
                                              }`}
                                              style={{
                                                gap: `${channelIntroGap}px`,
                                                ...(channelIntroTemplate === 'badge'
                                                  ? {
                                                      borderColor: channelIntroTextColor,
                                                      backgroundColor: 'rgba(255,255,255,0.06)'
                                                    }
                                                  : {})
                                              }}
                                            >
                                              {channelIntroTemplate === 'gradient' && (
                                                <div className="flex items-center gap-2 text-xs opacity-80">
                                                  <span>✦</span>
                                                  <span className="w-8 h-[2px] rounded-full" style={{ backgroundColor: channelIntroTextColor }} />
                                                  <span>✦</span>
                                                </div>
                                              )}
                                              {channelIntroTitle.trim() && (
                                                <div
                                                  className={`tracking-wide leading-tight ${
                                                    channelIntroTemplate === 'gradient'
                                                      ? 'bg-gradient-to-r from-sky-400 via-purple-400 to-pink-500 bg-clip-text text-transparent'
                                                      : ''
                                                  }`}
                                                  style={{
                                                    fontSize: `${channelIntroTitleSize}px`,
                                                    fontWeight: Number(channelIntroTitleWeight),
                                                    ...(channelIntroTemplate === 'comic'
                                                      ? {
                                                          WebkitTextStroke: '1.5px #0f172a',
                                                          textShadow: '3px 3px 0px #0f172a'
                                                        }
                                                      : channelIntroTemplate === 'neon'
                                                        ? {
                                                            textShadow: `0 0 10px ${channelIntroTextColor}, 0 0 22px ${channelIntroTextColor}`
                                                          }
                                                        : {})
                                                  }}
                                                >
                                                  {channelIntroTitle}
                                                </div>
                                              )}
                                              {channelIntroSubtitle.trim() && (
                                                <div
                                                  className={`font-semibold leading-snug max-w-[90%] ${
                                                    channelIntroTemplate === 'gradient' || channelIntroTemplate === 'comic'
                                                      ? 'px-3.5 py-1 rounded-full'
                                                      : 'opacity-85'
                                                  }`}
                                                  style={{
                                                    fontSize: `${channelIntroSubtitleSize}px`,
                                                    ...(channelIntroTemplate === 'gradient'
                                                      ? {
                                                          backgroundColor: 'rgba(15, 23, 42, 0.85)',
                                                          color: '#ffffff',
                                                          boxShadow: '0 4px 12px rgba(0,0,0,0.18)'
                                                        }
                                                      : channelIntroTemplate === 'comic'
                                                        ? {
                                                            backgroundColor: '#fde047',
                                                            color: '#0f172a',
                                                            border: '2px solid #0f172a',
                                                            boxShadow: '2px 2px 0px #0f172a'
                                                          }
                                                        : {})
                                                  }}
                                                >
                                                  {channelIntroSubtitle}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        ) : (
                                          <img
                                            src={panel.image}
                                            alt={`Nửa trên ảnh ${idx + 1}`}
                                            className={
                                              rotateImagesUpright
                                                ? 'absolute left-1/2 top-1/2 max-w-none object-cover object-center pointer-events-none'
                                                : 'w-full h-full object-cover object-center pointer-events-none'
                                            }
                                            style={
                                              rotateImagesUpright
                                                ? {
                                                  width: '100cqh',
                                                  height: '100cqw',
                                                  transform: 'translate(-50%, -50%) rotate(90deg)'
                                                }
                                                : undefined
                                            }
                                          />
                                        )}
                                      </div>
                                    </div>
                                    {/* Subtle paper shadow as front face tilts forward */}
                                    {p > 0 && (
                                      <div
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                          background: `linear-gradient(to bottom, ${theme.foldShadow}, rgba(0,0,0,0.35))`,
                                          opacity: Math.min(1, p * 1.4) * 0.55
                                        }}
                                      />
                                    )}
                                  </div>

                                  {/* BACK FACE: Top Half of NEXT image + paper backing (revealed as flap passes -90deg!) */}
                                  {nextPanel && (
                                    <div
                                      className={`absolute inset-0 overflow-hidden ${showPaperBg
                                          ? `px-2.5 pt-1 ${paperRoundedCorners ? 'rounded-t-xl' : ''} ${showFoldCrease ? 'shadow-md' : ''}`
                                          : 'rounded-t-lg'
                                        }`}
                                      style={{
                                        backfaceVisibility: 'hidden',
                                        transform: 'rotateX(180deg)',
                                        borderTopLeftRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                        borderTopRightRadius: showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px',
                                        ...(showPaperBg
                                          ? {
                                            backgroundColor: theme.bg,
                                            borderLeft: `1px solid ${theme.border}`,
                                            borderRight: `1px solid ${theme.border}`,
                                            borderTop: `1px solid ${theme.border}`,
                                            backgroundImage:
                                              'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(0,0,0,0.025) 22px, rgba(0,0,0,0.025) 23px)'
                                          }
                                          : {})
                                      }}
                                    >
                                      <div
                                        className="relative w-full overflow-hidden rounded-t-lg"
                                        style={{
                                          aspectRatio: halfAspect,
                                          borderTop: imgBorderCss,
                                          borderLeft: imgBorderCss,
                                          borderRight: imgBorderCss
                                        }}
                                      >
                                        <div
                                          className="absolute top-0 left-0 w-full h-[200%]"
                                          style={{ containerType: 'size' }}
                                        >
                                          <img
                                            src={nextPanel.image}
                                            alt={`Nửa trên ảnh ${idx + 2}`}
                                            className={
                                              rotateImagesUpright
                                                ? 'absolute left-1/2 top-1/2 max-w-none object-cover object-center pointer-events-none'
                                                : 'w-full h-full object-cover object-center pointer-events-none'
                                            }
                                            style={
                                              rotateImagesUpright
                                                ? {
                                                  width: '100cqh',
                                                  height: '100cqw',
                                                  transform: 'translate(-50%, -50%) rotate(90deg)'
                                                }
                                                : undefined
                                            }
                                          />
                                        </div>
                                      </div>
                                      {/* Soft shading fading out as back face lands flat */}
                                      <div
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                          backgroundColor: '#000000',
                                          opacity: Math.max(0, (1 - p) * 0.45)
                                        }}
                                      />
                                    </div>
                                  )}

                                </div>
                              )}

                              {/* Zero-gap seam: TopHalf and BottomHalf sit flush with 0px gap */}

                              {/* BOTTOM HALF:
                            Connects seamlessly into 1 continuous long paper strip when showPaperBg is ON */}
                              <div
                                className={`relative w-full overflow-hidden ${showPaperBg ? 'px-2.5' : 'shadow-lg'
                                  }`}
                                style={{
                                  marginTop: isCurrentFull && p < 0.05 ? '-1px' : '0px',
                                  paddingTop: showPaperBg && isWaitingBelow ? `${(isNextIncoming ? (1 - nextP) * panelGapPx : panelGapPx) + 1}px` : '0px',
                                  paddingBottom: showPaperBg ? (isLastPanel ? '10px' : '4px') : '0px',
                                  borderTopLeftRadius:
                                    isCurrentFull && p > 0.5
                                      ? showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px'
                                      : !showPaperBg && isWaitingBelow && nextP < 0.5 ? '6px' : '0px',
                                  borderTopRightRadius:
                                    isCurrentFull && p > 0.5
                                      ? showPaperBg ? (paperRoundedCorners ? '12px' : '0px') : '8px'
                                      : !showPaperBg && isWaitingBelow && nextP < 0.5 ? '6px' : '0px',
                                  borderBottomLeftRadius: showPaperBg ? (isLastPanel && paperRoundedCorners ? '12px' : '0px') : '8px',
                                  borderBottomRightRadius: showPaperBg ? (isLastPanel && paperRoundedCorners ? '12px' : '0px') : '8px',
                                  ...(showPaperBg
                                    ? {
                                      backgroundColor: theme.bg,
                                      borderLeft: `1px solid ${theme.border}`,
                                      borderRight: `1px solid ${theme.border}`,
                                      borderBottom: isLastPanel ? `1px solid ${theme.border}` : 'none',
                                      borderTop: isCurrentFull && p > 0.5 ? `1px solid ${theme.border}` : 'none',
                                      backgroundImage:
                                        'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(0,0,0,0.025) 22px, rgba(0,0,0,0.025) 23px)'
                                    }
                                    : {})
                                }}
                              >
                                {/* Văn bản chèn vào khoảng trống giữa các ảnh */}
                                {showPaperBg && isWaitingBelow && showGapDivider && panelGapPx > 0 && gapDividerText.trim() && (
                                  <div
                                    className="pointer-events-none absolute top-0 left-0 right-0 flex items-center justify-center gap-2 px-3 overflow-hidden select-none"
                                    style={{
                                      height: `${isNextIncoming ? (1 - nextP) * panelGapPx : panelGapPx}px`,
                                      opacity: (isNextIncoming ? Math.max(0, 1 - nextP) : 1) * gapDividerOpacity,
                                      color: gapDividerColor
                                    }}
                                  >
                                    {(gapDividerDecor === 'dashed' || gapDividerDecor === 'solid') && (
                                      <span
                                        className={`flex-1 border-t opacity-50 ${gapDividerDecor === 'dashed' ? 'border-dashed' : 'border-solid'
                                          }`}
                                        style={{ borderColor: gapDividerColor }}
                                      />
                                    )}
                                    {gapDividerDecor === 'dots' && (
                                      <span
                                        className={`opacity-60 tracking-[0.25em] ${gapDividerDecorRepeat ? 'flex-1 overflow-hidden whitespace-nowrap text-center' : ''}`}
                                        style={{ fontSize: `${Math.max(8, gapDividerFontSize - 1)}px` }}
                                      >
                                        {gapDividerDecorRepeat ? '•'.repeat(30) : '•••'}
                                      </span>
                                    )}
                                    {gapDividerDecor === 'stars' && (
                                      <span
                                        className={`opacity-70 ${gapDividerDecorRepeat ? 'flex-1 overflow-hidden whitespace-nowrap text-center tracking-[0.2em]' : ''}`}
                                        style={{ fontSize: `${Math.max(8, gapDividerFontSize)}px` }}
                                      >
                                        {gapDividerDecorRepeat ? '✦'.repeat(24) : '✦ ✦'}
                                      </span>
                                    )}
                                    {gapDividerDecor === 'custom' && gapDividerDecorCustom && (
                                      <span
                                        className={gapDividerDecorRepeat ? 'flex-1 overflow-hidden whitespace-nowrap text-center tracking-[0.15em]' : ''}
                                        style={{ fontSize: `${Math.max(8, gapDividerFontSize)}px` }}
                                      >
                                        {gapDividerDecorRepeat ? `${gapDividerDecorCustom} `.repeat(20) : gapDividerDecorCustom}
                                      </span>
                                    )}
                                    <span
                                      className="inline-flex items-center gap-1.5 font-bold tracking-widest whitespace-nowrap shrink-0"
                                      style={{ fontSize: `${gapDividerFontSize}px`, lineHeight: 1 }}
                                    >
                                      {gapDividerIcon === 'youtube' && (
                                        <svg
                                          width={Math.max(12, gapDividerFontSize + 3)}
                                          height={Math.max(12, gapDividerFontSize + 3)}
                                          viewBox="0 0 24 24"
                                          className="shrink-0"
                                        >
                                          <path
                                            fill="#FF0000"
                                            d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8z"
                                          />
                                          <path fill="#FFFFFF" d="M9.6 15.6V8.4L15.8 12l-6.2 3.6z" />
                                        </svg>
                                      )}
                                      {gapDividerIcon === 'facebook' && (
                                        <svg
                                          width={Math.max(12, gapDividerFontSize + 2)}
                                          height={Math.max(12, gapDividerFontSize + 2)}
                                          viewBox="0 0 24 24"
                                          className="shrink-0"
                                        >
                                          <circle cx="12" cy="12" r="11" fill="#1877F2" />
                                          <path
                                            fill="#FFFFFF"
                                            d="M15.4 12.7l.4-2.7h-2.6V8.2c0-.7.4-1.5 1.5-1.5h1.2V4.4s-1.1-.2-2.1-.2c-2.2 0-3.6 1.3-3.6 3.7v2.1H7.8v2.7h2.4v6.6h3v-6.6h2.2z"
                                          />
                                        </svg>
                                      )}
                                      {gapDividerIcon === 'tiktok' && (
                                        <svg
                                          width={Math.max(12, gapDividerFontSize + 2)}
                                          height={Math.max(12, gapDividerFontSize + 2)}
                                          viewBox="0 0 24 24"
                                          className="shrink-0"
                                        >
                                          <rect x="1" y="1" width="22" height="22" rx="6" fill="#0f172a" />
                                          <path
                                            fill="#25F4EE"
                                            d="M15.8 6.4a4.1 4.1 0 0 0 2.4 1.3v2.3a6.3 6.3 0 0 1-2.4-.7v4.3a4.6 4.6 0 1 1-4.6-4.6c.3 0 .6 0 .8.1v2.4a2.2 2.2 0 1 0 1.5 2.1V5.2h2.3v1.2z"
                                            transform="translate(-0.5, -0.3)"
                                          />
                                          <path
                                            fill="#FE2C55"
                                            d="M15.8 6.4a4.1 4.1 0 0 0 2.4 1.3v2.3a6.3 6.3 0 0 1-2.4-.7v4.3a4.6 4.6 0 1 1-4.6-4.6c.3 0 .6 0 .8.1v2.4a2.2 2.2 0 1 0 1.5 2.1V5.2h2.3v1.2z"
                                            transform="translate(0.5, 0.3)"
                                          />
                                          <path
                                            fill="#FFFFFF"
                                            d="M15.8 6.4a4.1 4.1 0 0 0 2.4 1.3v2.3a6.3 6.3 0 0 1-2.4-.7v4.3a4.6 4.6 0 1 1-4.6-4.6c.3 0 .6 0 .8.1v2.4a2.2 2.2 0 1 0 1.5 2.1V5.2h2.3v1.2z"
                                          />
                                        </svg>
                                      )}
                                      {gapDividerIcon === 'instagram' && (
                                        <svg
                                          width={Math.max(12, gapDividerFontSize + 2)}
                                          height={Math.max(12, gapDividerFontSize + 2)}
                                          viewBox="0 0 24 24"
                                          className="shrink-0"
                                        >
                                          <rect x="2" y="2" width="20" height="20" rx="6" fill="#E4405F" />
                                          <circle cx="12" cy="12" r="4.2" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                                          <circle cx="17.2" cy="6.8" r="1.2" fill="#FFFFFF" />
                                        </svg>
                                      )}
                                      <span>{gapDividerText}</span>
                                    </span>
                                    {(gapDividerDecor === 'dashed' || gapDividerDecor === 'solid') && (
                                      <span
                                        className={`flex-1 border-t opacity-50 ${gapDividerDecor === 'dashed' ? 'border-dashed' : 'border-solid'
                                          }`}
                                        style={{ borderColor: gapDividerColor }}
                                      />
                                    )}
                                    {gapDividerDecor === 'dots' && (
                                      <span
                                        className={`opacity-60 tracking-[0.25em] ${gapDividerDecorRepeat ? 'flex-1 overflow-hidden whitespace-nowrap text-center' : ''}`}
                                        style={{ fontSize: `${Math.max(8, gapDividerFontSize - 1)}px` }}
                                      >
                                        {gapDividerDecorRepeat ? '•'.repeat(30) : '•••'}
                                      </span>
                                    )}
                                    {gapDividerDecor === 'stars' && (
                                      <span
                                        className={`opacity-70 ${gapDividerDecorRepeat ? 'flex-1 overflow-hidden whitespace-nowrap text-center tracking-[0.2em]' : ''}`}
                                        style={{ fontSize: `${Math.max(8, gapDividerFontSize)}px` }}
                                      >
                                        {gapDividerDecorRepeat ? '✦'.repeat(24) : '✦ ✦'}
                                      </span>
                                    )}
                                    {gapDividerDecor === 'custom' && gapDividerDecorCustom && (
                                      <span
                                        className={gapDividerDecorRepeat ? 'flex-1 overflow-hidden whitespace-nowrap text-center tracking-[0.15em]' : ''}
                                        style={{ fontSize: `${Math.max(8, gapDividerFontSize)}px` }}
                                      >
                                        {gapDividerDecorRepeat ? `${gapDividerDecorCustom} `.repeat(20) : gapDividerDecorCustom}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* Subtle horizontal fold crease line between panels on the continuous paper strip */}
                                {showPaperBg && isWaitingBelow && showFoldCrease && (
                                  <div
                                    className="w-full h-[1px] mb-1.5"
                                    style={{
                                      backgroundColor: theme.foldShadow,
                                      opacity: isNextIncoming ? 0.35 * (1 - nextP) : 0.35
                                    }}
                                  />
                                )}
                                <div
                                  className="relative w-full overflow-hidden"
                                  style={{
                                    aspectRatio: halfAspect,
                                    borderTopLeftRadius: isCurrentFull && p > 0.5 ? '8px' : '0px',
                                    borderTopRightRadius: isCurrentFull && p > 0.5 ? '8px' : '0px',
                                    borderBottomLeftRadius: '8px',
                                    borderBottomRightRadius: '8px',
                                    borderLeft: imgBorderCss,
                                    borderRight: imgBorderCss,
                                    borderBottom: imgBorderCss,
                                    borderTop: 'none'
                                  }}
                                >
                                  <div
                                    className="absolute bottom-0 left-0 w-full h-[200%]"
                                    style={{ containerType: 'size' }}
                                  >
                                    {panel.isChannelIntroText ? (
                                      <div
                                        className={`${
                                          rotateImagesUpright
                                            ? 'absolute left-1/2 top-1/2'
                                            : 'w-full h-full'
                                        } flex flex-col items-center text-center px-6 select-none pointer-events-none ${
                                          channelIntroAlign === 'top'
                                            ? 'justify-start pt-7'
                                            : channelIntroAlign === 'bottom'
                                              ? 'justify-end pb-7'
                                              : 'justify-center py-4'
                                        }`}
                                        style={{
                                          backgroundColor: channelIntroUsePaperBg ? 'transparent' : channelIntroBgColor,
                                          color: channelIntroTextColor,
                                          gap: `${channelIntroGap}px`,
                                          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
                                          textTransform: channelIntroTransform,
                                          ...(rotateImagesUpright
                                            ? {
                                                width: '100cqh',
                                                height: '100cqw',
                                                transform: 'translate(-50%, -50%) rotate(90deg)'
                                              }
                                            : {})
                                        }}
                                      >
                                        <div
                                          className={`flex flex-col items-center justify-center ${
                                            channelIntroTemplate === 'badge'
                                              ? 'px-6 py-4 rounded-2xl border-2 border-dashed'
                                              : ''
                                          }`}
                                          style={{
                                            gap: `${channelIntroGap}px`,
                                            ...(channelIntroTemplate === 'badge'
                                              ? {
                                                  borderColor: channelIntroTextColor,
                                                  backgroundColor: 'rgba(255,255,255,0.06)'
                                                }
                                              : {})
                                          }}
                                        >
                                          {channelIntroTemplate === 'gradient' && (
                                            <div className="flex items-center gap-2 text-xs opacity-80">
                                              <span>✦</span>
                                              <span className="w-8 h-[2px] rounded-full" style={{ backgroundColor: channelIntroTextColor }} />
                                              <span>✦</span>
                                            </div>
                                          )}
                                          {channelIntroTitle.trim() && (
                                            <div
                                              className={`tracking-wide leading-tight ${
                                                channelIntroTemplate === 'gradient'
                                                  ? 'bg-gradient-to-r from-sky-400 via-purple-400 to-pink-500 bg-clip-text text-transparent'
                                                  : ''
                                              }`}
                                              style={{
                                                fontSize: `${channelIntroTitleSize}px`,
                                                fontWeight: Number(channelIntroTitleWeight),
                                                ...(channelIntroTemplate === 'comic'
                                                  ? {
                                                      WebkitTextStroke: '1.5px #0f172a',
                                                      textShadow: '3px 3px 0px #0f172a'
                                                    }
                                                  : channelIntroTemplate === 'neon'
                                                    ? {
                                                        textShadow: `0 0 10px ${channelIntroTextColor}, 0 0 22px ${channelIntroTextColor}`
                                                      }
                                                    : {})
                                              }}
                                            >
                                              {channelIntroTitle}
                                            </div>
                                          )}
                                          {channelIntroSubtitle.trim() && (
                                            <div
                                              className={`font-semibold leading-snug max-w-[90%] ${
                                                channelIntroTemplate === 'gradient' || channelIntroTemplate === 'comic'
                                                  ? 'px-3.5 py-1 rounded-full'
                                                  : 'opacity-85'
                                              }`}
                                              style={{
                                                fontSize: `${channelIntroSubtitleSize}px`,
                                                ...(channelIntroTemplate === 'gradient'
                                                  ? {
                                                      backgroundColor: 'rgba(15, 23, 42, 0.85)',
                                                      color: '#ffffff',
                                                      boxShadow: '0 4px 12px rgba(0,0,0,0.18)'
                                                    }
                                                  : channelIntroTemplate === 'comic'
                                                    ? {
                                                        backgroundColor: '#fde047',
                                                        color: '#0f172a',
                                                        border: '2px solid #0f172a',
                                                        boxShadow: '2px 2px 0px #0f172a'
                                                      }
                                                    : {})
                                              }}
                                            >
                                              {channelIntroSubtitle}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ) : (
                                      <img
                                        src={panel.image}
                                        alt={`Nửa dưới ảnh ${idx + 1}`}
                                        className={
                                          rotateImagesUpright
                                            ? 'absolute left-1/2 top-1/2 max-w-none object-cover object-center pointer-events-none'
                                            : 'w-full h-full object-cover object-center pointer-events-none'
                                        }
                                        style={
                                          rotateImagesUpright
                                            ? {
                                              width: '100cqh',
                                              height: '100cqw',
                                              transform: 'translate(-50%, -50%) rotate(90deg)'
                                            }
                                            : undefined
                                        }
                                      />
                                    )}
                                  </div>

                                  {/* Shadow cast onto BottomHalf as TopHalf folds down over it */}
                                  {isCurrentFull && p > 0 && (
                                    <div
                                      className="pointer-events-none absolute inset-0"
                                      style={{
                                        backgroundColor: '#000000',
                                        opacity: p * 0.35
                                      }}
                                    />
                                  )}

                                  {/* Subtle 1px fold crease overlay (0px layout height so no gap bleeds through) */}
                                  {isCurrentFull && showFoldCrease && (
                                    <div className="pointer-events-none absolute top-0 inset-x-0 h-[1px] bg-black/20 z-10" />
                                  )}

                                  {/* Subtle shadow at top of waiting half to look like folded paper */}
                                  {isWaitingBelow && showFoldCrease && (
                                    <div
                                      className="pointer-events-none absolute inset-x-0 top-0 h-3"
                                      style={{
                                        background: `linear-gradient(to bottom, ${theme.foldShadow}, transparent)`,
                                        opacity: isNextIncoming ? 1 - nextP : 1
                                      }}
                                    />
                                  )}
                                </div>
                              </div>

                              {/* Ending effects on final merged image */}
                              {isFinalSparkle && (
                                <>
                                  <style>{`
                              @keyframes storyConfettiDrop {
                                0% { transform: translate(0, 0) scale(0.4) rotate(0deg); opacity: 1; }
                                100% { transform: translate(calc(var(--tx) * var(--o-amp, 1)), calc(var(--ty) * var(--o-amp, 1))) scale(1) rotate(var(--rot)); opacity: 0; }
                              }
                              @keyframes storyShineSweep {
                                0% { transform: translateX(-140%) skewX(-22deg); opacity: 0; }
                                20% { opacity: 0.75; }
                                80% { opacity: 0.75; }
                                100% { transform: translateX(240%) skewX(-22deg); opacity: 0; }
                              }
                              @keyframes storyPopBounce {
                                0%, 100% { box-shadow: 0 0 8px 2px rgba(251, 191, 36, 0.25); }
                                50% { box-shadow: 0 0 calc(26px * var(--o-amp, 1)) calc(8px * var(--o-amp, 1)) rgba(251, 191, 36, 0.65); }
                              }
                              @keyframes storyCardPop {
                                0%, 100% { transform: scale(1); }
                                30% { transform: scale(calc(1 + 0.06 * var(--m-amp, 1))); }
                                60% { transform: scale(calc(1 - 0.02 * var(--m-amp, 1))); }
                              }
                              @keyframes storyCardPulse {
                                0%, 100% { transform: scale(1); }
                                50% { transform: scale(calc(1 + 0.06 * var(--m-amp, 1))); }
                              }
                              @keyframes storyCardWiggle {
                                0%, 100% { transform: rotate(0deg) scale(1); }
                                25% { transform: rotate(calc(-2.5deg * var(--m-amp, 1))) scale(calc(1 + 0.03 * var(--m-amp, 1))); }
                                50% { transform: rotate(0deg) scale(calc(1 + 0.045 * var(--m-amp, 1))); }
                                75% { transform: rotate(calc(2.5deg * var(--m-amp, 1))) scale(calc(1 + 0.03 * var(--m-amp, 1))); }
                              }
                              @keyframes storyCardHeartbeat {
                                0%, 100% { transform: scale(1); }
                                15% { transform: scale(calc(1 + 0.075 * var(--m-amp, 1))); }
                                30% { transform: scale(1.01); }
                                45% { transform: scale(calc(1 + 0.055 * var(--m-amp, 1))); }
                                65% { transform: scale(1); }
                              }
                              @keyframes storyCardFloat {
                                0%, 100% { transform: translateY(0px) scale(1); }
                                50% { transform: translateY(calc(-7px * var(--m-amp, 1))) scale(calc(1 + 0.025 * var(--m-amp, 1))); }
                              }
                              @keyframes storyCardJello {
                                0%, 100% { transform: scale3d(1, 1, 1); }
                                25% { transform: scale3d(calc(1 + 0.055 * var(--m-amp, 1)), calc(1 - 0.045 * var(--m-amp, 1)), 1); }
                                50% { transform: scale3d(calc(1 - 0.035 * var(--m-amp, 1)), calc(1 + 0.045 * var(--m-amp, 1)), 1); }
                                75% { transform: scale3d(calc(1 + 0.025 * var(--m-amp, 1)), calc(1 - 0.02 * var(--m-amp, 1)), 1); }
                              }
                              @keyframes storyRainbowBorder {
                                0% { box-shadow: 0 0 calc(18px * var(--o-amp, 1)) calc(4px * var(--o-amp, 1)) rgba(244, 63, 94, 0.75); border-color: #f43f5e; }
                                33% { box-shadow: 0 0 calc(20px * var(--o-amp, 1)) calc(5px * var(--o-amp, 1)) rgba(56, 189, 248, 0.75); border-color: #38bdf8; }
                                66% { box-shadow: 0 0 calc(20px * var(--o-amp, 1)) calc(5px * var(--o-amp, 1)) rgba(168, 85, 247, 0.75); border-color: #a855f7; }
                                100% { box-shadow: 0 0 calc(18px * var(--o-amp, 1)) calc(4px * var(--o-amp, 1)) rgba(244, 63, 94, 0.75); border-color: #f43f5e; }
                              }
                              @keyframes storyRippleOut {
                                0% { transform: scale(0.96); opacity: 0.85; }
                                100% { transform: scale(calc(1 + 0.22 * var(--o-amp, 1))); opacity: 0; }
                              }
                              @keyframes storyHeartRise {
                                0% { transform: translateY(0) scale(0.5); opacity: 0; }
                                20% { opacity: 1; }
                                100% { transform: translateY(calc(-58px * var(--o-amp, 1))) scale(1.15); opacity: 0; }
                              }
                            `}</style>

                                  {endingOverlay === 'confetti' && (
                                    <div className="pointer-events-none absolute inset-0 overflow-visible z-30">
                                      {[
                                        { left: '12%', top: '12%', tx: '-42px', ty: '-52px', rot: '220deg', color: '#f43f5e', delay: '0s' },
                                        { left: '28%', top: '8%', tx: '-18px', ty: '-64px', rot: '-190deg', color: '#facc15', delay: '0.05s' },
                                        { left: '50%', top: '6%', tx: '8px', ty: '-68px', rot: '260deg', color: '#38bdf8', delay: '0.02s' },
                                        { left: '74%', top: '10%', tx: '34px', ty: '-56px', rot: '-240deg', color: '#4ade80', delay: '0.06s' },
                                        { left: '88%', top: '16%', tx: '48px', ty: '-40px', rot: '180deg', color: '#a855f7', delay: '0.04s' },
                                        { left: '10%', top: '84%', tx: '-46px', ty: '44px', rot: '-210deg', color: '#fb923c', delay: '0.08s' },
                                        { left: '35%', top: '88%', tx: '-14px', ty: '54px', rot: '195deg', color: '#38bdf8', delay: '0.03s' },
                                        { left: '68%', top: '88%', tx: '22px', ty: '52px', rot: '-175deg', color: '#f43f5e', delay: '0.07s' },
                                        { left: '88%', top: '82%', tx: '44px', ty: '42px', rot: '230deg', color: '#facc15', delay: '0.05s' }
                                      ].map((c, ci) => (
                                        <span
                                          key={ci}
                                          className="absolute w-2.5 h-2.5 rounded-sm"
                                          style={{
                                            left: c.left,
                                            top: c.top,
                                            backgroundColor: c.color,
                                            '--tx': c.tx,
                                            '--ty': c.ty,
                                            '--rot': c.rot,
                                            animation: `storyConfettiDrop ${endingOverlaySpeed}s cubic-bezier(0.2, 0.8, 0.2, 1) ${c.delay} infinite`
                                          }}
                                        />
                                      ))}
                                    </div>
                                  )}

                                  {endingOverlay === 'shine' && (
                                    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg z-30">
                                      <div
                                        className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent"
                                        style={{ animation: `storyShineSweep ${endingOverlaySpeed}s ease-in-out infinite` }}
                                      />
                                    </div>
                                  )}

                                  {endingOverlay === 'glow' && (
                                    <div
                                      className="pointer-events-none absolute inset-0 rounded-lg z-30"
                                      style={{ animation: `storyPopBounce ${endingOverlaySpeed}s ease-in-out infinite` }}
                                    />
                                  )}

                                  {endingOverlay === 'rainbow' && (
                                    <div
                                      className="pointer-events-none absolute inset-0 rounded-lg border-2 z-30"
                                      style={{ animation: `storyRainbowBorder ${endingOverlaySpeed}s linear infinite` }}
                                    />
                                  )}

                                  {endingOverlay === 'ripple' && (
                                    <div className="pointer-events-none absolute inset-0 overflow-visible z-30">
                                      <div
                                        className="absolute inset-0 rounded-lg border-2 border-amber-300"
                                        style={{ animation: `storyRippleOut ${endingOverlaySpeed}s ease-out infinite` }}
                                      />
                                      <div
                                        className="absolute inset-0 rounded-lg border-2 border-sky-300"
                                        style={{ animation: `storyRippleOut ${endingOverlaySpeed}s ease-out ${endingOverlaySpeed / 2}s infinite` }}
                                      />
                                    </div>
                                  )}

                                  {endingOverlay === 'hearts' && (
                                    <div className="pointer-events-none absolute inset-0 overflow-visible z-30">
                                      {[
                                        { left: '14%', top: '75%', delay: '0s', emoji: '💖' },
                                        { left: '34%', top: '82%', delay: '0.35s', emoji: '❤️' },
                                        { left: '56%', top: '78%', delay: '0.7s', emoji: '💕' },
                                        { left: '78%', top: '80%', delay: '0.2s', emoji: '💖' },
                                        { left: '88%', top: '70%', delay: '0.55s', emoji: '✨' }
                                      ].map((h, hi) => (
                                        <span
                                          key={hi}
                                          className="absolute text-lg drop-shadow"
                                          style={{
                                            left: h.left,
                                            top: h.top,
                                            animation: `storyHeartRise ${endingOverlaySpeed}s ease-out ${h.delay} infinite`
                                          }}
                                        >
                                          {h.emoji}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}
                              {/* Floating Caption Pill on active FULL image */}
                              {showCaptions && isCurrentFull && panel.caption?.trim() && (() => {
                                const hex = captionBgColor.replace('#', '');
                                const r = parseInt(hex.substring(0, 2), 16) || 15;
                                const g = parseInt(hex.substring(2, 4), 16) || 23;
                                const b = parseInt(hex.substring(4, 6), 16) || 42;
                                const rgbaBg = `rgba(${r}, ${g}, ${b}, ${captionStyle === 'outline' ? Math.min(0.35, captionBgOpacity) : captionBgOpacity})`;
                                return (
                                  <div
                                    ref={activeCaptionRef}
                                    className={`pointer-events-none absolute left-1/2 z-30 max-w-[90%] px-3 py-1.5 text-center font-bold whitespace-pre-line transition-opacity duration-200 ${captionStyle === 'glass'
                                        ? 'backdrop-blur-md border border-white/25 shadow-lg'
                                        : captionStyle === 'outline'
                                          ? 'backdrop-blur-sm border-2 border-white/80 shadow-md'
                                          : captionStyle === 'comic'
                                            ? 'border-2 border-slate-950 shadow-[3px_3px_0px_#020617]'
                                            : 'shadow-lg'
                                      }`}
                                    style={{
                                      ...(captionPosition === 'top'
                                        ? { top: `${captionOffsetPx}px` }
                                        : { bottom: `${captionOffsetPx}px` }),
                                      transform: 'translateX(-50%)',
                                      opacity: p > 0.15 ? 0 : 1,
                                      backgroundColor: rgbaBg,
                                      color: captionTextColor,
                                      fontSize: `${captionFontSize}px`,
                                      lineHeight: 1.35,
                                      borderRadius: `${captionRadius}px`
                                    }}
                                  >
                                    {panel.caption}
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Floating Stage Controls (hidden in 9:16 launch mode for clean recording) */}
          {!is916Mode && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[92%] sm:w-auto flex items-center justify-between sm:justify-center gap-1.5 bg-slate-900/80 hover:bg-slate-900/95 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 shadow-xl whitespace-nowrap"
            >
              <button
                type="button"
                onClick={handleUnfoldPrev}
                disabled={safeActiveIndex <= minActiveIndex}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white cursor-pointer shrink-0"
                title="Lùi lại 1 ảnh"
              >
                <ChevronLeft size={14} />
              </button>

              <span className="text-[11px] font-bold text-white px-1.5 tabular-nums shrink-0">
                {currentLabel}
              </span>

              <button
                type="button"
                onClick={isAtEnd ? handleReset : handleFoldNext}
                className="px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow whitespace-nowrap shrink-0"
              >
                {isAtEnd ? <><RotateCcw size={12} /> Về Ảnh 1</> : <>Gấp Tiếp <ChevronRight size={13} /></>}
              </button>

              <button
                type="button"
                onClick={() => setIs916Mode(!is916Mode)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                title="Phóng to 9:16"
              >
                <Maximize2 size={13} />
              </button>
            </div>
          )}

          {/* BÀN TAY TRÊN PC: BÌNH THƯỜNG LUÔN HIỆN (TRỪ LÚC GẤP & DI CHUYỂN) */}
          {dragPointerPos && activeHandSheetUrl && (
            <div
              className="hidden [@media(any-pointer:fine)]:block pointer-events-none select-none absolute z-50"
              style={{
                left: `${dragPointerPos.x}px`,
                top: `${dragPointerPos.y}px`,
                transition: isDragging || realistic ? 'none' : 'left 65ms ease-out, top 65ms ease-out',
                transform: `translate(-${anchorX}%, -${anchorY}%) rotate(${(isPortraitStage || rotateImagesUpright ? 0 : -90) + handRotation}deg)`,
                transformOrigin: `${anchorX}% ${anchorY}%`,
                filter: realistic ? 'none' : 'drop-shadow(0 6px 10px rgba(0,0,0,0.35))'
              }}
            >
              <div
                className="pointer-events-none select-none"
                style={{
                  width: `${handSize}px`,
                  height: `${handSize}px`,
                  backgroundImage: `url("${activeHandSheetUrl}")`,
                  backgroundSize: '300% 100%',
                  backgroundPosition: `${handFrame * 50}% 50%`,
                  backgroundRepeat: 'no-repeat',
                  transform: `scale(${handFlipX ? -1 : 1}, ${handFlipY ? -1 : 1})`
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
