import React, { useRef, useEffect, useLayoutEffect, useState } from 'react';
import { setUserStorageItem } from '../utils/userStorage';
import { Upload, Play, ChevronDown, ChevronUp, HelpCircle, Trash2, Plus, RotateCcw, Save, Pencil, Check, X, RefreshCw, Bookmark, Folder, Eye, EyeOff } from 'lucide-react';
import { StageBackgroundOverlay, useStageBackground, PRESET_BG_IMAGES } from '../context/StageBackgroundContext';
import PointerSettingsControl, { getPointerStyle } from './PointerSettingsControl';
import QuestionMarkSettingsControl, { drawQuestionMarksOnCanvas, QuestionMarkCursorOverlay } from './QuestionMarkSettingsControl';
import ShadowStyleSettingsControl, { applyShadowBackgroundToCanvas } from './ShadowStyleSettingsControl';
import NumberInput from './NumberInput';
import heroImg from '../assets/hero.png';
import { saveFlashlightImage, loadFlashlightImage, clearFlashlightImage, getFlashlightImageSync } from '../utils/imageStorage';
import { saveLocalImage, loadLocalImage, removeLocalImage } from '../utils/localImageStorage';
import { KINH_LUP_FRAMES, KHUNG_NGANG_FRAMES, BEAM_FRAME_CATEGORIES } from '../constants/beamFramePresets';
import { BluePanelCornerTextOverlay, BluePanelCornerTextSettings, DEFAULT_CORNER_TEXT } from './BluePanelCornerText';
import { PanelBgPresetGrid } from './PanelBgPresetGrid';
import { BluePanelFrameSettings, getBluePanelFrameStyle } from './BluePanelFrameSettings';

// Danh sách các hình dạng hỗ trợ cho Vệt Đèn và Lớp Phủ Màu
export const SPOTLIGHT_SHAPES = [
  { id: 'circle', name: 'Tròn', icon: '⚪' },
  { id: 'square', name: 'Vuông', icon: '⬛' },
  { id: 'custom', name: 'Tự Chỉnh', icon: '🔲' },
  { id: 'heart', name: 'Trái Tim', icon: '💖' },
  { id: 'star', name: 'Ngôi Sao', icon: '⭐' },
  { id: 'cloud', name: 'Đám Mây', icon: '☁️' }
];

const FLASHLIGHT_CHOICE_KEYS = ['flashlight_choice_left', 'flashlight_choice_right'];
const FLASHLIGHT_HEART_EMOJIS = ['❤️', '🧡', '💛', '💚', '💙', '💜', '🩷', '🤍', '🖤', '🤎', '💖', '💘'];
const FLASHLIGHT_TOP_ITEMS = [
  { name: 'Ảnh trái', x: 170, y: 127, w: 202, h: 211 },
  { name: 'Ảnh phải', x: 386, y: 127, w: 202, h: 211 },
  { name: 'Emoji trái', x: 170, y: 252, w: 44, h: 44, icon: '💙' },
  { name: 'Emoji phải', x: 386, y: 252, w: 44, h: 44, icon: '❤️' }
];

function clampVal(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function defaultTopItem({ x, y, icon }) {
  return { x, y, size: 100, visible: true, ...(icon ? { icon } : {}) };
}

function topItemStyle(i, item) {
  const width = (FLASHLIGHT_TOP_ITEMS[i].w * item.size) / 100;
  const height = (FLASHLIGHT_TOP_ITEMS[i].h * item.size) / 100;
  return { width, height, left: item.x - width / 2, top: item.y - height / 2 };
}

function getTopGroupBounds(items) {
  const boxes = items.map((it, i) => (it.visible ? topItemStyle(i, it) : null)).filter(Boolean);
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  const right = Math.max(...boxes.map((b) => b.left + b.width));
  const bottom = Math.max(...boxes.map((b) => b.top + b.height));
  return { left, top, width: right - left, height: bottom - top, cx: (left + right) / 2, cy: (top + bottom) / 2 };
}

/**
 * Hàm vẽ đường dẫn hình dạng tùy biến (Tròn, Vuông/Chữ nhật, Trái tim, Ngôi sao, Đám mây)
 * Hỗ trợ cả bán kính đồng đều r hoặc kích thước chiều rộng/chiều cao độc lập (rx, ry)
 */
export function drawCustomShape(ctx, shape, cx, cy, rx, ry = rx) {
  const rX = Math.max(5, rx);
  const rY = Math.max(5, ry);
  ctx.beginPath();

  if (shape === 'square' || shape === 'custom') {
    // Hình chữ nhật / vuông bo góc nhẹ
    const hw = rX * 0.95;
    const hh = rY * 0.95;
    const corner = Math.min(Math.min(hw, hh) * 0.2, 16);
    ctx.roundRect
      ? ctx.roundRect(cx - hw, cy - hh, hw * 2, hh * 2, corner)
      : ctx.rect(cx - hw, cy - hh, hw * 2, hh * 2);
  } else if (shape === 'heart') {
    // Trái tim co giãn theo rx, ry
    const sx = rX * 0.95;
    const sy = rY * 0.95;
    ctx.moveTo(cx, cy + sy * 0.65);
    ctx.bezierCurveTo(cx - sx * 1.1, cy - sy * 0.2, cx - sx * 0.9, cy - sy * 1.05, cx, cy - sy * 0.35);
    ctx.bezierCurveTo(cx + sx * 0.9, cy - sy * 1.05, cx + sx * 1.1, cy - sy * 0.2, cx, cy + sy * 0.65);
    ctx.closePath();
  } else if (shape === 'star') {
    // Ngôi sao 5 cánh rực rỡ co giãn theo rx, ry
    const points = 5;
    const outerRx = rX * 1.1;
    const outerRy = rY * 1.1;
    const innerRx = rX * 0.48;
    const innerRy = rY * 0.48;
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / points;

    ctx.moveTo(cx, cy - outerRy);
    for (let i = 0; i < points; i++) {
      let x = cx + Math.cos(rot) * outerRx;
      let y = cy + Math.sin(rot) * outerRy;
      ctx.lineTo(x, y);
      rot += step;

      x = cx + Math.cos(rot) * innerRx;
      y = cy + Math.sin(rot) * innerRy;
      ctx.lineTo(x, y);
      rot += step;
    }
    ctx.lineTo(cx, cy - outerRy);
    ctx.closePath();
  } else if (shape === 'cloud') {
    // Đám mây phồng bồng bềnh co giãn theo rx, ry
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rX / 80, rY / 80);
    const s = 60;
    ctx.arc(-s * 0.45, s * 0.15, s * 0.45, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(-s * 0.15, -s * 0.3, s * 0.55, Math.PI * 1.0, Math.PI * 1.85);
    ctx.arc(s * 0.45, -s * 0.15, s * 0.5, Math.PI * 1.4, Math.PI * 0.15);
    ctx.arc(s * 0.55, s * 0.25, s * 0.4, Math.PI * 1.8, Math.PI * 0.5);
    ctx.closePath();
    ctx.restore();
  } else {
    // Mặc định: Tròn hoặc Ellipse
    if (rX === rY) {
      ctx.arc(cx, cy, rX, 0, Math.PI * 2);
    } else {
      ctx.ellipse(cx, cy, rX, rY, 0, 0, Math.PI * 2);
    }
  }
}

/**
 * Hàm sinh chuỗi path data SVG cho hình dạng tùy biến (Tròn, Vuông, Tim, Ngôi sao, Đám mây)
 */
export function getCustomShapeSvgPath(shape, cx, cy, rx, ry = rx) {
  const rX = Math.max(5, rx);
  const rY = Math.max(5, ry);

  if (shape === 'square' || shape === 'custom') {
    const hw = rX * 0.95;
    const hh = rY * 0.95;
    const corner = Math.min(Math.min(hw, hh) * 0.2, 16);
    return `M ${cx - hw + corner} ${cy - hh} ` +
      `h ${hw * 2 - corner * 2} ` +
      `a ${corner} ${corner} 0 0 1 ${corner} ${corner} ` +
      `v ${hh * 2 - corner * 2} ` +
      `a ${corner} ${corner} 0 0 1 -${corner} ${corner} ` +
      `h -${hw * 2 - corner * 2} ` +
      `a ${corner} ${corner} 0 0 1 -${corner} -${corner} ` +
      `v -${hh * 2 - corner * 2} ` +
      `a ${corner} ${corner} 0 0 1 ${corner} -${corner} Z`;
  }

  if (shape === 'heart') {
    const sx = rX * 0.95;
    const sy = rY * 0.95;
    return `M ${cx} ${cy + sy * 0.65} ` +
      `C ${cx - sx * 1.1} ${cy - sy * 0.2}, ${cx - sx * 0.9} ${cy - sy * 1.05}, ${cx} ${cy - sy * 0.35} ` +
      `C ${cx + sx * 0.9} ${cy - sy * 1.05}, ${cx + sx * 1.1} ${cy - sy * 0.2}, ${cx} ${cy + sy * 0.65} Z`;
  }

  if (shape === 'star') {
    const points = 5;
    const outerRx = rX * 1.1;
    const outerRy = rY * 1.1;
    const innerRx = rX * 0.48;
    const innerRy = rY * 0.48;
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / points;

    let d = `M ${cx + Math.cos(rot) * outerRx} ${cy + Math.sin(rot) * outerRy} `;
    for (let i = 0; i < points; i++) {
      let x = cx + Math.cos(rot) * outerRx;
      let y = cy + Math.sin(rot) * outerRy;
      d += `L ${x} ${y} `;
      rot += step;

      x = cx + Math.cos(rot) * innerRx;
      y = cy + Math.sin(rot) * innerRy;
      d += `L ${x} ${y} `;
      rot += step;
    }
    d += 'Z';
    return d;
  }

  if (shape === 'cloud') {
    // Tỉ lệ scale đám mây chuẩn (gốc 80)
    const scaleX = rX / 80;
    const scaleY = rY / 80;
    const s = 60;
    // Điểm tính toán theo scale
    const p = (relX, relY) => `${cx + relX * scaleX} ${cy + relY * scaleY}`;
    // SVG Path cho đám mây
    const r1 = s * 0.45;
    const r2 = s * 0.55;
    const r3 = s * 0.5;
    const r4 = s * 0.4;
    return `M ${p(-s * 0.45, s * 0.6)} ` +
      `A ${r1 * scaleX} ${r1 * scaleY} 0 0 1 ${p(-s * 0.45, -s * 0.3)} ` +
      `A ${r2 * scaleX} ${r2 * scaleY} 0 0 1 ${p(s * 0.25, -s * 0.5)} ` +
      `A ${r3 * scaleX} ${r3 * scaleY} 0 0 1 ${p(s * 0.75, 0)} ` +
      `A ${r4 * scaleX} ${r4 * scaleY} 0 0 1 ${p(-s * 0.45, s * 0.6)} Z`;
  }

  // Mặc định hình tròn
  return `M ${cx - rX} ${cy} a ${rX} ${rY} 0 1 0 ${rX * 2} 0 a ${rX} ${rY} 0 1 0 -${rX * 2} 0 Z`;
}

const STORAGE_KEY = 'flashlight_game_settings';
const BEAM_PRESETS_STORAGE_KEY = 'flashlight_beam_presets';

// Danh sách các mẫu cài đặt Vệt Sáng & Đèn Pin mặc định ban đầu
const DEFAULT_BEAM_PRESETS = [
  {
    id: 'preset-kinh-lup',
    name: '🔍 Kính Lúp Tròn Chuẩn',
    createdAt: '2026-01-01T00:00:00.000Z',
    config: {
      spotlightType: 'circle',
      beamShape: 'circle',
      useBeamDimensions: false,
      radius: 80,
      beamWidth: 160,
      beamHeight: 160,
      beamAngle: -135,
      coneSpread: 45,
      beamStartWidth: 55,
      beamBgColor: '#fef08a',
      enableBeamBg: true,
      beamOpacity: 100,
      beamBorderMode: 'image',
      beamBorderWidth: 3,
      beamBorderColor: '#ffffff',
      beamBorderStyle: 'solid',
      beamBorderScale: 100,
      beamBorderOffsetX: 0,
      beamBorderOffsetY: 0,
      selectedBeamFrameCategory: 'kinh-lup',
      selectedBeamFrameId: 'kinh-lup-1',
      beamFrameScale: 100,
      useBeamFrameDimensions: false,
      beamFrameWidth: 260,
      beamFrameHeight: 260,
      beamFrameOffsetX: 0,
      beamFrameOffsetY: 0,
      beamFrameOpacity: 100
    }
  },
  {
    id: 'preset-khung-ngang',
    name: '🖼️ Khung Ngang Banner',
    createdAt: '2026-01-01T00:00:00.000Z',
    config: {
      spotlightType: 'circle',
      beamShape: 'custom',
      useBeamDimensions: true,
      radius: 80,
      beamWidth: 340,
      beamHeight: 120,
      beamAngle: -135,
      coneSpread: 45,
      beamStartWidth: 55,
      beamBgColor: '#fef08a',
      enableBeamBg: true,
      beamOpacity: 100,
      beamBorderMode: 'image',
      beamBorderWidth: 3,
      beamBorderColor: '#ffffff',
      beamBorderStyle: 'solid',
      beamBorderScale: 100,
      beamBorderOffsetX: 0,
      beamBorderOffsetY: 0,
      selectedBeamFrameCategory: 'khung-ngang',
      selectedBeamFrameId: 'khung-ngang-1',
      beamFrameScale: 100,
      useBeamFrameDimensions: false,
      beamFrameWidth: 380,
      beamFrameHeight: 127,
      beamFrameOffsetX: 0,
      beamFrameOffsetY: 0,
      beamFrameOpacity: 100
    }
  },
  {
    id: 'preset-vien-neon',
    name: '✨ Vệt Sáng Viền Neon Glow',
    createdAt: '2026-01-01T00:00:00.000Z',
    config: {
      spotlightType: 'circle',
      beamShape: 'circle',
      useBeamDimensions: false,
      radius: 85,
      beamWidth: 170,
      beamHeight: 170,
      beamAngle: -135,
      coneSpread: 45,
      beamStartWidth: 55,
      beamBgColor: '#e0f2fe',
      enableBeamBg: true,
      beamOpacity: 100,
      beamBorderMode: 'custom',
      beamBorderWidth: 4,
      beamBorderColor: '#38bdf8',
      beamBorderStyle: 'glow',
      beamBorderScale: 100,
      beamBorderOffsetX: 0,
      beamBorderOffsetY: 0,
      selectedBeamFrameCategory: 'kinh-lup',
      selectedBeamFrameId: 'kinh-lup-1',
      beamFrameScale: 100,
      useBeamFrameDimensions: false,
      beamFrameWidth: 260,
      beamFrameHeight: 260,
      beamFrameOffsetX: 0,
      beamFrameOffsetY: 0,
      beamFrameOpacity: 100
    }
  },
  {
    id: 'preset-den-non',
    name: '📐 Đèn Pin Nón Rọi Chéo',
    createdAt: '2026-01-01T00:00:00.000Z',
    config: {
      spotlightType: 'cone',
      beamShape: 'circle',
      useBeamDimensions: false,
      radius: 80,
      beamWidth: 160,
      beamHeight: 160,
      beamAngle: -135,
      coneSpread: 45,
      beamStartWidth: 55,
      beamBgColor: '#fef08a',
      enableBeamBg: true,
      beamOpacity: 100,
      beamBorderMode: 'none',
      beamBorderWidth: 3,
      beamBorderColor: '#ffffff',
      beamBorderStyle: 'solid',
      beamBorderScale: 100,
      beamBorderOffsetX: 0,
      beamBorderOffsetY: 0,
      selectedBeamFrameCategory: 'kinh-lup',
      selectedBeamFrameId: 'kinh-lup-1',
      beamFrameScale: 100,
      useBeamFrameDimensions: false,
      beamFrameWidth: 260,
      beamFrameHeight: 260,
      beamFrameOffsetX: 0,
      beamFrameOffsetY: 0,
      beamFrameOpacity: 100
    }
  }
];

const getSavedBeamPresets = () => {
  try {
    const raw = localStorage.getItem(BEAM_PRESETS_STORAGE_KEY);
    if (!raw) return DEFAULT_BEAM_PRESETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return DEFAULT_BEAM_PRESETS;
  } catch {
    return DEFAULT_BEAM_PRESETS;
  }
};

const DEFAULT_SETTINGS = {
  imageSrc: heroImg,
  radius: 80,
  spotlightType: 'circle',
  beamAngle: -135,
  coneSpread: 45,
  handSize: 48,
  pointerEmoji: '👆',
  pointerRotation: -90,
  pointerOffsetX: 0,
  pointerOffsetY: 0,
  pointerAnchor: 'tip',
  enablePointer: false,
  scale: 86,
  offsetX: 0,
  offsetY: 131,
  beamBgColor: '#fef08a',
  enableBeamBg: true,
  beamOpacity: 100,
  enableQuestionMarks: true,
  questionMarks: [],
  qmColor: '#ef4444',
  qmDefaultSize: 48,
  qmRandomColor: false,
  qmRandomSize: false,
  qmMinSize: 24,
  qmMaxSize: 80,
  qmBgShape: 'none',
  qmBgColor: '#ffffff',
  qmBgOpacity: 100,
  qmBgScale: 100,
  beamStartWidth: 55,
  gameMode: 'reveal', // 'reveal' (Soi Đèn Chiếu Sáng) | 'cover' (Phủ Màu Che Ảnh)
  coverColor: '#000000',
  coverOpacity: 100,
  coverShape: 'circle', // 'circle' | 'square' | 'heart' | 'star' | 'cloud'
  beamShape: 'circle', // 'circle' | 'square' | 'custom' | 'heart' | 'star' | 'cloud'
  useBeamDimensions: false, // Tùy chọn nhập chiều cao & chiều rộng riêng cho Vệt Sáng
  beamWidth: 160,
  beamHeight: 160,
  useCoverDimensions: false, // Tùy chọn nhập chiều cao & chiều rộng riêng
  coverWidth: 160,
  coverHeight: 160,
  coverBlendMode: 'color', // 'color' (Nhuộm màu ảnh - Color Tinting) | 'tint-multiply' (Phủ đậm nét) | 'solid' (Che đè phẳng)
  useBeamFrameDimensions: false, // Tùy chọn nhập chiều cao & chiều rộng riêng cho Khung PNG
  beamFrameWidth: 260,
  beamFrameHeight: 260,
  beamFrameRotation: 0,
  touchOffsetX: 0,
  touchOffsetY: -120
};

export default function FlashlightReveal({ is916Mode: propIs916Mode, setIs916Mode: propSetIs916Mode }) {
  const getSavedSettings = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return {};
      const parsed = JSON.parse(saved);
      if (parsed.imageSrc && parsed.imageSrc.startsWith('blob:')) {
        delete parsed.imageSrc;
      }
      return parsed;
    } catch {
      return {};
    }
  };

  const initialSettings = getSavedSettings();

  // Chế độ chơi: 'reveal' (Soi đèn sáng) hoặc 'cover' (Phủ màu che ảnh)
  const [gameMode, setGameMode] = useState(initialSettings.gameMode || 'reveal');
  const [coverColor, setCoverColor] = useState(initialSettings.coverColor || '#000000');
  const [coverOpacity, setCoverOpacity] = useState(initialSettings.coverOpacity ?? 100);
  const [coverShape, setCoverShape] = useState(initialSettings.coverShape || 'circle');
  const [useCoverDimensions, setUseCoverDimensions] = useState(initialSettings.useCoverDimensions ?? false);
  const [coverWidth, setCoverWidth] = useState(initialSettings.coverWidth ?? (initialSettings.radius ? initialSettings.radius * 2 : 160));
  const [coverHeight, setCoverHeight] = useState(initialSettings.coverHeight ?? (initialSettings.radius ? initialSettings.radius * 2 : 160));
  const [coverBlendMode, setCoverBlendMode] = useState(initialSettings.coverBlendMode || 'color');

  // === ẢNH PHỦ LÊN (Cover Overlay Image) ===
  const [coverOverlayImg, setCoverOverlayImg] = useState(null); // HTMLImageElement
  const [coverOverlayScale, setCoverOverlayScale] = useState(initialSettings.coverOverlayScale ?? 100); // % tỉ lệ so với ảnh nhân vật (mặc định 100% khớp chuẩn)
  const [coverOverlayScaleX, setCoverOverlayScaleX] = useState(initialSettings.coverOverlayScaleX ?? 100); // % chiều rộng riêng
  const [coverOverlayScaleY, setCoverOverlayScaleY] = useState(initialSettings.coverOverlayScaleY ?? 100); // % chiều cao riêng
  const [coverOverlayUseCustomDim, setCoverOverlayUseCustomDim] = useState(initialSettings.coverOverlayUseCustomDim ?? false); // Bật/tắt chỉnh riêng Rộng & Cao
  const [coverOverlayKeepAspect, setCoverOverlayKeepAspect] = useState(initialSettings.coverOverlayKeepAspect ?? true); // Giữ tỉ lệ dáng gốc của ảnh phủ không bị bóp méo
  const [coverOverlayOffsetX, setCoverOverlayOffsetX] = useState(initialSettings.coverOverlayOffsetX ?? 0); // px dịch so với ảnh nhân vật (mặc định 0)
  const [coverOverlayOffsetY, setCoverOverlayOffsetY] = useState(initialSettings.coverOverlayOffsetY ?? 0); // px dịch so với ảnh nhân vật (mặc định 0)
  const [overlayMoveStep, setOverlayMoveStep] = useState(10); // Bước dịch chuyển nút điều hướng (1px, 5px, 10px, 20px)
  const [showOriginalImage, setShowOriginalImage] = useState(false); // Nút bật/tắt hiển thị ảnh gốc mọi lúc để so khớp với lớp phủ
  const [originalImagePreviewOpacity, setOriginalImagePreviewOpacity] = useState(65); // % độ rõ của ảnh gốc khi bật chế độ soi khớp (20% - 100%)

  // === TRẠNG THÁI KÉO THẢ ẢNH (Drag & Drop) ===
  const [isDraggingChar, setIsDraggingChar] = useState(false);
  const [isDraggingOverlayCover, setIsDraggingOverlayCover] = useState(false);
  const [isDraggingOverlayReveal, setIsDraggingOverlayReveal] = useState(false);
  const [isDraggingStage, setIsDraggingStage] = useState(false);
  const [stageDropTarget, setStageDropTarget] = useState('character'); // 'character' | 'overlay'

  // === KHUNG VIỀN VỆT SÁNG (Beam Border & PNG Frame) ===
  const [beamBorderMode, setBeamBorderMode] = useState(initialSettings.beamBorderMode || 'image'); // 'none' | 'custom' | 'image'
  const [beamBorderWidth, setBeamBorderWidth] = useState(initialSettings.beamBorderWidth ?? 3); // px (1-40)
  const [beamBorderColor, setBeamBorderColor] = useState(initialSettings.beamBorderColor || '#ffffff');
  const [beamBorderStyle, setBeamBorderStyle] = useState(initialSettings.beamBorderStyle || 'solid'); // 'solid' | 'dashed' | 'glow' | 'double'
  const [beamBorderScale, setBeamBorderScale] = useState(initialSettings.beamBorderScale ?? 100); // %
  const [beamBorderOffsetX, setBeamBorderOffsetX] = useState(initialSettings.beamBorderOffsetX ?? 0); // px
  const [beamBorderOffsetY, setBeamBorderOffsetY] = useState(initialSettings.beamBorderOffsetY ?? 0); // px

  // Khung ảnh PNG đè lên vệt sáng (Mặc định 2 mục: Kính Lúp & Khung Ngang)
  const [selectedBeamFrameCategory, setSelectedBeamFrameCategory] = useState(initialSettings.selectedBeamFrameCategory || 'kinh-lup'); // 'kinh-lup' | 'khung-ngang'
  const [selectedBeamFrameId, setSelectedBeamFrameId] = useState(initialSettings.selectedBeamFrameId || 'kinh-lup-4');
  const [beamFrameImg, setBeamFrameImg] = useState(null); // HTMLImageElement
  const [beamFrameScale, setBeamFrameScale] = useState(initialSettings.beamFrameScale ?? 150); // %
  const [useBeamFrameDimensions, setUseBeamFrameDimensions] = useState(initialSettings.useBeamFrameDimensions ?? false); // Rộng & Cao riêng cho khung PNG
  const [beamFrameWidth, setBeamFrameWidth] = useState(initialSettings.beamFrameWidth ?? 260); // px
  const [beamFrameHeight, setBeamFrameHeight] = useState(initialSettings.beamFrameHeight ?? 260); // px
  const [beamFrameOffsetX, setBeamFrameOffsetX] = useState(initialSettings.beamFrameOffsetX ?? 35); // px
  const [beamFrameOffsetY, setBeamFrameOffsetY] = useState(initialSettings.beamFrameOffsetY ?? 293); // px
  const [beamFrameOpacity, setBeamFrameOpacity] = useState(initialSettings.beamFrameOpacity ?? 100); // %
  const [beamFrameRotation, setBeamFrameRotation] = useState(initialSettings.beamFrameRotation ?? 0); // deg (-180..180)

  // === QUẢN LÝ MẪU CẤU HÌNH VỆT SÁNG & ĐÈN PIN (PRESETS) ===
  const [beamPresets, setBeamPresets] = useState(() => getSavedBeamPresets());
  const [selectedPresetId, setSelectedPresetId] = useState(null);
  const [isAddingPreset, setIsAddingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [editingPresetId, setEditingPresetId] = useState(null);
  const [editingPresetName, setEditingPresetName] = useState('');
  const [presetFeedbackMsg, setPresetFeedbackMsg] = useState('');

  const [imageSrc, setImageSrc] = useState(() => getFlashlightImageSync() || initialSettings.imageSrc || heroImg);
  const [radius, setRadius] = useState(initialSettings.radius ?? 70);
  const [spotlightType, setSpotlightType] = useState(initialSettings.spotlightType || 'circle');
  const [beamShape, setBeamShape] = useState(initialSettings.beamShape || 'circle');
  const [useBeamDimensions, setUseBeamDimensions] = useState(initialSettings.useBeamDimensions ?? (initialSettings.beamShape === 'custom'));
  const [beamWidth, setBeamWidth] = useState(initialSettings.beamWidth ?? (initialSettings.radius ? initialSettings.radius * 2 : 160));
  const [beamHeight, setBeamHeight] = useState(initialSettings.beamHeight ?? (initialSettings.radius ? initialSettings.radius * 2 : 160));
  const [beamAngle, setBeamAngle] = useState(initialSettings.beamAngle ?? -135);
  const [coneSpread, setConeSpread] = useState(initialSettings.coneSpread !== undefined ? initialSettings.coneSpread : 6);
  const [beamStartWidth, setBeamStartWidth] = useState(initialSettings.beamStartWidth ?? 55);
  const [handSize, setHandSize] = useState(initialSettings.handSize ?? 48);
  const [pointerEmoji, setPointerEmoji] = useState(initialSettings.pointerEmoji || '👆');
  const [pointerRotation, setPointerRotation] = useState(initialSettings.pointerRotation ?? -90);
  const [pointerOffsetX, setPointerOffsetX] = useState(initialSettings.pointerOffsetX ?? 0);
  const [pointerOffsetY, setPointerOffsetY] = useState(initialSettings.pointerOffsetY ?? 0);
  const [pointerAnchor, setPointerAnchor] = useState(initialSettings.pointerAnchor || 'tip');
  const [enablePointer, setEnablePointer] = useState(initialSettings.enablePointer ?? false);
  const [scale, setScale] = useState(initialSettings.scale ?? 86);
  const [offsetX, setOffsetX] = useState(initialSettings.offsetX ?? 0);
  const [offsetY, setOffsetY] = useState(initialSettings.offsetY ?? 131);
  // Màu nền của quầng sáng đèn pin (phần không có nhân vật trong vùng chiếu)
  const [beamBgColor, setBeamBgColor] = useState(initialSettings.beamBgColor || '#fef08a'); // Mặc định vàng nhạt rực rỡ
  const [enableBeamBg, setEnableBeamBg] = useState(initialSettings.enableBeamBg ?? false);
  const [beamOpacity, setBeamOpacity] = useState(initialSettings.beamOpacity ?? 100);

  // Cài đặt Loại Nền Bóng (Shadow Background Style & Pattern)
  const [shadowStyle, setShadowStyle] = useState(initialSettings.shadowStyle || 'pure-black');
  const [shadowPattern, setShadowPattern] = useState(initialSettings.shadowPattern || 'none');
  const [customShadowColor, setCustomShadowColor] = useState(initialSettings.customShadowColor || '#000000');
  const [shadowOpacity, setShadowOpacity] = useState(initialSettings.shadowOpacity ?? 100);
  const [enableBluePanel, setEnableBluePanel] = useState(initialSettings.enableBluePanel ?? false);
  const [blueBgImage, setBlueBgImage] = useState(() => initialSettings.blueBgPreset || null);
  const [blueBgOpacity, setBlueBgOpacity] = useState(initialSettings.blueBgOpacity ?? 100);
  const [bluePanel, setBluePanel] = useState(
    initialSettings.bluePanel || { color: '#0585ce', width: 410, height: 575, x: 0, y: 120 }
  );
  const [cornerText, setCornerText] = useState(() => initialSettings.cornerText ?? DEFAULT_CORNER_TEXT);

  // Ảnh & emoji phía trên + chế độ kéo/resize trực tiếp trên sân khấu
  const [showChoices, setShowChoices] = useState(initialSettings.showChoices ?? true);
  const [topItems, setTopItems] = useState(() => initialSettings.topItems ?? FLASHLIGHT_TOP_ITEMS.map(defaultTopItem));
  const [selectedTopIndex, setSelectedTopIndex] = useState(0);
  const [choices, setChoices] = useState([null, null]);
  const [dragChoiceZone, setDragChoiceZone] = useState(null);
  const [layoutEditMode, setLayoutEditMode] = useState(null); // null | 'character' | 'bluePanel' | 'choices' | 'choices_all'
  const layoutDragRef = useRef(null);

  const activeTopItem = topItems[selectedTopIndex] || topItems[0];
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
            x: j === xPairIdx ? patch.x : clampVal(Math.round(next.x - dx), 0, 540),
          };
        }
        return next;
      });
    });
  const restoreChoiceToCharacter = (index) => {
    setChoices((prev) => prev.map((src, i) => (i === index ? null : src)));
    return removeLocalImage(FLASHLIGHT_CHOICE_KEYS[index]);
  };
  const resetTopItem = (index) => {
    updateTopItem(index, defaultTopItem(FLASHLIGHT_TOP_ITEMS[index]));
    if (index < FLASHLIGHT_CHOICE_KEYS.length) return restoreChoiceToCharacter(index);
  };
  const resetAllTopItems = async () => {
    setTopItems(FLASHLIGHT_TOP_ITEMS.map(defaultTopItem));
    setChoices([null, null]);
    setLayoutEditMode((m) => (m === 'choices' || m === 'choices_all' ? null : m));
    await Promise.all(FLASHLIGHT_CHOICE_KEYS.map((key) => removeLocalImage(key)));
  };
  const shiftAllTopItems = (dx, dy) => {
    setTopItems((prev) =>
      prev.map((it) => ({
        ...it,
        x: clampVal(Math.round(it.x + dx), 0, 540),
        y: clampVal(Math.round(it.y + dy), 0, 960),
      }))
    );
  };



  // Trạng thái Dấu Hỏi Chấm trên bóng đen (mặc định trống để người dùng tự bấm thêm)
  const [enableQuestionMarks, setEnableQuestionMarks] = useState(initialSettings.enableQuestionMarks ?? true);
  const [questionMarks, setQuestionMarks] = useState(initialSettings.questionMarks || []);
  const [qmColor, setQmColor] = useState(initialSettings.qmColor || '#ef4444'); // Đỏ tươi như trong ảnh
  const [qmDefaultSize, setQmDefaultSize] = useState(initialSettings.qmDefaultSize ?? 48);
  const [qmRandomColor, setQmRandomColor] = useState(initialSettings.qmRandomColor ?? false);
  const [qmRandomSize, setQmRandomSize] = useState(initialSettings.qmRandomSize ?? false);
  const [qmMinSize, setQmMinSize] = useState(initialSettings.qmMinSize ?? 24);
  const [qmMaxSize, setQmMaxSize] = useState(initialSettings.qmMaxSize ?? 80);
  const [qmBgShape, setQmBgShape] = useState(initialSettings.qmBgShape || 'none');
  const [qmBgColor, setQmBgColor] = useState(initialSettings.qmBgColor || '#ffffff');
  const [qmBgOpacity, setQmBgOpacity] = useState(initialSettings.qmBgOpacity ?? 100);
  const [qmBgScale, setQmBgScale] = useState(initialSettings.qmBgScale ?? 100);
  const [isPlacingQm, setIsPlacingQm] = useState(false); // Bật chế độ bấm để thêm dấu ?
  const [lockPointerToCenter, setLockPointerToCenter] = useState(false); // Cố định con trỏ vào tâm để điều chỉnh
  const [touchOffsetX, setTouchOffsetX] = useState(initialSettings.touchOffsetX ?? 0); // Độ lệch ngang vệt sáng khi chạm Mobile/iPad (px)
  const [touchOffsetY, setTouchOffsetY] = useState(initialSettings.touchOffsetY ?? -120); // Độ lệch dọc vệt sáng khi chạm Mobile/iPad (px, mặc định -120px phía trên ngón tay)

  // Lịch sử Hoàn tác (Undo) và Tiến tới (Redo) cho Dấu Hỏi Chấm
  const [qmHistory, setQmHistory] = useState([initialSettings.questionMarks || []]);
  const [qmHistoryIndex, setQmHistoryIndex] = useState(0);

  const setQuestionMarksWithHistory = (newMarks) => {
    const updated = typeof newMarks === 'function' ? newMarks(questionMarks) : newMarks;
    setQuestionMarks(updated);
    setQmHistory((prev) => {
      const trimmed = prev.slice(0, qmHistoryIndex + 1);
      return [...trimmed, updated];
    });
    setQmHistoryIndex((prev) => prev + 1);
  };

  const handleUndoQm = () => {
    if (qmHistoryIndex > 0) {
      const prevIdx = qmHistoryIndex - 1;
      setQmHistoryIndex(prevIdx);
      setQuestionMarks(qmHistory[prevIdx]);
    }
  };

  const handleRedoQm = () => {
    if (qmHistoryIndex < qmHistory.length - 1) {
      const nextIdx = qmHistoryIndex + 1;
      setQmHistoryIndex(nextIdx);
      setQuestionMarks(qmHistory[nextIdx]);
    }
  };

  const handleClearAllQm = () => {
    setQuestionMarksWithHistory([]);
  };

  const [cursorPos, setCursorPos] = useState({ x: -100, y: -100, rawX: -100, rawY: -100 });
  const [internalIs916Mode, setInternalIs916Mode] = useState(false);
  const is916Mode = propIs916Mode !== undefined ? propIs916Mode : internalIs916Mode;
  const setIs916Mode = propSetIs916Mode || setInternalIs916Mode;
  const activeLayoutEdit = is916Mode ? null : layoutEditMode;

  // Trạng thái mở Tab / Section
  const [activeSection, setActiveSection] = useState('flashlight');
  const [pointerAccordionOpen, setPointerAccordionOpen] = useState(true);
  const [qmAccordionOpen, setQmAccordionOpen] = useState(true);

  const toggleSection = (key) => {
    setActiveSection(key);
  };

  const { handleSelectPresetBgImage, handleResetStageBgImageSettings } = useStageBackground();

  const handleRestoreDefaults = () => {
    const brushedDarkPreset = PRESET_BG_IMAGES.find((p) => p.id === 'bg-brushed-dark');
    if (brushedDarkPreset) {
      handleSelectPresetBgImage(brushedDarkPreset.url);
      handleResetStageBgImageSettings();
    }
    setEnableBluePanel(true);
    setBluePanel({
      color: '#0585ce',
      width: 410,
      height: 575,
      x: 0,
      y: 120,
    });
    setShowChoices(true);
    setTopItems(FLASHLIGHT_TOP_ITEMS.map(defaultTopItem));
    setScale(86);
    setOffsetX(0);
    setOffsetY(131);
    const defaultKinhLup = KINH_LUP_FRAMES.find((p) => p.name === 'Tay Nữ 4') || KINH_LUP_FRAMES[0];
    if (defaultKinhLup) {
      handleSelectBeamFramePreset(defaultKinhLup);
    }
  };

  const handleResetSettings = () => {
    clearFlashlightImage();
    setImageSrc(heroImg);
    setQuestionMarks([]);
    setIsPlacingQm(false);
    setScale(86);
    setOffsetX(0);
    setOffsetY(131);
  };

  const stageWrapperRef = useRef(null);
  const [stageScale, setStageScale] = useState(0.95);
  const [isPortraitStage, setIsPortraitStage] = useState(false);

  // Tự động khôi phục ảnh người dùng đã tải lên từ IndexedDB khi mở hoặc reload trang
  useEffect(() => {
    let mounted = true;
    loadFlashlightImage().then((stored) => {
      if (mounted && stored) {
        setImageSrc(stored);
      }
    });
    Promise.all([
      loadLocalImage('flashlight_blue_bg_img'),
      ...FLASHLIGHT_CHOICE_KEYS.map((key) => loadLocalImage(key))
    ]).then(([blueBg, ...savedChoices]) => {
      if (mounted) {
        if (blueBg) setBlueBgImage(blueBg);
        setChoices(savedChoices);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const coverCanvasRef = useRef(null);
  const imgRef = useRef(null);

  // Tự động tính toán scale để Phần Canvas và Phần Nền bằng nhau 100% (Khớp pixel-perfect trên cả PC & Mobile/iPad)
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

      // Khi Khởi chạy trên mobile/tablet màn hình dọc (height > width): xoay nội dung đứng thẳng 9:16 theo chiều thiết bị
      const portraitMode = is916Mode && availH > availW;
      setIsPortraitStage(portraitMode);

      const baseW = portraitMode ? 540 : 960;
      const baseH = portraitMode ? 960 : 540;
      const scaleW = availW / baseW;
      const scaleH = availH / baseH;
      const s = Math.min(scaleW, scaleH);
      setStageScale(s);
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
  }, [is916Mode]);

  // Tự động lưu cài đặt vào localStorage khi thay đổi (an toàn, không lưu blob url và chống tràn quota)
  useEffect(() => {
    const safeImageSrc = (imageSrc && !imageSrc.startsWith('blob:')) ? imageSrc : null;
    const settingsPayload = {
      radius,
      spotlightType,
      beamAngle,
      coneSpread,
      beamStartWidth,
      handSize,
      pointerEmoji,
      pointerRotation,
      pointerOffsetX,
      pointerOffsetY,
      pointerAnchor,
      enablePointer,
      scale,
      offsetX,
      offsetY,
      imageSrc: safeImageSrc,
      hasCustomImage: Boolean(imageSrc && imageSrc.startsWith('blob:')),
      beamBgColor,
      enableBeamBg,
      beamOpacity,
      enableQuestionMarks,
      questionMarks,
      qmColor,
      qmDefaultSize,
      qmRandomColor,
      qmRandomSize,
      qmMinSize,
      qmMaxSize,
      qmBgShape,
      qmBgColor,
      qmBgOpacity,
      qmBgScale,
      shadowStyle,
      shadowPattern,
      customShadowColor,
      shadowOpacity,
      enableBluePanel,
      bluePanel,
      blueBgOpacity,
      blueBgPreset: blueBgImage?.startsWith('data:') ? null : blueBgImage,
      gameMode,
      coverColor,
      coverOpacity,
      coverShape,
      beamShape,
      useBeamDimensions,
      beamWidth,
      beamHeight,
      useCoverDimensions,
      coverWidth,
      coverHeight,
      coverBlendMode,
      coverOverlayScale,
      coverOverlayScaleX,
      coverOverlayScaleY,
      coverOverlayUseCustomDim,
      coverOverlayKeepAspect,
      coverOverlayOffsetX,
      coverOverlayOffsetY,
      beamBorderMode,
      beamBorderWidth,
      beamBorderColor,
      beamBorderStyle,
      beamBorderScale,
      beamBorderOffsetX,
      beamBorderOffsetY,
      beamFrameScale,
      useBeamFrameDimensions,
      beamFrameWidth,
      beamFrameHeight,
      beamFrameOffsetX,
      beamFrameOffsetY,
      beamFrameOpacity,
      beamFrameRotation,
      touchOffsetX,
      touchOffsetY,
      selectedBeamFrameCategory,
      selectedBeamFrameId,
      showChoices,
      topItems,
      cornerText
    };

    try {
      setUserStorageItem(STORAGE_KEY, JSON.stringify(settingsPayload));
    } catch (e) {
      console.warn('Lỗi bộ nhớ localStorage, đang lưu phiên bản rút gọn:', e);
      try {
        const minimalPayload = { ...settingsPayload, questionMarks: [] };
        setUserStorageItem(STORAGE_KEY, JSON.stringify(minimalPayload));
      } catch (err2) {
        console.error('Không thể lưu cài đặt vào localStorage:', err2);
      }
    }
  }, [radius, spotlightType, beamShape, useBeamDimensions, beamWidth, beamHeight, beamAngle, coneSpread, beamStartWidth, handSize, pointerEmoji, pointerRotation, pointerOffsetX, pointerOffsetY, pointerAnchor, enablePointer, scale, offsetX, offsetY, imageSrc, beamBgColor, enableBeamBg, beamOpacity, enableQuestionMarks, questionMarks, qmColor, qmDefaultSize, qmRandomColor, qmRandomSize, qmMinSize, qmMaxSize, qmBgShape, qmBgColor, qmBgOpacity, qmBgScale, shadowStyle, shadowPattern, customShadowColor, shadowOpacity, enableBluePanel, bluePanel, blueBgOpacity, blueBgImage, cornerText, gameMode, coverColor, coverOpacity, coverShape, useCoverDimensions, coverWidth, coverHeight, coverBlendMode, coverOverlayScale, coverOverlayScaleX, coverOverlayScaleY, coverOverlayUseCustomDim, coverOverlayKeepAspect, coverOverlayOffsetX, coverOverlayOffsetY, beamBorderMode, beamBorderWidth, beamBorderColor, beamBorderStyle, beamBorderScale, beamBorderOffsetX, beamBorderOffsetY, beamFrameScale, useBeamFrameDimensions, beamFrameWidth, beamFrameHeight, beamFrameOffsetX, beamFrameOffsetY, beamFrameOpacity, beamFrameRotation, touchOffsetX, touchOffsetY, selectedBeamFrameCategory, selectedBeamFrameId, showChoices, topItems]);

  // Chọn khung PNG mẫu có sẵn (Kính Lúp hoặc Khung Ngang)
  const handleSelectBeamFramePreset = (preset) => {
    if (!preset) return;
    setSelectedBeamFrameId(preset.id);
    setSelectedBeamFrameCategory(preset.category);
    const img = new Image();
    img.onload = () => {
      setBeamFrameImg(img);
      setBeamBorderMode('image');
      if (preset.category === 'khung-ngang') {
        const aspect = (img.naturalWidth || 2172) / (img.naturalHeight || 724);
        setBeamFrameWidth(380);
        setBeamFrameHeight(Math.round(380 / aspect));
      } else {
        const aspect = (img.naturalWidth || 1165) / (img.naturalHeight || 1350);
        setBeamFrameHeight(280);
        setBeamFrameWidth(Math.round(280 * aspect));
      }
    };
    img.src = preset.src;

    // Tự động chuyển hình dạng vệt sáng phù hợp với khung nếu ở dạng hình tròn / custom
    if (preset.category === 'kinh-lup' && spotlightType !== 'cone') {
      setBeamShape('circle');
    }
    if (preset.category === 'kinh-lup') {
      const frameOverrides = {
        'Tay Nữ 6': { scale: 117, x: 25, y: 238 },
        'Tay Nữ 7': { scale: 115, x: 22, y: 233 },
        'Tay Nữ 8': { scale: 130, x: 28, y: 253 },
        'Tay Nữ 9': { scale: 127, x: 32, y: 249 },
      };
      const cfg = frameOverrides[preset.name] || { scale: 150, x: 35, y: 293 };
      setEnableBeamBg(false);
      setRadius(70);
      setBeamFrameScale(cfg.scale);
      setBeamFrameOffsetX(cfg.x);
      setBeamFrameOffsetY(cfg.y);
    }
  };

  // Load ảnh khung vệt sáng PNG từ Preset mặc định hoặc từ IndexedDB khi mount
  useEffect(() => {
    const frameId = initialSettings.selectedBeamFrameId || 'kinh-lup-4';
    const defaultKinhLup = KINH_LUP_FRAMES.find((p) => p.name === 'Tay Nữ 4') || KINH_LUP_FRAMES[0];
    if (frameId && frameId !== 'custom') {
      const allPresets = [...KINH_LUP_FRAMES, ...KHUNG_NGANG_FRAMES];
      const preset = allPresets.find((p) => p.id === frameId) || defaultKinhLup;
      if (preset) {
        const img = new Image();
        img.onload = () => setBeamFrameImg(img);
        img.src = preset.src;
        return;
      }
    }
    // Nếu là khung upload tùy chọn
    loadLocalImage('flashlight_beam_frame').then((url) => {
      if (url) {
        const img = new Image();
        img.onload = () => setBeamFrameImg(img);
        img.src = url;
      } else if (defaultKinhLup) {
        // Mặc định luôn nạp Tay Nữ 4
        const img = new Image();
        img.onload = () => setBeamFrameImg(img);
        img.src = defaultKinhLup.src;
      }
    });
  }, []);

  // Upload ảnh khung PNG cho vệt sáng
  const handleBeamFrameUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await saveLocalImage('flashlight_beam_frame', file);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setBeamFrameImg(img);
      setBeamBorderMode('image');
      setSelectedBeamFrameId('custom');
      setBeamFrameScale(100);
      setBeamFrameOffsetX(0);
      setBeamFrameOffsetY(0);
    };
    img.src = url;
    e.target.value = '';
  };

  const handleBeamFrameClear = async () => {
    try { await removeLocalImage('flashlight_beam_frame'); } catch { }
    // Quay lại Kính Lúp 1 mặc định
    const defaultPreset = KINH_LUP_FRAMES[0];
    if (defaultPreset) {
      handleSelectBeamFramePreset(defaultPreset);
    } else {
      setBeamFrameImg(null);
      setBeamBorderMode('none');
    }
  };

  // === CÁC HÀM XỬ LÝ QUẢN LÝ MẪU CÀI ĐẶT VỆT SÁNG & ĐÈN PIN (PRESETS) ===
  const getCurrentBeamConfig = () => ({
    spotlightType,
    beamShape,
    useBeamDimensions,
    radius,
    beamWidth,
    beamHeight,
    beamAngle,
    coneSpread,
    beamStartWidth,
    beamBgColor,
    enableBeamBg,
    beamOpacity,
    beamBorderMode,
    beamBorderWidth,
    beamBorderColor,
    beamBorderStyle,
    beamBorderScale,
    beamBorderOffsetX,
    beamBorderOffsetY,
    selectedBeamFrameCategory,
    selectedBeamFrameId,
    beamFrameScale,
    useBeamFrameDimensions,
    beamFrameWidth,
    beamFrameHeight,
    beamFrameOffsetX,
    beamFrameOffsetY,
    beamFrameOpacity,
    beamFrameRotation
  });

  const triggerPresetFeedback = (msg) => {
    setPresetFeedbackMsg(msg);
    setTimeout(() => {
      setPresetFeedbackMsg((prev) => (prev === msg ? '' : prev));
    }, 2800);
  };

  const applyBeamConfig = (config) => {
    if (!config) return;
    if (config.spotlightType !== undefined) setSpotlightType(config.spotlightType);
    if (config.beamShape !== undefined) setBeamShape(config.beamShape);
    if (config.useBeamDimensions !== undefined) setUseBeamDimensions(Boolean(config.useBeamDimensions));
    if (config.radius !== undefined) setRadius(Number(config.radius));
    if (config.beamWidth !== undefined) setBeamWidth(Number(config.beamWidth));
    if (config.beamHeight !== undefined) setBeamHeight(Number(config.beamHeight));
    if (config.beamAngle !== undefined) setBeamAngle(Number(config.beamAngle));
    if (config.coneSpread !== undefined) setConeSpread(Number(config.coneSpread));
    if (config.beamStartWidth !== undefined) setBeamStartWidth(Number(config.beamStartWidth));
    if (config.beamBgColor !== undefined) setBeamBgColor(config.beamBgColor);
    if (config.enableBeamBg !== undefined) setEnableBeamBg(Boolean(config.enableBeamBg));
    if (config.beamOpacity !== undefined) setBeamOpacity(Number(config.beamOpacity));

    if (config.beamBorderMode !== undefined) setBeamBorderMode(config.beamBorderMode);
    if (config.beamBorderWidth !== undefined) setBeamBorderWidth(Number(config.beamBorderWidth));
    if (config.beamBorderColor !== undefined) setBeamBorderColor(config.beamBorderColor);
    if (config.beamBorderStyle !== undefined) setBeamBorderStyle(config.beamBorderStyle);
    if (config.beamBorderScale !== undefined) setBeamBorderScale(Number(config.beamBorderScale));
    if (config.beamBorderOffsetX !== undefined) setBeamBorderOffsetX(Number(config.beamBorderOffsetX));
    if (config.beamBorderOffsetY !== undefined) setBeamBorderOffsetY(Number(config.beamBorderOffsetY));

    // Khung PNG
    if (config.selectedBeamFrameCategory !== undefined) setSelectedBeamFrameCategory(config.selectedBeamFrameCategory);
    if (config.selectedBeamFrameId !== undefined) setSelectedBeamFrameId(config.selectedBeamFrameId);
    if (config.beamFrameScale !== undefined) setBeamFrameScale(Number(config.beamFrameScale));
    if (config.useBeamFrameDimensions !== undefined) setUseBeamFrameDimensions(Boolean(config.useBeamFrameDimensions));
    if (config.beamFrameWidth !== undefined) setBeamFrameWidth(Number(config.beamFrameWidth));
    if (config.beamFrameHeight !== undefined) setBeamFrameHeight(Number(config.beamFrameHeight));
    if (config.beamFrameOffsetX !== undefined) setBeamFrameOffsetX(Number(config.beamFrameOffsetX));
    if (config.beamFrameOffsetY !== undefined) setBeamFrameOffsetY(Number(config.beamFrameOffsetY));
    if (config.beamFrameOpacity !== undefined) setBeamFrameOpacity(Number(config.beamFrameOpacity));
    if (config.beamFrameRotation !== undefined) setBeamFrameRotation(Number(config.beamFrameRotation));

    // Nạp lại ảnh khung nếu ở chế độ 'image'
    if (config.beamBorderMode === 'image' && config.selectedBeamFrameId && config.selectedBeamFrameId !== 'custom') {
      const allPresets = [...KINH_LUP_FRAMES, ...KHUNG_NGANG_FRAMES];
      const found = allPresets.find((p) => p.id === config.selectedBeamFrameId);
      if (found) {
        const img = new Image();
        img.onload = () => setBeamFrameImg(img);
        img.src = found.src;
      }
    }
  };

  const handleApplyBeamPreset = (preset) => {
    if (!preset || !preset.config) return;
    applyBeamConfig(preset.config);
    setSelectedPresetId(preset.id);
    triggerPresetFeedback(`✓ Đã áp dụng: ${preset.name}`);
  };

  const handleAddBeamPreset = (e) => {
    if (e) e.preventDefault();
    const name = newPresetName.trim() || `Mẫu Vệt Sáng #${beamPresets.length + 1}`;
    const newPreset = {
      id: `beam_preset_${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      config: getCurrentBeamConfig()
    };
    const updated = [newPreset, ...beamPresets];
    setBeamPresets(updated);
    try {
      setUserStorageItem(BEAM_PRESETS_STORAGE_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn('Lỗi lưu mẫu vệt sáng:', err);
    }
    setSelectedPresetId(newPreset.id);
    setNewPresetName('');
    setIsAddingPreset(false);
    triggerPresetFeedback(`✓ Đã lưu thành công: ${name}`);
  };

  const handleOverwriteBeamPreset = (presetId) => {
    const target = beamPresets.find((p) => p.id === presetId);
    if (!target) return;
    const confirmed = window.confirm(`Bạn có chắc chắn muốn LƯU ĐÈ toàn bộ cài đặt vệt sáng & đèn pin hiện tại vào mục "${target.name}"?`);
    if (!confirmed) return;

    const updated = beamPresets.map((p) => {
      if (p.id === presetId) {
        return {
          ...p,
          updatedAt: new Date().toISOString(),
          config: getCurrentBeamConfig()
        };
      }
      return p;
    });
    setBeamPresets(updated);
    try {
      setUserStorageItem(BEAM_PRESETS_STORAGE_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn('Lỗi lưu đè mẫu vệt sáng:', err);
    }
    setSelectedPresetId(presetId);
    triggerPresetFeedback(`✓ Đã lưu đè cài đặt vào: ${target.name}`);
  };

  const handleStartRename = (preset) => {
    setEditingPresetId(preset.id);
    setEditingPresetName(preset.name);
  };

  const handleSaveRename = (presetId) => {
    if (!editingPresetName.trim()) {
      setEditingPresetId(null);
      return;
    }
    const updated = beamPresets.map((p) => {
      if (p.id === presetId) {
        return { ...p, name: editingPresetName.trim(), updatedAt: new Date().toISOString() };
      }
      return p;
    });
    setBeamPresets(updated);
    try {
      setUserStorageItem(BEAM_PRESETS_STORAGE_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn('Lỗi đổi tên mẫu vệt sáng:', err);
    }
    setEditingPresetId(null);
    setEditingPresetName('');
    triggerPresetFeedback(`✓ Đã đổi tên thành công!`);
  };

  const handleDeleteBeamPreset = (presetId, presetName) => {
    if (beamPresets.length <= 1) {
      alert('Cần giữ lại ít nhất 1 mục trong danh sách!');
      return;
    }
    const confirmed = window.confirm(`Bạn có chắc chắn muốn XÓA mục "${presetName}"?`);
    if (!confirmed) return;

    const updated = beamPresets.filter((p) => p.id !== presetId);
    setBeamPresets(updated);
    try {
      setUserStorageItem(BEAM_PRESETS_STORAGE_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn('Lỗi xóa mẫu vệt sáng:', err);
    }
    if (selectedPresetId === presetId) {
      setSelectedPresetId(updated[0]?.id || null);
    }
    triggerPresetFeedback(`✓ Đã xóa mục: ${presetName}`);
  };

  // Load cover overlay image từ IndexedDB khi mount
  useEffect(() => {
    loadLocalImage('flashlight_cover_overlay').then(url => {
      if (url) {
        const img = new Image();
        img.onload = () => setCoverOverlayImg(img);
        img.src = url;
      }
    });
  }, []);

  // Lắng nghe phím mũi tên bàn phím để dịch chuyển vị trí ảnh phủ (Cover Overlay)
  useEffect(() => {
    const handleArrowKey = (e) => {
      const isCoverImageMode = (gameMode === 'cover' && coverBlendMode === 'image') || (gameMode === 'reveal' && shadowStyle === 'image');
      if (!isCoverImageMode || !coverOverlayImg) return;
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      const step = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCoverOverlayOffsetY((prev) => Math.max(-400, prev - step));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCoverOverlayOffsetY((prev) => Math.min(400, prev + step));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCoverOverlayOffsetX((prev) => Math.max(-400, prev - step));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCoverOverlayOffsetX((prev) => Math.min(400, prev + step));
      }
    };

    window.addEventListener('keydown', handleArrowKey);
    return () => window.removeEventListener('keydown', handleArrowKey);
  }, [gameMode, coverBlendMode, shadowStyle, coverOverlayImg]);

  // Bắt phím ESC để thoát chế độ Ẩn Giao Diện (Quay về giữ nguyên Sidebar)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        setIs916Mode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setIs916Mode]);

  // Load Image
  useEffect(() => {
    if (!imageSrc) {
      imgRef.current = null;
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imageSrc;
    img.onload = () => {
      imgRef.current = img;
      renderCanvas();
    };
  }, [imageSrc]);

  // Tính toán tọa độ Canvas 540x960 từ tọa độ clientX, clientY bất kỳ
  const coordsFromClientPoint = (clientX, clientY) => {
    if (!containerRef.current || !canvasRef.current) return { canvasX: 0, canvasY: 0, rawX: 0, rawY: 0 };
    if (clientX === undefined || clientY === undefined) return { canvasX: 0, canvasY: 0, rawX: 0, rawY: 0 };

    const containerRect = containerRef.current.getBoundingClientRect();
    const rawX = clientX - containerRect.left;
    const rawY = clientY - containerRect.top;

    const canvas = canvasRef.current;
    const canvasRect = canvas.getBoundingClientRect();
    if (canvasRect.width === 0 || canvasRect.height === 0) return { canvasX: 0, canvasY: 0, rawX, rawY };

    const cRawX = clientX - canvasRect.left;
    const cRawY = clientY - canvasRect.top;

    let canvasX;
    let canvasY;
    if (isPortraitStage) {
      canvasX = (cRawX / canvasRect.width) * canvas.width;
      canvasY = (cRawY / canvasRect.height) * canvas.height;
    } else {
      canvasY = (cRawX / canvasRect.width) * canvas.height;
      canvasX = (1 - (cRawY / canvasRect.height)) * canvas.width;
    }

    return { canvasX, canvasY, rawX, rawY };
  };

  // Tính toán tọa độ Canvas 540x960 từ tọa độ chuột hoặc cảm ứng thực tế (PC & Mobile/iPad)
  const getCanvasCoords = (e) => {
    const point = e.touches?.[0] || e.changedTouches?.[0] || e;
    return coordsFromClientPoint(point.clientX, point.clientY);
  };

  // Cố định con trỏ vào chính giữa sân khấu để người dùng dễ quan sát và kéo chỉnh
  const centerCursor = () => {
    if (!containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const rawX = containerRect.width / 2;
    const rawY = containerRect.height / 2;

    let canvasX = 270;
    let canvasY = 480;
    if (canvasRef.current) {
      canvasX = canvasRef.current.width / 2;
      canvasY = canvasRef.current.height / 2;
    }
    const nextPos = { x: canvasX, y: canvasY, rawX, rawY };
    cursorPosRef.current = nextPos;
    setCursorPos(nextPos);
  };

  const cursorPosRef = useRef(cursorPos);
  useEffect(() => {
    cursorPosRef.current = cursorPos;
  }, [cursorPos]);

  // Luôn hiển thị vệt sáng & khung viền ở giữa sân khấu khi mới mở / chuyển chế độ Khởi chạy / xoay màn hình
  useEffect(() => {
    const timer = setTimeout(() => {
      if (cursorPosRef.current.x < 0 || is916Mode) {
        centerCursor();
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [is916Mode, isPortraitStage]);

  useEffect(() => {
    if (lockPointerToCenter) {
      centerCursor();
      const handleResize = () => centerCursor();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, [lockPointerToCenter, is916Mode, isPortraitStage]);

  const mouseRafIdRef = useRef(null);
  const latestCoordsRef = useRef(null);
  const renderCanvasRef = useRef(null);
  const touchDragRef = useRef({ active: false, pointerId: null, lastX: 0, lastY: 0 });

  const scheduleCursorUpdate = (coords) => {
    latestCoordsRef.current = coords;
    cursorPosRef.current = { x: coords.canvasX, y: coords.canvasY, rawX: coords.rawX, rawY: coords.rawY };
    if (!mouseRafIdRef.current) {
      mouseRafIdRef.current = requestAnimationFrame(() => {
        mouseRafIdRef.current = null;
        if (latestCoordsRef.current) {
          const { canvasX, canvasY, rawX, rawY } = latestCoordsRef.current;
          cursorPosRef.current = { x: canvasX, y: canvasY, rawX, rawY };
          if (renderCanvasRef.current) {
            renderCanvasRef.current();
          }
          if (enablePointer || isPlacingQm) {
            setCursorPos({ x: canvasX, y: canvasY, rawX, rawY });
          }
        }
      });
    }
  };

  const getTouchOffsetCoords = (e) => {
    if (isPlacingQm || !containerRef.current) {
      return coordsFromClientPoint(e.clientX, e.clientY);
    }
    const containerRect = containerRef.current.getBoundingClientRect();
    const targetX = Math.max(containerRect.left, Math.min(containerRect.right, e.clientX + (touchOffsetX || 0)));
    const targetY = Math.max(containerRect.top, Math.min(containerRect.bottom, e.clientY + (touchOffsetY || 0)));
    return coordsFromClientPoint(targetX, targetY);
  };

  const getCharacterDrawMetrics = () => {
    const activeImg = imgRef.current;
    const imgW = activeImg?.width || 400;
    const imgH = activeImg?.height || 600;
    const fitScale = Math.min((540 * 0.82) / imgW, (960 * 0.78) / imgH);
    const baseW = imgW * fitScale;
    const baseH = imgH * fitScale;
    const charScale = Math.max(0.1, (scale || 100) / 100);
    const drawW = baseW * charScale;
    const drawH = baseH * charScale;
    return {
      baseW,
      baseH,
      drawW,
      drawH,
      drawX: (540 - drawW) / 2 + (offsetX || 0),
      drawY: (960 - drawH) / 2 + (offsetY || 0),
    };
  };

  const beginLayoutDrag = (e, index, groupAll = false) => {
    if (!activeLayoutEdit) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (!groupAll && index !== undefined) setSelectedTopIndex(index);
    const metrics = getCharacterDrawMetrics();
    layoutDragRef.current = {
      mode: activeLayoutEdit,
      resize: e.target.dataset.resize === 'true',
      groupAll,
      groupBounds: groupAll ? getTopGroupBounds(topItems) : null,
      itemsSnapshot: groupAll ? topItems.map((it) => ({ ...it })) : null,
      index,
      item: !groupAll && index !== undefined ? { ...topItems[index] } : null,
      x: e.clientX,
      y: e.clientY,
      charScale: scale,
      charOffsetX: offsetX,
      charOffsetY: offsetY,
      baseW: metrics.baseW,
      baseH: metrics.baseH,
      bluePanel: { ...bluePanel },
    };
  };

  // Bắt đầu chạm cảm ứng: vệt sáng bám theo tay nhưng lệch ra theo touchOffsetX / touchOffsetY để ngón tay không che mất hình
  const handlePointerDown = (e) => {
    if (activeLayoutEdit || lockPointerToCenter) return;
    if (e.pointerType === 'touch') {
      touchDragRef.current = {
        active: true,
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY
      };
      scheduleCursorUpdate(getTouchOffsetCoords(e));
    } else {
      scheduleCursorUpdate(coordsFromClientPoint(e.clientX, e.clientY));
    }
  };

  // Di chuyển chuột (trực tiếp trên PC) hoặc kéo cảm ứng (bám theo ngón tay kèm độ lệch trên Mobile/iPad)
  const handlePointerMove = (e) => {
    const layoutInfo = layoutDragRef.current;
    if (layoutInfo && activeLayoutEdit) {
      const dx = (e.clientX - layoutInfo.x) / (stageScale || 1);
      const dy = (e.clientY - layoutInfo.y) / (stageScale || 1);
      const isRotated90 = !isPortraitStage;
      const x = isRotated90 ? -dy : dx;
      const y = isRotated90 ? dx : dy;

      if (layoutInfo.groupAll && layoutInfo.itemsSnapshot) {
        if (layoutInfo.resize && layoutInfo.groupBounds) {
          const { width: bw, height: bh, cx, cy } = layoutInfo.groupBounds;
          const factor = clampVal(1 + (2 * (x * bw + y * bh)) / Math.max(1, bw * bw + bh * bh), 0.25, 3);
          setTopItems(
            layoutInfo.itemsSnapshot.map((it) => ({
              ...it,
              x: clampVal(Math.round(cx + (it.x - cx) * factor), 0, 540),
              y: clampVal(Math.round(cy + (it.y - cy) * factor), 0, 960),
              size: clampVal(Math.round(it.size * factor), 10, 300),
            }))
          );
        } else {
          setTopItems(
            layoutInfo.itemsSnapshot.map((it) => ({
              ...it,
              x: clampVal(Math.round(it.x + x), 0, 540),
              y: clampVal(Math.round(it.y + y), 0, 960),
            }))
          );
        }
      } else if (layoutInfo.item) {
        const { index, item } = layoutInfo;
        if (layoutInfo.resize) {
          const { w, h } = FLASHLIGHT_TOP_ITEMS[index];
          const delta = (200 * (x * w + y * h)) / (w * w + h * h);
          updateTopItem(index, { size: clampVal(Math.round(item.size + delta), 10, 300) });
        } else {
          updateTopItem(index, {
            x: clampVal(Math.round(item.x + x), 0, 540),
            y: clampVal(Math.round(item.y + y), 0, 960),
          });
        }
      } else if (layoutInfo.mode === 'bluePanel') {
        if (layoutInfo.resize) {
          setBluePanel((prev) => ({
            ...prev,
            width: clampVal(Math.round(layoutInfo.bluePanel.width + 2 * x), 20, 540),
            height: clampVal(Math.round(layoutInfo.bluePanel.height + 2 * y), 20, 960),
          }));
        } else {
          setBluePanel((prev) => ({
            ...prev,
            x: clampVal(Math.round(layoutInfo.bluePanel.x + x), -270, 270),
            y: clampVal(Math.round(layoutInfo.bluePanel.y + y), -480, 480),
          }));
        }
      } else if (layoutInfo.mode === 'character') {
        if (layoutInfo.resize) {
          const { baseW, baseH } = layoutInfo;
          const deltaScale = (200 * (x * baseW + y * baseH)) / Math.max(1, baseW * baseW + baseH * baseH);
          setScale(clampVal(Math.round(layoutInfo.charScale + deltaScale), 10, 500));
        } else {
          setOffsetX(clampVal(Math.round(layoutInfo.charOffsetX + x), -400, 400));
          setOffsetY(clampVal(Math.round(layoutInfo.charOffsetY + y), -500, 500));
        }
      }
      return;
    }

    if (activeLayoutEdit || lockPointerToCenter) return;
    if (e.pointerType === 'touch') {
      if (!touchDragRef.current.active || touchDragRef.current.pointerId !== e.pointerId) return;
      scheduleCursorUpdate(getTouchOffsetCoords(e));
    } else {
      scheduleCursorUpdate(coordsFromClientPoint(e.clientX, e.clientY));
    }
  };

  const handlePointerUp = (e) => {
    layoutDragRef.current = null;
    if (touchDragRef.current.pointerId === e.pointerId) {
      touchDragRef.current.active = false;
      touchDragRef.current.pointerId = null;
    }
  };

  useEffect(() => {
    return () => {
      if (mouseRafIdRef.current) {
        cancelAnimationFrame(mouseRafIdRef.current);
      }
    };
  }, []);

  // Khi đang ở chế độ Đặt Dấu '?', nhấp chuột vào sân khấu để thêm hoặc xóa dấu ?
  const handleStageClick = (e) => {
    if (is916Mode || !isPlacingQm) return;
    const { canvasX, canvasY } = getCanvasCoords(e);
    const roundX = Math.round(canvasX);
    const roundY = Math.round(canvasY);

    // Kiểm tra xem có nhấp trúng dấu ? đã có nào để xóa không (bán kính 25px)
    const existingIdx = questionMarks.findIndex(
      (qm) => Math.hypot(qm.x - roundX, qm.y - roundY) < Math.max(25, (qm.size || qmDefaultSize) / 2)
    );

    if (existingIdx !== -1) {
      // Xóa dấu ? vừa bấm trúng
      setQuestionMarksWithHistory((prev) => prev.filter((_, idx) => idx !== existingIdx));
    } else {
      // Thêm dấu ? mới tại vị trí nhấp (hỗ trợ tính năng random cỡ chữ và màu sắc)
      let calculatedSize = qmDefaultSize;
      if (qmRandomSize) {
        const vMin = Math.min(qmMinSize, qmMaxSize);
        const vMax = Math.max(qmMinSize, qmMaxSize);
        calculatedSize = Math.floor(Math.random() * (vMax - vMin + 1)) + vMin;
      }

      let calculatedColor = undefined;
      if (qmRandomColor) {
        const colorPalette = ['#ef4444', '#facc15', '#f97316', '#ffffff', '#06b6d4', '#22c55e', '#a855f7', '#f472b6', '#3b82f6'];
        calculatedColor = colorPalette[Math.floor(Math.random() * colorPalette.length)];
      }

      const newQm = {
        id: `qm-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        x: roundX,
        y: roundY,
        size: calculatedSize,
        ...(calculatedColor ? { color: calculatedColor } : {})
      };
      setQuestionMarksWithHistory((prev) => [...prev, newQm]);
    }
  };

  // Render Canvas Logic
  const renderCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const curPos = cursorPosRef.current;
    const activeImg = imgRef.current;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    if (!activeImg || !activeImg.width || !activeImg.height) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    // Tỉ lệ cơ sở (Fit chuẩn 100% không cắt bất kỳ mép nào):
    // Khống chế an toàn ban đầu để cả chiều cao (đầu/chân) lẫn chiều rộng (đuôi/lưng) nằm trọn vẹn trong khung
    const maxBoxW = width * 0.82;   // 540 * 0.82 = 442px
    const maxBoxH = height * 0.78;  // 960 * 0.78 = 748px

    const scaleW = maxBoxW / activeImg.width;
    const scaleH = maxBoxH / activeImg.height;
    const fitScale = Math.min(scaleW, scaleH);

    const baseW = activeImg.width * fitScale;
    const baseH = activeImg.height * fitScale;

    // PHÓNG TO / THU NHỎ TỰ DO HOÀN TOÀN THEO Ý NGƯỜI DÙNG (KHÔNG HỀ BỊ GIỚI HẠN)
    const charScale = Math.max(0.1, (scale || 100) / 100);
    const drawW = baseW * charScale;
    const drawH = baseH * charScale;

    // Căn giữa từ tâm và dịch chuyển theo Offset người dùng chỉnh
    const drawX = (width - drawW) / 2 + (offsetX || 0);
    const drawY = (height - drawH) / 2 + (offsetY || 0);

    // Hàm tạo đường dẫn hình dạng của vệt sáng Đèn Pin (Dùng chung cho Soi Sáng, Phủ Màu và Khung Viền)
    const createBeamPath = (c) => {
      if (spotlightType === 'circle') {
        const isCustomDim = beamShape === 'custom' || useBeamDimensions;
        const effectiveRx = isCustomDim ? (beamWidth || 160) / 2 : radius;
        const effectiveRy = isCustomDim ? (beamHeight || 160) / 2 : radius;
        drawCustomShape(c, beamShape || 'circle', curPos.x, curPos.y, effectiveRx, effectiveRy);
      } else {
        c.beginPath();
        const centerRad = (beamAngle * Math.PI) / 180;
        const halfSpreadRad = ((coneSpread / 2) * Math.PI) / 180;
        const length = Math.max(width, height) * 3;

        const canvasRect = canvasRef.current?.getBoundingClientRect();
        const scaleToCanvas = canvasRect && canvasRect.width > 0 ? (height / canvasRect.width) : 1;
        const hwCanvas = ((beamStartWidth || 55) / 2) * scaleToCanvas;

        const perpX = -Math.sin(centerRad);
        const perpY = Math.cos(centerRad);

        const p1x = curPos.x - hwCanvas * perpX;
        const p1y = curPos.y - hwCanvas * perpY;
        const p2x = curPos.x + hwCanvas * perpX;
        const p2y = curPos.y + hwCanvas * perpY;

        const angle1 = centerRad - halfSpreadRad;
        const angle2 = centerRad + halfSpreadRad;

        const q1x = p1x + Math.cos(angle1) * length;
        const q1y = p1y + Math.sin(angle1) * length;
        const q2x = p2x + Math.cos(angle2) * length;
        const q2y = p2y + Math.sin(angle2) * length;

        c.moveTo(p1x, p1y);
        c.lineTo(q1x, q1y);
        c.lineTo(q2x, q2y);
        c.lineTo(p2x, p2y);
        c.closePath();
      }
    };

    // Hàm vẽ khung viền (Border CSS hoặc Khung Ảnh PNG) đè lên phía trên của vệt sáng
    const renderBeamOverlayFrame = (targetShape, targetRx, targetRy) => {
      if (isPlacingQm && !is916Mode) return;
      if (curPos.x < -100 || curPos.y < -100) return;

      // TRƯỜNG HỢP 1: Khung Ảnh PNG
      if (beamBorderMode === 'image' && beamFrameImg) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.max(0.05, Math.min(1, (beamFrameOpacity ?? 100) / 100));

        // Kích thước Khung PNG hoàn toàn độc lập với kích thước vệt sáng (targetRx, targetRy)
        let frameW;
        let frameH;
        if (useBeamFrameDimensions) {
          frameW = Math.max(20, beamFrameWidth || 260);
          frameH = Math.max(20, beamFrameHeight || 260);
        } else {
          // Tự động tính theo tỉ lệ gốc (aspect ratio) của ảnh khung để không bị méo hình
          const imgW = beamFrameImg.naturalWidth || beamFrameImg.width || 260;
          const imgH = beamFrameImg.naturalHeight || beamFrameImg.height || 260;
          const aspect = imgW / imgH;

          // Chuẩn hóa kích thước cơ sở độc lập (không dính líu đến vệt sáng targetRx / targetRy)
          let baseW = 260;
          let baseH = 260;
          if (aspect >= 2.0) {
            // Dạng khung ngang / banner rộng (như khung-ngang tỉ lệ 3:1)
            baseW = 380;
            baseH = Math.round(baseW / aspect);
          } else if (aspect >= 1.0) {
            baseW = 260;
            baseH = Math.round(baseW / aspect);
          } else if (aspect < 0.5) {
            // Dạng tay dài cầm kính lúp (tỉ lệ ~0.33)
            baseH = 620;
            baseW = Math.round(baseH * aspect);
          } else {
            // Dạng dọc như kính lúp có cán cầm (tỉ lệ ~0.75 - 0.85)
            baseH = 280;
            baseW = Math.round(baseH * aspect);
          }

          const scaleFactor = Math.max(0.1, (beamFrameScale ?? 100) / 100);
          frameW = baseW * scaleFactor;
          frameH = baseH * scaleFactor;
        }
        const frameCenterX = curPos.x + (beamFrameOffsetX ?? 0);
        const frameCenterY = curPos.y + (beamFrameOffsetY ?? 0);
        const rotRad = ((beamFrameRotation || 0) * Math.PI) / 180;

        ctx.translate(frameCenterX, frameCenterY);
        if (rotRad !== 0) {
          ctx.rotate(rotRad);
        }
        ctx.drawImage(beamFrameImg, -frameW / 2, -frameH / 2, frameW, frameH);
        ctx.restore();
        return;
      }

      // TRƯỜNG HỢP 2: Viền Vẽ Vector / CSS
      if (beamBorderMode === 'custom' || (beamBorderMode !== 'none' && beamBorderWidth > 0)) {
        if (beamBorderWidth <= 0) return;

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = beamBorderWidth;
        ctx.strokeStyle = beamBorderColor || '#ffffff';

        if (beamBorderStyle === 'dashed') {
          ctx.setLineDash([Math.max(4, beamBorderWidth * 2.5), Math.max(3, beamBorderWidth * 1.8)]);
        } else if (beamBorderStyle === 'glow') {
          ctx.shadowColor = beamBorderColor || '#ffffff';
          ctx.shadowBlur = Math.max(6, beamBorderWidth * 2.8);
        }

        const scaleFactor = Math.max(0.1, (beamBorderScale ?? 100) / 100);
        const borderRx = targetRx * scaleFactor;
        const borderRy = targetRy * scaleFactor;
        const borderCx = curPos.x + (beamBorderOffsetX ?? 0);
        const borderCy = curPos.y + (beamBorderOffsetY ?? 0);

        if (spotlightType === 'cone') {
          if (beamBorderOffsetX || beamBorderOffsetY) {
            ctx.save();
            ctx.translate(beamBorderOffsetX || 0, beamBorderOffsetY || 0);
            createBeamPath(ctx);
            ctx.stroke();
            ctx.restore();
          } else {
            createBeamPath(ctx);
            ctx.stroke();
          }
        } else {
          drawCustomShape(ctx, targetShape || 'circle', borderCx, borderCy, borderRx, borderRy);
          ctx.stroke();

          if (beamBorderStyle === 'double') {
            const gap = Math.max(3, beamBorderWidth * 1.2);
            ctx.lineWidth = Math.max(1, beamBorderWidth * 0.6);
            drawCustomShape(ctx, targetShape || 'circle', borderCx, borderCy, borderRx + gap, borderRy + gap);
            ctx.stroke();
          }
        }

        ctx.restore();
      }
    };

    // Clear background
    ctx.clearRect(0, 0, width, height);

    if (gameMode === 'cover') {
      // ===== CHẾ ĐỘ 2: PHỦ MÀU CHE ẢNH (NHUỘM MÀU / TINTING) =====
      // Bước 1: Vẽ Ảnh nhân vật màu gốc sắc nét (Chỉ vẽ trước với các chế độ Nhuộm màu hoặc Che đặc)
      // Với chế độ 'image' (Ảnh phủ lên), ẩn hoàn toàn ảnh gốc bên ngoài, CHỈ hiển thị trong vùng sáng đèn pin (trừ khi bật chế độ căn chỉnh)
      if (coverBlendMode !== 'image') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
      } else if (showOriginalImage) {
        // CHẾ ĐỘ CĂN CHỈNH: Vẽ ảnh gốc ở dưới lớp ảnh phủ để người dùng so khớp vị trí & kích thước
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.max(0.1, (originalImagePreviewOpacity ?? 65) / 100);
        ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // Bước 2: Nhuộm màu nhân vật và hiển thị lớp phủ màu theo hình dáng đã cài đặt
      if (!isPlacingQm || is916Mode) {
        const effectiveRx = (coverShape === 'custom' || useCoverDimensions) ? (coverWidth || 160) / 2 : radius;
        const effectiveRy = (coverShape === 'custom' || useCoverDimensions) ? (coverHeight || 160) / 2 : radius;
        const opacity = Math.max(0.05, Math.min(1, (coverOpacity ?? 100) / 100));

        if (coverBlendMode === 'solid') {
          // Kiểu che đặc phẳng (Flat solid cover)
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = opacity;
          ctx.fillStyle = coverColor || '#000000';
          drawCustomShape(ctx, coverShape || 'circle', curPos.x, curPos.y, effectiveRx, effectiveRy);
          ctx.fill();
          ctx.restore();
        } else if (coverBlendMode === 'image') {
          // === KIỂU ẢNH PHỦ LÊN: ẨN ẢNH GỐC BÊN NGOÀI, CHỈ HIỂN THỊ TRONG VÙNG SÁNG ĐÈN PIN ===
          if (coverOverlayImg) {
            const cw = width;
            const ch = height;
            // Kích thước và vị trí ảnh phủ: Lấy chuẩn chiều cao ảnh nhân vật (drawH) làm mốc, bảo toàn tỉ lệ thực của ảnh phủ không bị ép méo chiều rộng
            const naturalCoverW = coverOverlayImg.naturalWidth || coverOverlayImg.width || 1;
            const naturalCoverH = coverOverlayImg.naturalHeight || coverOverlayImg.height || 1;
            const overlayScaleFactor = Math.max(0.1, (coverOverlayScale ?? 100) / 100);
            const scaleFactorX = coverOverlayUseCustomDim ? Math.max(0.1, (coverOverlayScaleX ?? 100) / 100) : 1;
            const scaleFactorY = coverOverlayUseCustomDim ? Math.max(0.1, (coverOverlayScaleY ?? 100) / 100) : 1;

            const baseOverlayH = drawH;
            const baseOverlayW = (coverOverlayKeepAspect !== false)
              ? (drawH / naturalCoverH) * naturalCoverW
              : drawW;

            const overlayW = baseOverlayW * overlayScaleFactor * scaleFactorX;
            const overlayH = baseOverlayH * overlayScaleFactor * scaleFactorY;
            const overlayX = drawX + (drawW - overlayW) / 2 + (coverOverlayOffsetX || 0);
            const overlayY = drawY + (drawH - overlayH) / 2 + (coverOverlayOffsetY || 0);

            // 1. Dùng canvas phụ để vẽ ảnh phủ rồi đục lỗ vệt sáng đèn pin
            if (!coverCanvasRef.current) {
              coverCanvasRef.current = document.createElement('canvas');
            }
            const offCanvas = coverCanvasRef.current;
            if (offCanvas.width !== cw || offCanvas.height !== ch) {
              offCanvas.width = cw;
              offCanvas.height = ch;
            }
            const offCtx = offCanvas.getContext('2d');
            offCtx.clearRect(0, 0, cw, ch);

            // Vẽ ảnh phủ lên canvas phụ với độ mờ opacity
            offCtx.save();
            offCtx.globalAlpha = opacity;
            offCtx.drawImage(coverOverlayImg, overlayX, overlayY, overlayW, overlayH);
            offCtx.restore();

            // Đục thủng lớp ảnh phủ tại vị trí đèn pin với alpha 1.0 (Triệt tiêu 100% không còn tàn dư mờ mờ)
            if (!isPlacingQm || is916Mode) {
              offCtx.save();
              offCtx.globalCompositeOperation = 'destination-out';
              offCtx.globalAlpha = 1.0;
              offCtx.fillStyle = '#000000';
              if (spotlightType === 'cone') {
                createBeamPath(offCtx);
              } else {
                drawCustomShape(offCtx, coverShape || 'circle', curPos.x, curPos.y, effectiveRx, effectiveRy);
              }
              offCtx.fill();
              offCtx.lineWidth = 3;
              offCtx.strokeStyle = '#000000';
              offCtx.stroke();
              offCtx.restore();
            }

            // 2. Vẽ ảnh phủ đã đục lỗ lên canvas chính (Lúc này ngoài vệt đèn chỉ có ảnh phủ, hoàn toàn không có ảnh gốc)
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(offCanvas, 0, 0);
            ctx.restore();

            // 2.1. Đục thủng lớp ảnh phủ trực tiếp trên canvas chính để đảm bảo tuyệt đối không còn sót bất kỳ pixel nào của ảnh phủ trong vệt sáng
            if (!isPlacingQm || is916Mode) {
              ctx.save();
              ctx.globalCompositeOperation = 'destination-out';
              ctx.globalAlpha = 1.0;
              ctx.fillStyle = '#000000';
              if (spotlightType === 'cone') {
                createBeamPath(ctx);
              } else {
                drawCustomShape(ctx, coverShape || 'circle', curPos.x, curPos.y, effectiveRx, effectiveRy);
              }
              ctx.fill();
              ctx.restore();
            }

            // 3. CHỈ VẼ ẢNH GỐC BÊN DƯỚI TRONG ĐÚNG VÙNG SÁNG CỦA ĐÈN PIN (Clip giới hạn chuẩn xác)
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            if (spotlightType === 'cone') {
              createBeamPath(ctx);
            } else {
              drawCustomShape(ctx, coverShape || 'circle', curPos.x, curPos.y, effectiveRx, effectiveRy);
            }
            ctx.clip();
            ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
            ctx.restore();

            // 4. Vẽ khung viền (Border CSS hoặc Khung Ảnh PNG) đè lên phía trên của vệt sáng
            renderBeamOverlayFrame(coverShape || 'circle', effectiveRx, effectiveRy);
          } else {
            // Khi chưa tải ảnh phủ, vẽ ảnh gốc để xem
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
            ctx.restore();
          }
        } else {
          // Kiểu NHUỘM MÀU ẢNH (Color Tinting / Blend Mode):
          // 2.1: Nhuộm trực tiếp vào pixel của ảnh nhân vật bên dưới (Color / Multiply) nhưng chỉ trong vùng shape
          ctx.save();
          drawCustomShape(ctx, coverShape || 'circle', curPos.x, curPos.y, effectiveRx, effectiveRy);
          ctx.clip(); // Giới hạn hiệu ứng nhuộm màu CHỈ nằm trong hình dạng lớp phủ

          // Áp dụng lớp nhuộm màu lên nhân vật
          ctx.globalCompositeOperation = 'source-atop'; // Chỉ bám vào pixel của nhân vật
          ctx.fillStyle = coverColor || '#000000';

          if (coverBlendMode === 'tint-multiply') {
            // Nhuộm đậm nét (Multiply)
            ctx.globalAlpha = opacity;
            ctx.fillRect(0, 0, width, height);
          } else {
            // Nhuộm màu chuẩn sắc (Color Tinting: chuyển toàn bộ nhân vật sang tông màu coverColor)
            ctx.globalCompositeOperation = 'color';
            ctx.globalAlpha = 1;
            ctx.fillRect(0, 0, width, height);

            // Tăng cường độ đậm nếu opacity cao
            if (opacity > 0.5) {
              ctx.globalCompositeOperation = 'multiply';
              ctx.globalAlpha = (opacity - 0.5) * 0.7;
              ctx.fillRect(0, 0, width, height);
            }
          }
          ctx.restore();

          // 2.2: Luôn hiển thị hình dáng lớp phủ màu trên toàn bộ vùng (cả nền ngoài và nhân vật)
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = opacity * 0.45; // Lớp kính màu mờ bao quanh để luôn thấy rõ hình dáng
          ctx.fillStyle = coverColor || '#000000';
          drawCustomShape(ctx, coverShape || 'circle', curPos.x, curPos.y, effectiveRx, effectiveRy);
          ctx.fill();

          // Viền mảnh tinh tế quanh hình dáng lớp phủ để định hình rõ nét
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = coverColor || '#000000';
          ctx.globalAlpha = Math.min(1, opacity * 0.85);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Dấu hỏi chấm (nếu có bật)
      if (enableQuestionMarks && questionMarks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        drawQuestionMarksOnCanvas(ctx, questionMarks, {
          qmDefaultSize,
          qmColor,
          qmBgShape,
          qmBgColor,
          qmBgOpacity,
          qmBgScale
        });
        ctx.restore();
      }

    } else {
      // ===== CHẾ ĐỘ 1: SOI ĐÈN CHIẾU SÁNG (BÓNG ĐEN -> SOI TỚI ĐÂU SÁNG TỚI ĐÓ) =====
      if (shadowStyle === 'image') {
        // === TÙY CHỌN: DÙNG ẢNH PHỦ CHO BÓNG NHÂN VẬT (GIỐNG BÊN PHỦ MÀU CHE ẢNH) ===
        if (coverOverlayImg) {
          // CHẾ ĐỘ CĂN CHỈNH: Vẽ ảnh gốc ở dưới lớp ảnh phủ để người dùng so khớp vị trí & kích thước
          if (showOriginalImage) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = Math.max(0.1, (originalImagePreviewOpacity ?? 65) / 100);
            ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
            ctx.restore();
          }

          const cw = width;
          const ch = height;
          // Kích thước và vị trí ảnh phủ: Lấy chuẩn chiều cao ảnh nhân vật (drawH) làm mốc, bảo toàn tỉ lệ thực của ảnh phủ không bị ép méo chiều rộng
          const naturalCoverW = coverOverlayImg.naturalWidth || coverOverlayImg.width || 1;
          const naturalCoverH = coverOverlayImg.naturalHeight || coverOverlayImg.height || 1;
          const overlayScaleFactor = Math.max(0.1, (coverOverlayScale ?? 100) / 100);
          const scaleFactorX = coverOverlayUseCustomDim ? Math.max(0.1, (coverOverlayScaleX ?? 100) / 100) : 1;
          const scaleFactorY = coverOverlayUseCustomDim ? Math.max(0.1, (coverOverlayScaleY ?? 100) / 100) : 1;

          const baseOverlayH = drawH;
          const baseOverlayW = (coverOverlayKeepAspect !== false)
            ? (drawH / naturalCoverH) * naturalCoverW
            : drawW;

          const overlayW = baseOverlayW * overlayScaleFactor * scaleFactorX;
          const overlayH = baseOverlayH * overlayScaleFactor * scaleFactorY;
          const overlayX = drawX + (drawW - overlayW) / 2 + (coverOverlayOffsetX || 0);
          const overlayY = drawY + (drawH - overlayH) / 2 + (coverOverlayOffsetY || 0);
          const opacity = Math.max(0.05, Math.min(1, (coverOpacity ?? 100) / 100));

          // 1. Dùng canvas phụ để vẽ ảnh phủ rồi đục lỗ vệt sáng đèn pin
          if (!coverCanvasRef.current) {
            coverCanvasRef.current = document.createElement('canvas');
          }
          const offCanvas = coverCanvasRef.current;
          if (offCanvas.width !== cw || offCanvas.height !== ch) {
            offCanvas.width = cw;
            offCanvas.height = ch;
          }
          const offCtx = offCanvas.getContext('2d');
          offCtx.clearRect(0, 0, cw, ch);

          // Vẽ ảnh phủ lên canvas phụ với opacity
          offCtx.save();
          offCtx.globalAlpha = opacity;
          offCtx.drawImage(coverOverlayImg, overlayX, overlayY, overlayW, overlayH);
          offCtx.restore();

          // Đục thủng lớp ảnh phủ tại vị trí đèn pin với alpha 1.0 (Triệt tiêu 100% không còn tàn dư mờ mờ)
          if (!isPlacingQm || is916Mode) {
            offCtx.save();
            offCtx.globalCompositeOperation = 'destination-out';
            offCtx.globalAlpha = 1.0;
            offCtx.fillStyle = '#000000';
            createBeamPath(offCtx);
            offCtx.fill();
            offCtx.lineWidth = 3;
            offCtx.strokeStyle = '#000000';
            offCtx.stroke();
            offCtx.restore();
          }

          // 2. Vẽ canvas phụ (ảnh phủ đã đục lỗ) lên canvas chính
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(offCanvas, 0, 0);
          ctx.restore();

          // 2.1. Đục thủng lớp ảnh phủ trực tiếp trên canvas chính để đảm bảo tuyệt đối không còn sót bất kỳ pixel nào của ảnh phủ trong vệt sáng
          if (!isPlacingQm || is916Mode) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.globalAlpha = 1.0;
            ctx.fillStyle = '#000000';
            createBeamPath(ctx);
            ctx.fill();
            ctx.restore();
          }

          // 2.2. VẼ MÀU QUẦNG SÁNG ĐÈN PIN TRỰC TIẾP TRÊN CANVAS ĐỂ ĐỒNG BỘ 100% CÙNG FRAME VỚI KHUNG VIỀN
          if (enableBeamBg && beamBgColor && (!isPlacingQm || is916Mode)) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = Math.max(0, Math.min(1, beamOpacity / 100));
            ctx.fillStyle = beamBgColor;
            createBeamPath(ctx);
            ctx.fill();
            ctx.restore();
          }

          // 3. Dấu hỏi chấm '?' nếu có bật
          if (enableQuestionMarks && questionMarks.length > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            drawQuestionMarksOnCanvas(ctx, questionMarks, {
              qmDefaultSize,
              qmColor,
              qmBgShape,
              qmBgColor,
              qmBgOpacity,
              qmBgScale
            });
            ctx.restore();
          }

          // 4. CHỈ VẼ ẢNH GỐC TRONG VÙNG ĐÈN PIN (Đục lỗ hoàn hảo sắc nét)
          if (!isPlacingQm || is916Mode) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            createBeamPath(ctx);
            ctx.clip();
            ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
            ctx.restore();

            // 5. Vẽ khung viền (Border CSS hoặc Khung Ảnh PNG) đè lên phía trên của vệt sáng
            const isCustomDim = beamShape === 'custom' || useBeamDimensions;
            const effRx = isCustomDim ? (beamWidth || 160) / 2 : radius;
            const effRy = isCustomDim ? (beamHeight || 160) / 2 : radius;
            renderBeamOverlayFrame(beamShape || 'circle', effRx, effRy);
          }
        } else {
          // Khi chưa tải ảnh phủ, vẽ ảnh gốc mờ 60% và khung viền nét đứt hướng dẫn
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 0.6;
          ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
          ctx.restore();
        }
      } else {
        // BƯỚC 1: Vẽ Ảnh màu gốc ở dưới cùng (dịch chuyển theo offsetY & tỉ lệ chuẩn)
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);

        // BƯỚC 2: Phủ lớp Nền Bóng (Màu trơn, Gradient, Pattern, Tùy chỉnh) CHỈ lên khu vực hình ảnh PNG
        ctx.globalCompositeOperation = 'source-in';
        applyShadowBackgroundToCanvas(ctx, width, height, shadowStyle, customShadowColor, shadowOpacity, shadowPattern);

        // CHẾ ĐỘ CĂN CHỈNH: Nếu bật Hiện ảnh gốc mọi lúc trong chế độ bóng, vẽ đè ảnh gốc bán trong suốt lên trên lớp bóng để quan sát
        if (showOriginalImage) {
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = Math.max(0.1, (originalImagePreviewOpacity ?? 65) / 100);
          ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
          ctx.restore();
        }

        // BƯỚC 2.5: Vẽ các Dấu Hỏi Chấm '?' lên lớp bóng đen (chỉ hiển thị trên phần bóng đen)
        if (enableQuestionMarks && questionMarks.length > 0) {
          ctx.globalCompositeOperation = 'source-over';
          drawQuestionMarksOnCanvas(ctx, questionMarks, {
            qmDefaultSize,
            qmColor,
            qmBgShape,
            qmBgColor,
            qmBgOpacity,
            qmBgScale
          });
        }

        // BƯỚC 3 & 4: Đục thủng vệt sáng Đèn Pin SẮC NÉT (chỉ khi KHÔNG ở chế độ đặt dấu hỏi ? hoặc khi đang chạy 9:16)
        if (!isPlacingQm || is916Mode) {
          // Đục thủng lớp bóng tại vị trí đèn rọi
          ctx.save();
          ctx.globalCompositeOperation = 'destination-out';
          ctx.fillStyle = '#000000';
          createBeamPath(ctx);
          ctx.fill();
          ctx.restore();

          // BƯỚC 4: Vẽ lại ảnh màu gốc CHỈ TRONG VÙNG ĐÈN RỌI (sử dụng clip để không bao giờ bị lộ ảnh ở bên ngoài)
          ctx.save();
          ctx.globalCompositeOperation = 'destination-over';
          createBeamPath(ctx);
          ctx.clip();
          ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
          ctx.restore();

          // BƯỚC 4.5: VẼ MÀU QUẦNG SÁNG ĐÈN PIN NỀN TRỰC TIẾP TRÊN CANVAS ĐỂ ĐỒNG BỘ 100% CÙNG FRAME VỚI KHUNG VIỀN
          if (enableBeamBg && beamBgColor) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-over';
            ctx.globalAlpha = Math.max(0, Math.min(1, beamOpacity / 100));
            ctx.fillStyle = beamBgColor;
            createBeamPath(ctx);
            ctx.fill();
            ctx.restore();
          }

          // BƯỚC 5: Vẽ khung viền (Border CSS hoặc Khung Ảnh PNG) đè lên phía trên của vệt sáng
          const isCustomDim = beamShape === 'custom' || useBeamDimensions;
          const effRx = isCustomDim ? (beamWidth || 160) / 2 : radius;
          const effRy = isCustomDim ? (beamHeight || 160) / 2 : radius;
          renderBeamOverlayFrame(beamShape || 'circle', effRx, effRy);
        }
      }
    }
  };

  renderCanvasRef.current = renderCanvas;

  useLayoutEffect(() => {
    renderCanvas();
  }, [cursorPos, radius, spotlightType, beamShape, useBeamDimensions, beamWidth, beamHeight, beamAngle, coneSpread, beamStartWidth, imageSrc, is916Mode, scale, offsetX, offsetY, beamBgColor, enableBeamBg, beamOpacity, enableQuestionMarks, questionMarks, qmColor, qmDefaultSize, qmBgShape, qmBgColor, qmBgOpacity, qmBgScale, isPlacingQm, shadowStyle, shadowPattern, customShadowColor, shadowOpacity, enableBluePanel, bluePanel, gameMode, coverColor, coverOpacity, coverShape, useCoverDimensions, coverWidth, coverHeight, coverBlendMode, coverOverlayImg, coverOverlayScale, coverOverlayScaleX, coverOverlayScaleY, coverOverlayUseCustomDim, coverOverlayKeepAspect, coverOverlayOffsetX, coverOverlayOffsetY, beamBorderMode, beamBorderWidth, beamBorderColor, beamBorderStyle, beamBorderScale, beamBorderOffsetX, beamBorderOffsetY, beamFrameImg, beamFrameScale, useBeamFrameDimensions, beamFrameWidth, beamFrameHeight, beamFrameOffsetX, beamFrameOffsetY, beamFrameOpacity, beamFrameRotation, showOriginalImage, originalImagePreviewOpacity]);

  // Xác định xem chế độ ảnh phủ có đang được sử dụng hay không
  const isCoverImageMode = (gameMode === 'cover' && coverBlendMode === 'image') || (gameMode === 'reveal' && shadowStyle === 'image');

  // Xử lý nạp ảnh nhân vật từ file (cả chọn qua input và kéo thả)
  const processCharacterFile = async (file) => {
    if (!file) return;
    setQuestionMarksWithHistory([]);
    setIsPlacingQm(false);
    // Khi tải ảnh nhân vật mới, đồng bộ lại ảnh phủ (nếu có) để khớp chuẩn xác 100%
    setCoverOverlayScale(100);
    setCoverOverlayScaleX(100);
    setCoverOverlayScaleY(100);
    setCoverOverlayOffsetX(0);
    setCoverOverlayOffsetY(0);
    // Lưu ảnh vào bộ nhớ local (IndexedDB + localStorage cache)
    const dataUrl = await saveFlashlightImage(file);
    setImageSrc(dataUrl);
    // Đặt lại 2 ảnh lựa chọn phía trên về ảnh mới tải lên (xóa ảnh riêng của phiên trước)
    setChoices([null, null]);
    await Promise.all(FLASHLIGHT_CHOICE_KEYS.map((key) => removeLocalImage(key)));
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processCharacterFile(file);
      e.target.value = '';
    }
  };

  // Xử lý nạp ảnh phủ lên từ file (cả chọn qua input và kéo thả)
  const processCoverOverlayFile = async (file) => {
    if (!file) return;
    await saveLocalImage('flashlight_cover_overlay', file);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setCoverOverlayImg(img);
      // Mặc định vị trí và kích thước khi tải lên sẽ khớp chuẩn xác 100% với ảnh gốc nhân vật
      setCoverOverlayScale(100);
      setCoverOverlayScaleX(100);
      setCoverOverlayScaleY(100);
      setCoverOverlayOffsetX(0);
      setCoverOverlayOffsetY(0);
    };
    img.src = url;
  };

  const handleCoverOverlayUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processCoverOverlayFile(file);
      e.target.value = '';
    }
  };

  const handleCoverOverlayClear = async () => {
    try { await removeLocalImage('flashlight_cover_overlay'); } catch { }
    setCoverOverlayImg(null);
    setCoverOverlayScale(100);
    setCoverOverlayScaleX(100);
    setCoverOverlayScaleY(100);
    setCoverOverlayOffsetX(0);
    setCoverOverlayOffsetY(0);
  };



  return (
    <div className={`flex flex-col-reverse md:flex-row w-full max-w-full bg-slate-900 relative h-full overflow-hidden`}>
      {/* TRẠNG THÁI 2: GIỮ NGUYÊN SIDEBAR (Nút Khởi Chạy dùng để bật Trạng Thái 1: Ẩn Hết) */}
      {!is916Mode && (
        <div className="w-full md:w-[320px] lg:w-[360px] h-[44dvh] md:h-full bg-slate-800 p-3.5 sm:p-4 pb-24 border-t md:border-t-0 md:border-r border-slate-700 flex flex-col gap-3.5 overflow-y-auto custom-scrollbar shrink-0">
          <h2 className="text-lg font-bold text-sky-400 flex items-center gap-2">
            🔦 CÀI ĐẶT SOI ĐÈN PIN (PNG)
          </h2>

          {/* CHỌN CHẾ ĐỘ HOẠT ĐỘNG: SOI ĐÈN SÁNG vs PHỦ MÀU CHE ẢNH */}
          <div className="flex flex-col gap-2 p-2.5 bg-slate-900/90 rounded-2xl border-2 border-sky-500/30 shadow-lg shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-pulse"></span>
                CHẾ ĐỘ TRÒ CHƠI:
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${gameMode === 'cover'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-400/50'
                  : 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
                }`}>
                {gameMode === 'cover' ? 'Phủ Màu' : 'Soi Đèn'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setGameMode('reveal');
                  if (activeSection === 'coverSettings') {
                    setActiveSection('flashlight');
                  }
                }}
                className={`py-2.5 px-2 rounded-xl border-2 text-xs font-bold flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer shadow-sm ${gameMode === 'reveal'
                    ? 'bg-gradient-to-b from-sky-500/30 to-sky-600/20 border-sky-400 text-sky-200 ring-2 ring-sky-400/40 shadow-sky-500/20'
                    : 'bg-slate-800/90 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500 hover:bg-slate-750'
                  }`}
              >
                <span className="text-lg">🔦</span>
                <span className="leading-tight font-extrabold text-[12px]">Soi Đèn Sáng</span>
                <span className="text-[9px] font-normal opacity-80">Bóng đen → Soi sáng</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGameMode('cover');
                  if (activeSection === 'flashlight' || activeSection === 'shadowStyle') {
                    setActiveSection('coverSettings');
                  }
                }}
                className={`py-2.5 px-2 rounded-xl border-2 text-xs font-bold flex flex-col items-center justify-center gap-1 text-center transition-all cursor-pointer shadow-sm ${gameMode === 'cover'
                    ? 'bg-gradient-to-b from-purple-500/30 to-purple-600/20 border-purple-400 text-purple-200 ring-2 ring-purple-400/40 shadow-purple-500/20'
                    : 'bg-slate-800/90 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500 hover:bg-slate-750'
                  }`}
              >
                <span className="text-lg">🎨</span>
                <span className="leading-tight font-extrabold text-[12px]">Phủ Màu Che Ảnh</span>
                <span className="text-[9px] font-normal opacity-80">Ảnh rõ → Rọi để che</span>
              </button>
            </div>
          </div>

          {/* Nút Khôi phục mặc định (Nền đen vân dọc & Nền xanh sau nhân vật) */}
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="p-2.5 bg-sky-950/70 hover:bg-sky-900/80 text-sky-200 hover:text-white border border-sky-500/40 hover:border-sky-400/60 font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-98 shrink-0"
            title="Đặt nền sân khấu về Nền đen vân dọc, bật Nền xanh sau nhân vật và khôi phục vị trí ảnh nhân vật & emoji mặc định"
          >
            <RefreshCw size={15} className="text-sky-400" /> Khôi phục mặc định
          </button>

          {/* THANH TAB ĐIỀU HƯỚNG PHÂN CẤP (SEGMENTED TABS) */}
          <div className="shrink-0">
            {gameMode === 'reveal' ? (
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-950/80 rounded-xl border border-slate-700/80">
                <button
                  type="button"
                  onClick={() => setActiveSection('flashlight')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${activeSection === 'flashlight' || (!activeSection && gameMode === 'reveal')
                      ? 'bg-sky-500/25 border border-sky-400 text-sky-200 shadow-sm ring-1 ring-sky-400/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  title="Cài đặt vệt sáng đèn pin, quầng sáng và khung kính lúp/khung ngang"
                >
                  <span className="text-base">🔦</span>
                  <span className="text-[10px] leading-tight truncate">Đèn & Khung</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('character')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${activeSection === 'character'
                      ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200 shadow-sm ring-1 ring-emerald-400/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  title="Tải ảnh nhân vật PNG, căn vừa khít 100% và so khớp"
                >
                  <span className="text-base">👤</span>
                  <span className="text-[10px] leading-tight truncate">Nhân Vật</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('shadowStyle')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${activeSection === 'shadowStyle'
                      ? 'bg-purple-500/25 border border-purple-400 text-purple-200 shadow-sm ring-1 ring-purple-400/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  title="Cài đặt bóng đen, màu sắc, họa tiết hoặc dùng ảnh phủ"
                >
                  <span className="text-base">🎭</span>
                  <span className="text-[10px] leading-tight truncate">Nền & Phủ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('extras')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${activeSection === 'extras' || activeSection === 'pointer' || activeSection === 'questionMarks'
                      ? 'bg-amber-500/25 border border-amber-400 text-amber-200 shadow-sm ring-1 ring-amber-400/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  title="Con trỏ bàn tay / emoji và dấu hỏi chấm (?)"
                >
                  <span className="text-base">✨</span>
                  <span className="text-[10px] leading-tight truncate">Phụ Trợ</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950/80 rounded-xl border border-slate-700/80">
                <button
                  type="button"
                  onClick={() => setActiveSection('coverSettings')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${activeSection === 'coverSettings' || (!activeSection && gameMode === 'cover')
                      ? 'bg-purple-500/25 border border-purple-400 text-purple-200 shadow-sm ring-1 ring-purple-400/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  title="Cài đặt hình khối, màu sắc và hiệu ứng lớp phủ che ảnh"
                >
                  <span className="text-base">🎨</span>
                  <span className="text-[10px] leading-tight truncate">Lớp Phủ Che</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('character')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${activeSection === 'character'
                      ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200 shadow-sm ring-1 ring-emerald-400/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  title="Tải ảnh nhân vật PNG, căn vừa khít 100% và so khớp"
                >
                  <span className="text-base">👤</span>
                  <span className="text-[10px] leading-tight truncate">Nhân Vật</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('extras')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${activeSection === 'extras' || activeSection === 'pointer' || activeSection === 'questionMarks'
                      ? 'bg-amber-500/25 border border-amber-400 text-amber-200 shadow-sm ring-1 ring-amber-400/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-850'
                    }`}
                  title="Con trỏ bàn tay / emoji và dấu hỏi chấm (?)"
                >
                  <span className="text-base">✨</span>
                  <span className="text-[10px] leading-tight truncate">Phụ Trợ</span>
                </button>
              </div>
            )}
          </div>

          {/* TAB: NHÂN VẬT & KHUNG HÌNH */}
          {activeSection === 'character' && (
            <div className="bg-slate-900/60 rounded-xl border border-emerald-500/30 p-3.5 flex flex-col gap-4 shadow-sm shrink-0">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-base">👤</span>
                  <span className="text-xs font-bold text-emerald-300">Cài Đặt Nhân Vật Gốc</span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">
                  {scale}% • X:{offsetX} • Y:{offsetY}
                </span>
              </div>
              {/* Upload 1 PNG Image with Drag & Drop */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-300 font-bold flex items-center gap-1.5">
                    <span>👤</span> Tải Ảnh Nhân Vật (PNG):
                  </label>
                  <span className="text-[10px] text-emerald-400 font-medium">Hỗ trợ kéo thả</span>
                </div>
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingChar(true);
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingChar(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingChar(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingChar(false);
                    const file = e.dataTransfer?.files?.[0];
                    if (file && file.type.startsWith('image/')) {
                      processCharacterFile(file);
                    }
                  }}
                  className={`group relative flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl cursor-pointer border-2 border-dashed transition-all duration-200 select-none ${isDraggingChar
                      ? 'border-emerald-400 bg-emerald-500/25 ring-4 ring-emerald-400/40 scale-[1.02] shadow-lg shadow-emerald-500/30'
                      : 'border-slate-600 hover:border-emerald-400/70 bg-slate-800/90 hover:bg-slate-750 text-slate-200 shadow-sm'
                    }`}
                >
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />

                  {isDraggingChar ? (
                    <div className="flex flex-col items-center gap-1 py-1 text-emerald-300 animate-pulse">
                      <Upload size={22} className="text-emerald-400 animate-bounce" />
                      <span className="text-xs font-bold">✨ Thả ảnh vào đây để nạp Nhân Vật!</span>
                      <span className="text-[10px] text-emerald-400/80">Tự động căn vừa khít 100% chuẩn</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 w-full">
                      {imageSrc ? (
                        <div className="w-10 h-10 rounded-lg bg-slate-950/80 border border-slate-700 p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                          <img src={imageSrc} alt="Character" className="w-full h-full object-contain" />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-700/60 border border-slate-600 flex items-center justify-center shrink-0">
                          <Upload size={18} className="text-emerald-400" />
                        </div>
                      )}
                      <div className="flex flex-col flex-1 min-w-0">
                        <span className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors flex items-center gap-1.5 truncate">
                          <Upload size={13} className="text-emerald-400 shrink-0" />
                          {imageSrc ? 'Đổi Ảnh Nhân Vật Mới' : 'Tải Ảnh Nhân Vật (.PNG)'}
                        </span>
                        <span className="text-[10px] text-slate-400 group-hover:text-slate-300 truncate">
                          Kéo thả ảnh vào đây hoặc bấm để chọn
                        </span>
                      </div>
                    </div>
                  )}
                </label>
              </div>

              {/* Nút Khôi Phục Vị Trí Vừa Vặn 100% */}
              <button
                type="button"
                onClick={() => {
                  setScale(100);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                className="w-full py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-lg text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                title="Tự động thu phóng vừa khít 100% toàn bộ nhân vật (đầu, chân, đuôi) không bị cắt"
              >
                🎯 Căn Vừa Khít Toàn Bộ (100% Chuẩn)
              </button>

              {/* Nút kéo di chuyển & phóng to/thu nhỏ trực tiếp trên sân khấu */}
              <button
                type="button"
                onClick={() => setLayoutEditMode((m) => (m === 'character' ? null : 'character'))}
                className={`w-full py-2 px-3 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  activeLayoutEdit === 'character'
                    ? 'bg-sky-500 text-slate-950 border-sky-300 shadow-lg ring-2 ring-sky-400/50'
                    : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border-sky-500/40'
                }`}
                title="Kéo trực tiếp trên sân khấu để di chuyển ảnh nhân vật, kéo góc dưới phải để phóng to/thu nhỏ"
              >
                {activeLayoutEdit === 'character'
                  ? '✓ Đang chỉnh ảnh trên sân khấu (Bấm để Xong)'
                  : '✋ Kéo di chuyển & phóng to/thu nhỏ trên sân khấu'}
              </button>

              {/* NÚT BẬT / TẮT HIỆN ẢNH GỐC ĐỂ CĂN CHỈNH */}
              <div className="flex flex-col gap-1.5 p-2.5 bg-slate-950/70 rounded-xl border border-amber-500/30 shadow-sm">
                <button
                  type="button"
                  onClick={() => setShowOriginalImage(!showOriginalImage)}
                  className={`w-full py-2 px-3 rounded-lg border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer shadow-sm ${showOriginalImage
                      ? 'bg-amber-500/25 text-amber-300 border-amber-400 ring-2 ring-amber-400/40 shadow-amber-500/20'
                      : 'bg-slate-800 text-slate-300 border-slate-600 hover:text-white hover:bg-slate-700'
                    }`}
                >
                  {showOriginalImage ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>{showOriginalImage ? '👁️ Đang Hiện Ảnh Gốc (Bấm để Ẩn)' : '👁️ Hiện Ảnh Gốc Mọi Lúc (Để So Khớp)'}</span>
                </button>

                {showOriginalImage && (
                  <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Độ Rõ Ảnh Gốc Khi So Khớp:</span>
                      <NumberInput
                        value={originalImagePreviewOpacity}
                        onChange={setOriginalImagePreviewOpacity}
                        min={20}
                        max={100}
                        step={5}
                        suffix="%"
                        className="w-14"
                      />
                    </div>
                    <input
                      type="range"
                      min="20"
                      max="100"
                      value={originalImagePreviewOpacity}
                      onChange={(e) => setOriginalImagePreviewOpacity(Number(e.target.value))}
                      className="accent-amber-400 cursor-pointer h-1.5"
                    />
                    <div className="flex justify-between text-[9px] text-slate-400">
                      <span>20% (Mờ)</span><span>65% (Chuẩn)</span><span>100% (Rõ nét)</span>
                    </div>
                    <span className="text-[9px] text-amber-400/90 text-center font-medium bg-amber-500/10 p-1 rounded border border-amber-500/20">
                      💡 Ảnh gốc đang hiện xuyên suốt để bạn dễ so khớp viền với lớp phủ. Tắt nút này khi chơi.
                    </span>
                  </div>
                )}
              </div>

              {/* Scale (Phóng to / Thu nhỏ không giới hạn) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-400 font-medium">Phóng To / Thu Nhỏ (Tự Do):</label>
                  <div className="flex items-center gap-1">
                    <NumberInput
                      min={10}
                      max={500}
                      value={scale}
                      onChange={(val) => setScale(val)}
                      className="w-14 px-1.5 py-0.5 bg-slate-700 text-white rounded text-xs text-right border border-slate-600 focus:outline-none focus:border-sky-400 font-mono"
                    />
                    <span className="text-xs text-slate-400">%</span>
                  </div>
                </div>
                <input
                  type="range"
                  min="30"
                  max="250"
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="accent-sky-400 cursor-pointer h-1.5"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>30% (Thu nhỏ)</span>
                  <span className="text-emerald-400 font-semibold">100% (Vừa vặn)</span>
                  <span>250% (Phóng cực đại)</span>
                </div>
              </div>

              {/* Offset Y: Dịch chuyển Đầu ◄► Chân */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-400 font-medium">
                    Dịch Chuyển [Đầu ◄► Chân]:
                  </label>
                  <div className="flex items-center gap-1">
                    <NumberInput
                      min={-500}
                      max={500}
                      value={offsetY}
                      onChange={(val) => setOffsetY(val)}
                      className="w-14 px-1.5 py-0.5 bg-slate-700 text-white rounded text-xs text-right border border-slate-600 focus:outline-none focus:border-sky-400 font-mono"
                    />
                    <span className="text-xs text-slate-400">px</span>
                  </div>
                </div>
                <input
                  type="range"
                  min="-400"
                  max="400"
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="accent-sky-400 cursor-pointer h-1.5"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>◄ Về phía Đầu</span>
                  <span>0 (Giữa)</span>
                  <span>Về phía Chân ►</span>
                </div>
              </div>

              {/* Offset X: Dịch chuyển Lên ▲▼ Xuống */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-400 font-medium">
                    Dịch Chuyển [Lên ▲▼ Xuống]:
                  </label>
                  <div className="flex items-center gap-1">
                    <NumberInput
                      min={-400}
                      max={400}
                      value={offsetX}
                      onChange={(val) => setOffsetX(val)}
                      className="w-14 px-1.5 py-0.5 bg-slate-700 text-white rounded text-xs text-right border border-slate-600 focus:outline-none focus:border-sky-400 font-mono"
                    />
                    <span className="text-xs text-slate-400">px</span>
                  </div>
                </div>
                <input
                  type="range"
                  min="-300"
                  max="300"
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="accent-sky-400 cursor-pointer h-1.5"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>▲ Dịch Lên</span>
                  <span>0 (Giữa)</span>
                  <span>Dịch Xuống ▼</span>
                </div>
              </div>

              {/* TÙY CHỈNH HAI ẢNH & EMOJI PHÍA TRÊN (GIỐNG TÁCH QUE) */}
              <div className="pt-3 border-t border-slate-800 flex flex-col gap-2.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    className="accent-sky-500"
                    checked={showChoices}
                    onChange={(e) => {
                      setShowChoices(e.target.checked);
                      if (!e.target.checked && (activeLayoutEdit === 'choices' || activeLayoutEdit === 'choices_all')) {
                        setLayoutEditMode(null);
                      }
                    }}
                  />
                  Hiện hai ảnh và emoji phía trên
                </label>

                {showChoices && (
                  <details
                    open
                    onToggle={(e) => {
                      if (!e.currentTarget.open && (activeLayoutEdit === 'choices' || activeLayoutEdit === 'choices_all')) {
                        setLayoutEditMode(null);
                      }
                    }}
                  >
                    <summary className="cursor-pointer text-sky-300 font-semibold">
                      Chỉnh ảnh và emoji phía trên
                    </summary>
                    <div className="grid gap-3 mt-2.5 rounded-xl bg-slate-950/60 border border-slate-800 p-2.5">
                      <div className="grid grid-cols-2 gap-1">
                        {FLASHLIGHT_TOP_ITEMS.map((item, i) => (
                          <button
                            key={item.name}
                            type="button"
                            aria-pressed={selectedTopIndex === i}
                            onClick={() => setSelectedTopIndex(i)}
                            className="py-2 px-1.5 cursor-pointer rounded-lg bg-slate-800 aria-pressed:bg-sky-600 text-white text-[11px] font-semibold truncate"
                          >
                            {topItems[i]?.icon || item.icon} {item.name}
                            {!topItems[i]?.visible && ' (ẩn)'}
                          </button>
                        ))}
                      </div>

                      <div className="flex justify-between items-center text-[11px]">
                        <label className="flex gap-2 items-center cursor-pointer text-slate-200">
                          <input
                            type="checkbox"
                            className="accent-sky-500"
                            checked={activeTopItem.visible}
                            onChange={(e) => {
                              updateTopItem(selectedTopIndex, { visible: e.target.checked });
                              if (activeLayoutEdit === 'choices' || activeLayoutEdit === 'choices_all') {
                                setLayoutEditMode(null);
                              }
                            }}
                          />
                          Hiện {FLASHLIGHT_TOP_ITEMS[selectedTopIndex].name.toLowerCase()}
                        </label>
                        <button
                          type="button"
                          className="hidden text-sky-300 hover:underline cursor-pointer"
                          title={
                            selectedTopIndex < FLASHLIGHT_CHOICE_KEYS.length
                              ? 'Dùng lại ảnh nhân vật và đặt lại vị trí, kích thước'
                              : 'Đặt lại vị trí và kích thước'
                          }
                          onClick={() => resetTopItem(selectedTopIndex)}
                        >
                          Đặt lại
                        </button>
                      </div>

                      {FLASHLIGHT_CHOICE_KEYS.map(
                        (key, i) =>
                          i === selectedTopIndex && (
                            <div
                              key={key}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDragChoiceZone(`choice_${i}`);
                              }}
                              onDragLeave={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget)) setDragChoiceZone(null);
                              }}
                              onDrop={async (e) => {
                                e.preventDefault();
                                setDragChoiceZone(null);
                                const file = e.dataTransfer?.files?.[0];
                                if (file && file.type.startsWith('image/')) {
                                  const url = await saveLocalImage(key, file);
                                  setChoices((prev) => prev.map((v, j) => (i === j ? url : v)));
                                }
                              }}
                              className={`flex gap-2 items-center p-1.5 rounded-xl border transition-colors ${
                                dragChoiceZone === `choice_${i}`
                                  ? 'bg-sky-500/20 border-sky-400 border-dashed'
                                  : 'border-slate-800 bg-slate-900/50'
                              }`}
                            >
                              <img
                                className="w-10 h-10 object-contain rounded bg-slate-950"
                                alt=""
                                src={choices[i] || imageSrc}
                              />
                              <label className="cursor-pointer px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-[11px] font-semibold text-white">
                                {i ? 'Thay ảnh phải' : 'Thay ảnh trái'}
                                <input
                                  type="file"
                                  className="hidden"
                                  accept="image/*"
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
                                <button
                                  type="button"
                                  onClick={() => restoreChoiceToCharacter(i)}
                                  className="text-[11px] text-emerald-300 hover:underline cursor-pointer"
                                >
                                  Dùng ảnh gốc
                                </button>
                              )}
                            </div>
                          )
                      )}

                      {selectedTopIndex >= 2 && activeTopItem.visible && (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-300">Chọn emoji trái tim:</span>
                            <input
                              type="text"
                              value={activeTopItem.icon || FLASHLIGHT_TOP_ITEMS[selectedTopIndex].icon || ''}
                              onChange={(e) => updateTopItem(selectedTopIndex, { icon: e.target.value })}
                              placeholder="Emoji..."
                              className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-0.5 text-center text-sm text-white focus:outline-none focus:border-sky-400"
                            />
                          </div>
                          <div className="grid grid-cols-6 gap-1">
                            {FLASHLIGHT_HEART_EMOJIS.map((em) => {
                              const currentIcon =
                                activeTopItem.icon || FLASHLIGHT_TOP_ITEMS[selectedTopIndex].icon;
                              return (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => updateTopItem(selectedTopIndex, { icon: em })}
                                  className={`py-1 rounded-lg border text-base flex items-center justify-center cursor-pointer transition-all ${
                                    currentIcon === em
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

                      {activeTopItem.visible && (
                        <>
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-300">
                              <span>Cỡ</span>
                              <span className="font-mono text-sky-300">{Math.round(activeTopItem.size)}%</span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={300}
                              value={activeTopItem.size}
                              onChange={(e) => updateTopItem(selectedTopIndex, { size: Number(e.target.value) })}
                              className="accent-sky-400 cursor-pointer h-1.5"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between text-[11px] text-slate-300">
                                <span>Tâm X</span>
                                <span className="font-mono text-amber-300">{Math.round(activeTopItem.x)}</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={540}
                                value={activeTopItem.x}
                                onChange={(e) => updateTopItem(selectedTopIndex, { x: Number(e.target.value) })}
                                className="accent-amber-400 cursor-pointer h-1.5"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between text-[11px] text-slate-300">
                                <span>Tâm Y</span>
                                <span className="font-mono text-amber-300">{Math.round(activeTopItem.y)}</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={960}
                                value={activeTopItem.y}
                                onChange={(e) => updateTopItem(selectedTopIndex, { y: Number(e.target.value) })}
                                className="accent-amber-400 cursor-pointer h-1.5"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              className={`rounded-lg py-2 px-2 font-semibold cursor-pointer text-xs ${
                                activeLayoutEdit === 'choices'
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'bg-sky-600 text-white'
                              }`}
                              onClick={() =>
                                setLayoutEditMode((m) => (m === 'choices' ? null : 'choices'))
                              }
                            >
                              {activeLayoutEdit === 'choices' ? 'Xong' : 'Kéo từng mục'}
                            </button>
                            <button
                              type="button"
                              className={`rounded-lg py-2 px-2 font-semibold cursor-pointer text-xs ${
                                activeLayoutEdit === 'choices_all'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-emerald-600 text-white'
                              }`}
                              onClick={() =>
                                setLayoutEditMode((m) => (m === 'choices_all' ? null : 'choices_all'))
                              }
                            >
                              {activeLayoutEdit === 'choices_all' ? 'Xong' : 'Kéo cả cụm'}
                            </button>
                          </div>
                        </>
                      )}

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
                  </details>
                )}
              </div>
            </div>
          )}

          {/* TAB: VỆT SÁNG & KHUNG ĐÈN (REVEAL MODE) */}
          {gameMode === 'reveal' && (activeSection === 'flashlight' || (!activeSection && gameMode === 'reveal')) && (
            <div className="bg-slate-900/60 rounded-xl border border-sky-500/30 p-3.5 flex flex-col gap-4 shadow-sm shrink-0">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-base">🔦</span>
                  <span className="text-xs font-bold text-sky-300">Vệt Sáng & Khung Đèn</span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">
                  {(beamShape === 'custom' || useBeamDimensions) ? `${beamWidth}×${beamHeight}px` : `${radius}px`} • {spotlightType === 'circle' ? (SPOTLIGHT_SHAPES.find(s => s.id === beamShape)?.name || 'Tròn') : 'Nón'}
                </span>
              </div>
              {/* === KHỐI QUẢN LÝ MẪU CẤU HÌNH VỆT SÁNG & ĐÈN PIN (PRESETS) === */}
              <div className="flex flex-col gap-2.5 p-3 rounded-2xl bg-slate-950/40 border border-slate-800/80 shadow-xs backdrop-blur-xs">
                {/* Header: Tiêu đề gọn gàng & Nút lưu mẫu sang trọng */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
                      <Bookmark size={13} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-100 tracking-wide">Mẫu Vệt Sáng</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-800 text-sky-300 border border-slate-700/80 font-semibold">
                        {beamPresets.length}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingPreset(!isAddingPreset);
                      setNewPresetName('');
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs ${isAddingPreset
                        ? 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                        : 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white shadow-sky-500/20'
                      }`}
                    title="Lưu các thông số vệt sáng & đèn pin hiện tại thành mẫu mới"
                  >
                    {isAddingPreset ? <X size={12} /> : <Plus size={12} strokeWidth={2.5} />}
                    <span>{isAddingPreset ? 'Đóng' : 'Lưu Mẫu'}</span>
                  </button>
                </div>

                {/* Banner thông báo kết quả (Feedback toast) */}
                {presetFeedbackMsg && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs flex items-center justify-between shadow-xs">
                    <span className="font-medium text-[11px] truncate">{presetFeedbackMsg}</span>
                    <button type="button" onClick={() => setPresetFeedbackMsg('')} className="text-emerald-400 hover:text-white cursor-pointer ml-1 shrink-0">
                      <X size={12} />
                    </button>
                  </div>
                )}

                {/* Form thêm mới mục lưu */}
                {isAddingPreset && (
                  <form onSubmit={handleAddBeamPreset} className="p-2.5 rounded-xl bg-slate-900 border border-sky-500/40 flex flex-col gap-2 shadow-inner">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-200">Đặt tên mẫu mới:</span>
                      <span className="text-[10px] text-slate-400 italic">(Lưu cài đặt hiện tại)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        placeholder="VD: Kính lúp đỏ to, Khung banner..."
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 bg-slate-800/90 border border-slate-700 focus:border-sky-400 rounded-lg text-xs text-white placeholder-slate-500 outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-sm shrink-0"
                      >
                        <Save size={12} />
                        <span>Lưu</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAddingPreset(false)}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </form>
                )}

                {/* Danh sách các mục cài đặt đã lưu (Interactive Studio Tiles) */}
                <div
                  className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1"
                  style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(100, 116, 139, 0.4) transparent' }}
                >
                  {beamPresets.map((preset) => {
                    const isSelected = selectedPresetId === preset.id;
                    const isEditing = editingPresetId === preset.id;
                    const cfg = preset.config || {};
                    const isCone = cfg.spotlightType === 'cone';
                    const isCustomDim = cfg.beamShape === 'custom' || cfg.useBeamDimensions;

                    // Xác định icon và nhãn phân loại trực quan
                    let previewIcon = '🔦';
                    let frameLabel = 'Không viền';
                    if (cfg.beamBorderMode === 'image') {
                      if (cfg.selectedBeamFrameCategory === 'khung-ngang') {
                        previewIcon = '🖼️';
                        frameLabel = 'Khung Ngang';
                      } else {
                        previewIcon = '🔍';
                        frameLabel = 'Kính Lúp';
                      }
                    } else if (cfg.beamBorderMode === 'custom') {
                      previewIcon = '✨';
                      frameLabel = 'Viền Glow';
                    } else if (cfg.beamShape === 'heart') previewIcon = '💖';
                    else if (cfg.beamShape === 'star') previewIcon = '⭐';
                    else if (cfg.beamShape === 'cloud') previewIcon = '☁️';
                    else if (cfg.beamShape === 'square') previewIcon = '⬛';

                    const dimLabel = isCone
                      ? 'Kiểu nón'
                      : (isCustomDim ? `${cfg.beamWidth}×${cfg.beamHeight}px` : `${cfg.radius}px`);

                    return (
                      <div
                        key={preset.id}
                        onClick={() => {
                          if (!isEditing) handleApplyBeamPreset(preset);
                        }}
                        className={`group relative flex items-center gap-2.5 p-2 rounded-xl transition-all cursor-pointer ${isSelected
                            ? 'bg-gradient-to-r from-sky-950/60 via-slate-900/90 to-slate-900/80 border border-sky-400/80 shadow-md shadow-sky-950/40 ring-1 ring-sky-400/30'
                            : 'bg-slate-900/40 hover:bg-slate-800/60 border border-slate-800/80 hover:border-slate-700/90'
                          }`}
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-1.5 w-full py-0.5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              autoFocus
                              value={editingPresetName}
                              onChange={(e) => setEditingPresetName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveRename(preset.id);
                                if (e.key === 'Escape') setEditingPresetId(null);
                              }}
                              className="flex-1 px-2.5 py-1 bg-slate-800 border border-sky-400 rounded-lg text-xs text-white outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRename(preset.id)}
                              className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-xs"
                              title="Lưu tên"
                            >
                              <Check size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPresetId(null)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              title="Hủy"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ) : (
                          <>
                            {/* Visual Thumbnail Preview */}
                            <div className="relative w-8 h-8 rounded-lg bg-slate-950/90 border border-slate-800 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                              {/* Quầng sáng ambient preview */}
                              {cfg.enableBeamBg && (
                                <div
                                  className="absolute inset-1 rounded-full opacity-70 blur-[3px]"
                                  style={{ backgroundColor: cfg.beamBgColor || '#fef08a' }}
                                />
                              )}
                              <span className="relative text-xs select-none z-10">{previewIcon}</span>
                              {isSelected && (
                                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-sky-500 rounded-full flex items-center justify-center text-white shadow-xs z-20">
                                  <Check size={8} strokeWidth={3} />
                                </div>
                              )}
                            </div>

                            {/* Thông tin mẫu: Tên rộng rãi + Thông số tinh tế */}
                            <div className="flex-1 min-w-0 flex flex-col justify-center">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-xs font-semibold truncate transition-colors ${isSelected ? 'text-sky-300 font-bold' : 'text-slate-200 group-hover:text-white'
                                  }`}>
                                  {preset.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5 truncate select-none">
                                <span className="font-mono text-slate-300">{dimLabel}</span>
                                <span className="text-slate-600">•</span>
                                <span>{frameLabel}</span>
                                {cfg.enableBeamBg && (
                                  <>
                                    <span className="text-slate-600">•</span>
                                    <span className="flex items-center gap-1">
                                      <span
                                        className="w-1.5 h-1.5 rounded-full inline-block border border-white/30"
                                        style={{ backgroundColor: cfg.beamBgColor || '#fef08a' }}
                                      />
                                      Quầng sáng
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Nhóm nút hành động bên phải */}
                            <div
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {/* Trạng thái hiển thị */}
                              {isSelected ? (
                                <span className="text-[9px] font-bold text-sky-400 bg-sky-500/15 border border-sky-400/30 px-1.5 py-0.5 rounded-md mr-0.5 uppercase tracking-wider group-hover:hidden">
                                  Đang dùng
                                </span>
                              ) : (
                                <span className="text-[10px] font-medium text-slate-500 group-hover:text-sky-300 group-hover:hidden pr-1 transition-colors">
                                  Áp dụng
                                </span>
                              )}

                              {/* Cụm 3 nút phụ (Ghi đè, Đổi tên, Xóa) */}
                              <div className={`items-center gap-0.5 ${isSelected ? 'flex' : 'hidden group-hover:flex'}`}>
                                {/* Nút Lưu Đè */}
                                <button
                                  type="button"
                                  onClick={() => handleOverwriteBeamPreset(preset.id)}
                                  className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-amber-300 hover:bg-amber-500/20 transition-all cursor-pointer"
                                  title={`Lưu đè cấu hình hiện tại vào "${preset.name}"`}
                                >
                                  <RefreshCw size={11} />
                                </button>

                                {/* Nút Đổi Tên */}
                                <button
                                  type="button"
                                  onClick={() => handleStartRename(preset)}
                                  className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-sky-300 hover:bg-sky-500/20 transition-all cursor-pointer"
                                  title="Sửa tên mẫu"
                                >
                                  <Pencil size={11} />
                                </button>

                                {/* Nút Xóa */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBeamPreset(preset.id, preset.name)}
                                  className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 transition-all cursor-pointer"
                                  title="Xóa mẫu này"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                  {beamPresets.length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-500 italic rounded-lg bg-slate-900/40 border border-dashed border-slate-800">
                      Chưa có mẫu nào. Bấm "+ Lưu Mẫu" để lưu cài đặt hiện tại.
                    </div>
                  )}
                </div>
              </div>

              {/* 📌 CHECKBOX CỐ ĐỊNH CON TRỎ / ĐÈN PIN VÀO TÂM */}
              <label className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all ${lockPointerToCenter
                  ? 'bg-amber-500/15 border-amber-500/60 text-amber-200 shadow-sm ring-1 ring-amber-500/30'
                  : 'bg-slate-950/60 border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
                }`}>
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={lockPointerToCenter}
                    onChange={(e) => setLockPointerToCenter(e.target.checked)}
                    className="accent-amber-400 cursor-pointer w-4 h-4 rounded"
                  />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-amber-300">
                      <span>📌</span> Cố định đèn pin vào tâm
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Khóa đèn ở giữa sân khấu để dễ kéo thanh trượt căn chỉnh
                    </span>
                  </div>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono ${lockPointerToCenter ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-400'
                  }`}>
                  {lockPointerToCenter ? 'Khóa Tâm' : 'Tự do'}
                </span>
              </label>

              {/* 📱 ĐỘ LỆCH VỆT SÁNG KHI CHẠM (MOBILE / IPAD) */}
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-700/80 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-sky-300 flex items-center gap-1.5">
                    <span>📱</span> Lệch Vệt Sáng Khi Chạm:
                  </span>
                  <button
                    type="button"
                    onClick={() => { setTouchOffsetX(0); setTouchOffsetY(-120); }}
                    className="text-[10px] text-sky-400 hover:text-sky-200 underline cursor-pointer"
                  >
                    Mặc định (Trên 120px)
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span>Lệch Ngang (X):</span>
                      <NumberInput
                        value={touchOffsetX}
                        onChange={setTouchOffsetX}
                        min={-300}
                        max={300}
                        step={5}
                        suffix="px"
                        className="w-16"
                      />
                    </div>
                    <input
                      type="range"
                      min="-300"
                      max="300"
                      step="5"
                      value={touchOffsetX}
                      onChange={(e) => setTouchOffsetX(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span>Lệch Dọc (Y):</span>
                      <NumberInput
                        value={touchOffsetY}
                        onChange={setTouchOffsetY}
                        min={-300}
                        max={300}
                        step={5}
                        suffix="px"
                        className="w-16"
                      />
                    </div>
                    <input
                      type="range"
                      min="-300"
                      max="300"
                      step="5"
                      value={touchOffsetY}
                      onChange={(e) => setTouchOffsetY(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>
                </div>
                <span className="text-[10px] text-slate-400">
                  Vệt sáng sẽ hiện lệch ra khỏi đầu ngón tay khi chạm trên Mobile / iPad (âm = lên trên / sang trái)
                </span>
              </div>

              {/* Spotlight Type */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-slate-400 font-medium">Kiểu Chiếu Đèn Pin:</label>
                <select
                  value={spotlightType}
                  onChange={(e) => setSpotlightType(e.target.value)}
                  className="p-2 bg-slate-700/90 text-white rounded-lg border border-slate-600 focus:border-sky-400 text-xs outline-none cursor-pointer"
                >
                  <option value="circle">🔵 Vệt Sáng Chiếu Rọi (Sắc Nét)</option>
                  <option value="cone">📐 Vệt Nón Chiếu Chéo (Sắc Nét)</option>
                </select>
              </div>

              {/* Chọn Hình Dạng Vệt Sáng khi chọn Kiểu Chiếu Rọi */}
              {spotlightType === 'circle' && (
                <div className="flex flex-col gap-1.5 p-2.5 bg-slate-950/40 rounded-xl border border-sky-500/20">
                  <label className="text-xs text-sky-300 font-medium">Hình Dạng Vệt Sáng Đèn Pin:</label>
                  <div className="grid grid-cols-6 gap-1">
                    {SPOTLIGHT_SHAPES.map((shape) => (
                      <button
                        key={shape.id}
                        type="button"
                        onClick={() => {
                          setBeamShape(shape.id);
                          if (shape.id === 'custom') {
                            setUseBeamDimensions(true);
                            if (!beamWidth || !beamHeight) {
                              setBeamWidth(radius * 2 || 160);
                              setBeamHeight(radius * 2 || 160);
                            }
                          }
                        }}
                        className={`flex flex-col items-center justify-center p-1.5 rounded-lg border transition-all cursor-pointer ${beamShape === shape.id
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200 shadow-sm ring-1 ring-sky-400'
                            : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-750'
                          }`}
                        title={shape.name}
                      >
                        <span className="text-base">{shape.icon}</span>
                        <span className="text-[9px] mt-0.5 font-medium truncate w-full text-center">{shape.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* KÍCH THƯỚC VỆT SÁNG (BÁN KÍNH HOẶC TỰ SET RỘNG x CAO RIÊNG) */}
              {spotlightType === 'circle' && (
                <div className="flex flex-col gap-2.5 p-2.5 bg-slate-950/40 rounded-xl border border-sky-500/20">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-sky-300 font-semibold flex items-center gap-1.5">
                      <span>📏 Kích Thước Vệt Sáng:</span>
                    </label>
                    {/* Checkbox chuyển đổi: Kích thước đều / Rộng & Cao riêng */}
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={useBeamDimensions || beamShape === 'custom'}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          setUseBeamDimensions(enabled);
                          if (enabled) {
                            if (!beamWidth || !beamHeight) {
                              setBeamWidth(radius * 2 || 160);
                              setBeamHeight(radius * 2 || 160);
                            }
                          } else {
                            if (beamShape === 'custom') {
                              setBeamShape('square');
                            }
                          }
                        }}
                        className="accent-sky-400 cursor-pointer w-3.5 h-3.5 rounded"
                      />
                      <span className={(useBeamDimensions || beamShape === 'custom') ? 'text-sky-300 font-bold' : 'text-slate-400'}>
                        Rộng & Cao riêng
                      </span>
                    </label>
                  </div>

                  {!(useBeamDimensions || beamShape === 'custom') ? (
                    /* CHẾ ĐỘ 1: KÍCH THƯỚC ĐỒNG ĐỀU (BÁN KÍNH) */
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-400 font-medium">Bán kính (R):</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setRadius((prev) => Math.max(10, prev - 10))}
                            className="w-6 h-6 flex items-center justify-center bg-slate-750 hover:bg-slate-700 active:bg-slate-650 text-slate-200 hover:text-white rounded border border-slate-600 font-bold text-xs transition-colors cursor-pointer"
                            title="Giảm 10px"
                          >
                            -
                          </button>
                          <NumberInput
                            min={10}
                            max={500}
                            value={radius}
                            onChange={(val) => setRadius(val)}
                            className="w-14 px-1.5 py-0.5 bg-slate-700 text-white rounded text-xs text-center border border-slate-600 focus:outline-none focus:border-sky-400 font-mono font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => setRadius((prev) => Math.min(500, prev + 10))}
                            className="w-6 h-6 flex items-center justify-center bg-slate-750 hover:bg-slate-700 active:bg-slate-650 text-slate-200 hover:text-white rounded border border-slate-600 font-bold text-xs transition-colors cursor-pointer"
                            title="Tăng 10px"
                          >
                            +
                          </button>
                          <span className="text-[11px] text-slate-400 ml-0.5 font-mono">px</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min="20"
                        max="300"
                        value={radius}
                        onChange={(e) => setRadius(Number(e.target.value))}
                        className="accent-sky-400 cursor-pointer h-1.5"
                      />
                      <div className="flex items-center gap-1 pt-0.5">
                        {[
                          { label: 'Nhỏ (50)', val: 50 },
                          { label: 'Vừa (80)', val: 80 },
                          { label: 'Lớn (120)', val: 120 },
                          { label: 'Cực đại (180)', val: 180 }
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() => setRadius(preset.val)}
                            className={`flex-1 py-1 text-[10px] rounded border transition-colors cursor-pointer ${radius === preset.val
                                ? 'bg-sky-500/30 border-sky-400 text-sky-200 font-bold shadow'
                                : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-750'
                              }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    /* CHẾ ĐỘ 2: TÙY CHỌN TỰ SET CHIỀU RỘNG & CHIỀU CAO RIÊNG */
                    <div className="flex flex-col gap-2.5 pt-1">
                      {/* Chiều rộng (Width) */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span className="text-[11px] text-slate-400">Chiều Rộng (W):</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setBeamWidth((prev) => Math.max(20, prev - 10))}
                              className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                              title="Giảm 10px"
                            >
                              -
                            </button>
                            <NumberInput
                              min={20}
                              max={800}
                              value={beamWidth}
                              onChange={(val) => setBeamWidth(val)}
                              className="w-14 px-1 py-0.5 bg-slate-700 text-white rounded text-xs text-center border border-slate-600 focus:outline-none focus:border-sky-400 font-mono font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => setBeamWidth((prev) => Math.min(800, prev + 10))}
                              className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                              title="Tăng 10px"
                            >
                              +
                            </button>
                            <span className="text-[10px] text-slate-400 font-mono">px</span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min="20"
                          max="600"
                          value={beamWidth}
                          onChange={(e) => setBeamWidth(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer h-1.5"
                        />
                      </div>

                      {/* Chiều cao (Height) */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span className="text-[11px] text-slate-400">Chiều Cao (H):</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setBeamHeight((prev) => Math.max(20, prev - 10))}
                              className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                              title="Giảm 10px"
                            >
                              -
                            </button>
                            <NumberInput
                              min={20}
                              max={800}
                              value={beamHeight}
                              onChange={(val) => setBeamHeight(val)}
                              className="w-14 px-1 py-0.5 bg-slate-700 text-white rounded text-xs text-center border border-slate-600 focus:outline-none focus:border-sky-400 font-mono font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => setBeamHeight((prev) => Math.min(800, prev + 10))}
                              className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                              title="Tăng 10px"
                            >
                              +
                            </button>
                            <span className="text-[10px] text-slate-400 font-mono">px</span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min="20"
                          max="600"
                          value={beamHeight}
                          onChange={(e) => setBeamHeight(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer h-1.5"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Cone options */}
              {spotlightType === 'cone' && (
                <div className="flex flex-col gap-2.5 p-2.5 bg-slate-950/40 rounded-xl border border-sky-500/20">
                  {/* Hướng Chiếu Beam Angle */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Hướng Chiếu:</span>
                      <div className="flex items-center gap-1 font-mono text-white text-xs">
                        <NumberInput
                          min={-180}
                          max={180}
                          value={beamAngle}
                          onChange={(val) => setBeamAngle(val)}
                          className="w-12 px-1 py-0.5 bg-slate-700 text-white rounded text-xs text-right border border-slate-600 focus:outline-none focus:border-sky-400"
                        />
                        <span>°</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {[-135, -90, -45, 0, 45, 90, 135].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => setBeamAngle(deg)}
                          className={`flex-1 py-0.5 text-[10px] rounded border transition-colors cursor-pointer ${beamAngle === deg
                              ? 'bg-sky-500/30 border-sky-400 text-sky-200 font-bold'
                              : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      value={beamAngle}
                      onChange={(e) => setBeamAngle(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>

                  {/* Độ Mở (Góc Loe) */}
                  <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-800">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-medium text-sky-300">Độ Mở (Góc Loe):</span>
                      <div className="flex items-center gap-1 font-mono text-white text-xs">
                        <NumberInput
                          min={0}
                          max={120}
                          value={coneSpread}
                          onChange={(val) => setConeSpread(val)}
                          className="w-12 px-1 py-0.5 bg-slate-700 text-white rounded text-xs text-right border border-slate-600 focus:outline-none focus:border-sky-400"
                        />
                        <span>°</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {[
                        { label: '0° Song song', val: 0 },
                        { label: '4° Gần song song', val: 4 },
                        { label: '15° Hẹp', val: 15 },
                        { label: '35° Vừa', val: 35 }
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => setConeSpread(item.val)}
                          className={`flex-1 py-1 text-[10px] rounded border transition-colors cursor-pointer ${coneSpread === item.val
                              ? 'bg-sky-500/30 border-sky-400 text-sky-200 font-bold shadow'
                              : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="90"
                      value={coneSpread}
                      onChange={(e) => setConeSpread(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>

                  {/* Bề Rộng Gốc Đèn */}
                  <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-800">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-medium text-sky-300">Bề Rộng Gốc Đèn (Không Nhọn):</span>
                      <div className="flex items-center gap-1 font-mono text-white text-xs">
                        <NumberInput
                          min={0}
                          max={300}
                          value={beamStartWidth}
                          onChange={(val) => setBeamStartWidth(val)}
                          className="w-12 px-1 py-0.5 bg-slate-700 text-white rounded text-xs text-right border border-slate-600 focus:outline-none focus:border-sky-400"
                        />
                        <span>px</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {[
                        { label: '0px (Nhọn)', val: 0 },
                        { label: '35px (Vừa)', val: 35 },
                        { label: '55px (Chuẩn)', val: 55 },
                        { label: '85px (To)', val: 85 }
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => setBeamStartWidth(item.val)}
                          className={`flex-1 py-1 text-[10px] rounded border transition-colors cursor-pointer ${beamStartWidth === item.val
                              ? 'bg-sky-500/30 border-sky-400 text-sky-200 font-bold shadow'
                              : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={beamStartWidth}
                      onChange={(e) => setBeamStartWidth(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>
                </div>
              )}

              {/* MÀU QUẦNG SÁNG ĐÈN PIN */}
              <div className="flex flex-col gap-2 p-2.5 bg-slate-950/40 rounded-xl border border-sky-500/20">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-sky-300 font-bold flex items-center gap-1.5">
                    <span>Màu Quầng Sáng Đèn:</span>
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableBeamBg}
                      onChange={(e) => setEnableBeamBg(e.target.checked)}
                      className="accent-sky-400 cursor-pointer"
                    />
                    <span>Đổi màu</span>
                  </label>
                </div>

                {enableBeamBg && (
                  <div className="flex flex-col gap-2 pt-1 border-t border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Màu ánh đèn:</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={beamBgColor}
                          onChange={(e) => setBeamBgColor(e.target.value)}
                          className="w-6 h-6 rounded border border-slate-600 cursor-pointer bg-transparent p-0"
                        />
                        <span className="text-xs font-mono text-white uppercase">{beamBgColor}</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Độ đậm ánh sáng:</span>
                        <span className="text-white font-mono">{beamOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="100"
                        value={beamOpacity}
                        onChange={(e) => setBeamOpacity(Number(e.target.value))}
                        className="accent-sky-400 cursor-pointer h-1.5"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {[
                        { label: 'Đỏ', color: '#ff0033' },
                        { label: 'Cam', color: '#ff6600' },
                        { label: 'Vàng', color: '#ffee00' },
                        { label: 'Lục', color: '#00e640' },
                        { label: 'Lam', color: '#00a8ff' },
                        { label: 'Tím', color: '#9c27b0' },
                        { label: 'Hồng Neon', color: '#ff007f' },
                        { label: 'Trắng Sáng', color: '#ffffff' }
                      ].map((preset) => (
                        <button
                          key={preset.color}
                          type="button"
                          onClick={() => setBeamBgColor(preset.color)}
                          className={`w-5 h-5 rounded-full border transition-transform hover:scale-125 cursor-pointer shadow-sm ${beamBgColor.toLowerCase() === preset.color.toLowerCase()
                              ? 'ring-2 ring-sky-400 scale-110 border-white'
                              : 'border-slate-700 opacity-90 hover:opacity-100'
                            }`}
                          style={{ backgroundColor: preset.color }}
                          title={preset.label}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* KHUNG VIỀN VỆT SÁNG (BORDER CSS HOẶC KHUNG ẢNH PNG) */}
              <div className="flex flex-col gap-3 p-3 bg-slate-950/50 rounded-xl border border-sky-500/30">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                    <span>🖼️</span> Khung Viền Vệt Sáng:
                  </label>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {beamBorderMode === 'none' ? 'Tắt' : beamBorderMode === 'image' ? 'Khung PNG' : 'Viền CSS'}
                  </span>
                </div>

                {/* 3 Nút chọn kiểu khung viền: Không viền | Viền CSS | Khung PNG */}
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-900 rounded-lg border border-slate-700">
                  {[
                    { id: 'none', label: '🚫 Không viền' },
                    { id: 'custom', label: '✨ Viền CSS' },
                    { id: 'image', label: '🖼️ Khung PNG' }
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setBeamBorderMode(mode.id);
                        if (mode.id === 'image' && !beamFrameImg) {
                          const def = KINH_LUP_FRAMES[0];
                          if (def) handleSelectBeamFramePreset(def);
                        }
                      }}
                      className={`py-1.5 px-1 rounded-md text-[11px] font-medium text-center transition-all cursor-pointer ${beamBorderMode === mode.id
                          ? 'bg-sky-500/30 border border-sky-400 text-sky-200 font-bold shadow-sm'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {/* === CÁC TÙY CHỌN CHO VIỀN CSS === */}
                {beamBorderMode === 'custom' && (
                  <div className="flex flex-col gap-2.5 pt-1">
                    {/* Kiểu viền: Liền | Nét đứt | Phát sáng | Viền đôi */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-300 font-medium">Kiểu đường viền:</span>
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { id: 'solid', label: 'Liền nét' },
                          { id: 'dashed', label: 'Nét đứt' },
                          { id: 'glow', label: 'Phát sáng' },
                          { id: 'double', label: 'Viền đôi' }
                        ].map((style) => (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => setBeamBorderStyle(style.id)}
                            className={`py-1 px-1 rounded text-[10px] border transition-colors cursor-pointer ${beamBorderStyle === style.id
                                ? 'bg-sky-500/30 border-sky-400 text-sky-200 font-bold'
                                : 'bg-slate-850 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                          >
                            {style.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Màu viền */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Màu viền:</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={beamBorderColor}
                            onChange={(e) => setBeamBorderColor(e.target.value)}
                            className="w-5 h-5 rounded cursor-pointer border border-slate-600 bg-transparent p-0"
                          />
                          <span className="text-[11px] font-mono text-white">{beamBorderColor}</span>
                        </div>
                      </div>
                      {/* Presets màu viền đẹp mắt */}
                      <div className="flex items-center gap-1.5 pt-0.5">
                        {[
                          { label: 'Trắng', color: '#ffffff' },
                          { label: 'Vàng', color: '#facc15' },
                          { label: 'Cyan', color: '#06b6d4' },
                          { label: 'Xanh Lá', color: '#22c55e' },
                          { label: 'Đỏ', color: '#ef4444' },
                          { label: 'Tím', color: '#a855f7' },
                          { label: 'Hồng', color: '#ec4899' }
                        ].map((p) => (
                          <button
                            key={p.color}
                            type="button"
                            onClick={() => setBeamBorderColor(p.color)}
                            className="w-4 h-4 rounded-full border border-slate-600 hover:scale-110 transition-transform cursor-pointer shadow-sm"
                            style={{ backgroundColor: p.color }}
                            title={p.label}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Độ dày viền */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Độ Dày Viền:</span>
                        <NumberInput
                          value={beamBorderWidth}
                          onChange={setBeamBorderWidth}
                          min={1} max={40} step={1}
                          suffix="px"
                          className="w-16"
                        />
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="40"
                        value={beamBorderWidth}
                        onChange={(e) => setBeamBorderWidth(Number(e.target.value))}
                        className="accent-sky-400 cursor-pointer h-1.5"
                      />
                    </div>

                    {/* Kích thước viền (Scale) */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Kích Thước Khung Viền:</span>
                        <NumberInput
                          value={beamBorderScale}
                          onChange={setBeamBorderScale}
                          min={50} max={200} step={1}
                          suffix="%"
                          className="w-16"
                        />
                      </div>
                      <input
                        type="range"
                        min="50"
                        max="200"
                        value={beamBorderScale}
                        onChange={(e) => setBeamBorderScale(Number(e.target.value))}
                        className="accent-sky-400 cursor-pointer h-1.5"
                      />
                      <div className="flex justify-between text-[9px] text-slate-400">
                        <span>50%</span><span>100% (Chuẩn)</span><span>200%</span>
                      </div>
                    </div>

                    {/* Vị trí ngang viền X */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Vị Trí Ngang Viền (X):</span>
                        <NumberInput
                          value={beamBorderOffsetX}
                          onChange={setBeamBorderOffsetX}
                          min={-200} max={200} step={1}
                          suffix="px"
                          className="w-16"
                        />
                      </div>
                      <input
                        type="range"
                        min="-200"
                        max="200"
                        value={beamBorderOffsetX}
                        onChange={(e) => setBeamBorderOffsetX(Number(e.target.value))}
                        className="accent-sky-400 cursor-pointer h-1.5"
                      />
                    </div>

                    {/* Vị trí dọc viền Y */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Vị Trí Dọc Viền (Y):</span>
                        <NumberInput
                          value={beamBorderOffsetY}
                          onChange={setBeamBorderOffsetY}
                          min={-200} max={200} step={1}
                          suffix="px"
                          className="w-16"
                        />
                      </div>
                      <input
                        type="range"
                        min="-200"
                        max="200"
                        value={beamBorderOffsetY}
                        onChange={(e) => setBeamBorderOffsetY(Number(e.target.value))}
                        className="accent-sky-400 cursor-pointer h-1.5"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setBeamBorderScale(100);
                        setBeamBorderOffsetX(0);
                        setBeamBorderOffsetY(0);
                      }}
                      className="py-1 px-2 text-[10px] rounded border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer text-center"
                    >
                      🔄 Đặt lại khung viền về tâm
                    </button>
                  </div>
                )}

                {/* === CÁC TÙY CHỌN CHO KHUNG ẢNH PNG === */}
                {beamBorderMode === 'image' && (
                  <div className="flex flex-col gap-2.5 pt-1">
                    {/* 2 Mục mẫu mặc định: Kính Lúp & Khung Ngang */}
                    <div className="flex flex-col gap-2 p-2 bg-slate-950/60 rounded-xl border border-sky-500/30">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                          <span>🗂️</span> Danh Mục Khung PNG:
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {selectedBeamFrameCategory === 'khung-ngang'
                            ? `Khung Ngang (${KHUNG_NGANG_FRAMES.length})`
                            : `Kính Lúp (${KINH_LUP_FRAMES.length})`}
                        </span>
                      </div>

                      {/* 2 Tab chọn mục mặc định: Kính Lúp & Khung Ngang */}
                      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-700">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBeamFrameCategory('kinh-lup');
                            if (!selectedBeamFrameId?.startsWith('kinh-lup')) {
                              handleSelectBeamFramePreset(KINH_LUP_FRAMES[0]);
                            }
                          }}
                          className={`py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${selectedBeamFrameCategory === 'kinh-lup'
                              ? 'bg-sky-600 text-white font-bold shadow-md ring-1 ring-sky-300/40'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800'
                            }`}
                        >
                          <span>🔍</span> Kính Lúp ({KINH_LUP_FRAMES.length})
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBeamFrameCategory('khung-ngang');
                            if (!selectedBeamFrameId?.startsWith('khung-ngang')) {
                              handleSelectBeamFramePreset(KHUNG_NGANG_FRAMES[0]);
                            }
                          }}
                          className={`py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${selectedBeamFrameCategory === 'khung-ngang'
                              ? 'bg-sky-600 text-white font-bold shadow-md ring-1 ring-sky-300/40'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800'
                            }`}
                        >
                          <span>🖼️</span> Khung Ngang ({KHUNG_NGANG_FRAMES.length})
                        </button>
                      </div>

                      {/* Lưới các mẫu khung trong danh mục */}
                      <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1.5 bg-slate-900/60 rounded-lg border border-slate-800/80 custom-scrollbar">
                        {(selectedBeamFrameCategory === 'khung-ngang' ? KHUNG_NGANG_FRAMES : KINH_LUP_FRAMES).map((frame) => {
                          const isSelected = selectedBeamFrameId === frame.id;
                          return (
                            <button
                              key={frame.id}
                              type="button"
                              onClick={() => handleSelectBeamFramePreset(frame)}
                              className={`relative flex flex-col items-center gap-1 p-1.5 rounded-lg border transition-all cursor-pointer group ${isSelected
                                  ? 'bg-sky-950/80 border-sky-400 ring-2 ring-sky-400/50 shadow-md'
                                  : 'bg-slate-850/80 border-slate-700/80 hover:border-sky-500/50 hover:bg-slate-800'
                                }`}
                              title={frame.name}
                            >
                              <div className="w-12 h-12 flex items-center justify-center rounded bg-slate-950/70 p-1 border border-slate-800/60 group-hover:scale-105 transition-transform overflow-hidden">
                                <img
                                  src={frame.thumbUrl || frame.src}
                                  alt={frame.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="max-w-full max-h-full object-contain pointer-events-none drop-shadow"
                                />
                              </div>
                              <span className={`text-[10px] truncate w-full text-center ${isSelected ? 'text-sky-300 font-bold' : 'text-slate-400 group-hover:text-slate-200'
                                }`}>
                                {frame.name}
                              </span>
                              {isSelected && (
                                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Tùy chọn tải khung PNG riêng từ máy */}
                      <div className="flex gap-2 items-center pt-1 border-t border-slate-800">
                        <label className="flex-1 py-1.5 px-2 rounded-lg border border-dashed border-sky-500/40 text-center text-[11px] text-sky-300 cursor-pointer hover:bg-sky-500/10 transition-colors flex items-center justify-center gap-1.5">
                          <span>📂</span> Hoặc tải khung PNG từ máy...
                          <input type="file" accept="image/png,image/*" className="hidden" onChange={handleBeamFrameUpload} />
                        </label>
                        {selectedBeamFrameId === 'custom' && beamFrameImg && (
                          <button
                            type="button"
                            onClick={handleBeamFrameClear}
                            className="p-1 px-2 rounded-lg border border-red-500/40 text-red-400 hover:bg-red-500/10 text-[10px] cursor-pointer"
                            title="Bỏ khung tự tải, về kính lúp mặc định"
                          >
                            Về mặc định
                          </button>
                        )}
                      </div>
                    </div>

                    {beamFrameImg ? (
                      <>
                        {/* Chuyển đổi giữa Tỉ lệ đồng đều (%) và Rộng & Cao riêng (px) */}
                        <div className="flex items-center justify-between pt-1">
                          <label className="flex items-center gap-2 cursor-pointer text-xs select-none">
                            <input
                              type="checkbox"
                              checked={useBeamFrameDimensions}
                              onChange={(e) => {
                                const enabled = e.target.checked;
                                setUseBeamFrameDimensions(enabled);
                                if (enabled && (!beamFrameWidth || !beamFrameHeight)) {
                                  const imgW = beamFrameImg.naturalWidth || beamFrameImg.width || 260;
                                  const imgH = beamFrameImg.naturalHeight || beamFrameImg.height || 260;
                                  const aspect = imgW / imgH;
                                  let w = 260;
                                  let h = Math.round(260 / aspect);
                                  if (aspect >= 2.0) {
                                    w = 380;
                                    h = Math.round(380 / aspect);
                                  } else if (aspect < 1.0) {
                                    h = 280;
                                    w = Math.round(280 * aspect);
                                  }
                                  setBeamFrameWidth(w);
                                  setBeamFrameHeight(h);
                                }
                              }}
                              className="w-3.5 h-3.5 accent-sky-500 rounded cursor-pointer"
                            />
                            <span className={useBeamFrameDimensions ? 'text-sky-300 font-bold' : 'text-slate-400'}>
                              Rộng & Cao riêng của khung ảnh
                            </span>
                          </label>
                        </div>

                        {!useBeamFrameDimensions ? (
                          /* Kích thước khung ảnh theo % độc lập */
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-xs text-slate-300">
                              <span>Kích Thước Khung Ảnh:</span>
                              <NumberInput
                                value={beamFrameScale}
                                onChange={setBeamFrameScale}
                                min={20} max={400} step={1}
                                suffix="%"
                                className="w-16"
                              />
                            </div>
                            <input
                              type="range"
                              min="20"
                              max="400"
                              value={beamFrameScale}
                              onChange={(e) => setBeamFrameScale(Number(e.target.value))}
                              className="accent-sky-400 cursor-pointer h-1.5"
                            />
                            <div className="flex justify-between text-[9px] text-slate-400">
                              <span>20%</span><span>100% (Chuẩn ảnh gốc)</span><span>400%</span>
                            </div>
                          </div>
                        ) : (
                          /* Nhập chiều rộng & chiều cao riêng cho khung */
                          <div className="flex flex-col gap-2">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between text-xs text-slate-300">
                                <span>Chiều Rộng Khung (W):</span>
                                <NumberInput
                                  value={beamFrameWidth}
                                  onChange={setBeamFrameWidth}
                                  min={30} max={800} step={2}
                                  suffix="px"
                                  className="w-16"
                                />
                              </div>
                              <input
                                type="range"
                                min="30"
                                max="800"
                                value={beamFrameWidth}
                                onChange={(e) => setBeamFrameWidth(Number(e.target.value))}
                                className="accent-sky-400 cursor-pointer h-1.5"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between text-xs text-slate-300">
                                <span>Chiều Cao Khung (H):</span>
                                <NumberInput
                                  value={beamFrameHeight}
                                  onChange={setBeamFrameHeight}
                                  min={30} max={800} step={2}
                                  suffix="px"
                                  className="w-16"
                                />
                              </div>
                              <input
                                type="range"
                                min="30"
                                max="800"
                                value={beamFrameHeight}
                                onChange={(e) => setBeamFrameHeight(Number(e.target.value))}
                                className="accent-sky-400 cursor-pointer h-1.5"
                              />
                            </div>
                          </div>
                        )}

                        {/* Vị trí ngang khung X */}
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <span>Vị Trí Ngang Khung (X):</span>
                            <NumberInput
                              value={beamFrameOffsetX}
                              onChange={setBeamFrameOffsetX}
                              min={-400} max={400} step={1}
                              suffix="px"
                              className="w-16"
                            />
                          </div>
                          <input
                            type="range"
                            min="-400"
                            max="400"
                            value={beamFrameOffsetX}
                            onChange={(e) => setBeamFrameOffsetX(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer h-1.5"
                          />
                        </div>

                        {/* Vị trí dọc khung Y */}
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <span>Vị Trí Dọc Khung (Y):</span>
                            <NumberInput
                              value={beamFrameOffsetY}
                              onChange={setBeamFrameOffsetY}
                              min={-400} max={400} step={1}
                              suffix="px"
                              className="w-16"
                            />
                          </div>
                          <input
                            type="range"
                            min="-400"
                            max="400"
                            value={beamFrameOffsetY}
                            onChange={(e) => setBeamFrameOffsetY(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer h-1.5"
                          />
                        </div>

                        {/* D-Pad điều hướng vị trí khung ảnh */}
                        <div className="flex flex-col gap-2 p-2 bg-slate-950/60 rounded-xl border border-sky-500/30">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                              <span>🕹️</span> Dịch Khung Ảnh:
                            </span>
                            <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded border border-slate-700">
                              {[1, 5, 10, 20].map((step) => (
                                <button
                                  key={step}
                                  type="button"
                                  onClick={() => setOverlayMoveStep(step)}
                                  className={`px-1.5 py-0.5 text-[9px] font-mono rounded transition-colors cursor-pointer ${overlayMoveStep === step
                                      ? 'bg-sky-600 text-white font-bold shadow'
                                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                                    }`}
                                >
                                  {step}px
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center justify-center py-0.5">
                            <div className="grid grid-cols-3 gap-1.5 w-36">
                              <div />
                              <button
                                type="button"
                                onClick={() => setBeamFrameOffsetY((prev) => Math.max(-400, prev - overlayMoveStep))}
                                className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                                title={`Dịch Lên ${overlayMoveStep}px`}
                              >
                                <span className="text-sm font-bold">▲</span>
                              </button>
                              <div />

                              <button
                                type="button"
                                onClick={() => setBeamFrameOffsetX((prev) => Math.max(-400, prev - overlayMoveStep))}
                                className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                                title={`Dịch Trái ${overlayMoveStep}px`}
                              >
                                <span className="text-sm font-bold">◄</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => { setBeamFrameOffsetX(0); setBeamFrameOffsetY(0); }}
                                className="h-8 flex flex-col items-center justify-center rounded-lg bg-slate-850 hover:bg-slate-750 border border-slate-700 text-slate-400 hover:text-white active:scale-95 transition-all cursor-pointer"
                                title="Khớp tâm vệt sáng (0, 0)"
                              >
                                <RotateCcw size={12} />
                                <span className="text-[8px] mt-0.5 font-mono">0,0</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setBeamFrameOffsetX((prev) => Math.min(400, prev + overlayMoveStep))}
                                className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                                title={`Dịch Phải ${overlayMoveStep}px`}
                              >
                                <span className="text-sm font-bold">►</span>
                              </button>

                              <div />
                              <button
                                type="button"
                                onClick={() => setBeamFrameOffsetY((prev) => Math.min(400, prev + overlayMoveStep))}
                                className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                                title={`Dịch Xuống ${overlayMoveStep}px`}
                              >
                                <span className="text-sm font-bold">▼</span>
                              </button>
                              <div />
                            </div>
                          </div>
                        </div>

                        {/* Xoay khung ảnh */}
                        <div className="flex flex-col gap-1.5 pt-1.5 border-t border-slate-800">
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <span>🔄 Xoay Khung Ảnh:</span>
                            <NumberInput
                              value={beamFrameRotation}
                              onChange={setBeamFrameRotation}
                              min={-180} max={180} step={1}
                              suffix="°"
                              className="w-16"
                            />
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {[
                              { label: '-90°', val: -90 },
                              { label: '0°', val: 0 },
                              { label: '+90°', val: 90 },
                              { label: '180°', val: 180 }
                            ].map((opt) => (
                              <button
                                key={opt.val}
                                type="button"
                                onClick={() => setBeamFrameRotation(opt.val)}
                                className={`py-1 text-[10px] font-semibold rounded border transition-colors cursor-pointer ${beamFrameRotation === opt.val
                                    ? 'bg-sky-600 text-white border-sky-400 shadow-xs'
                                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
                                  }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          <input
                            type="range"
                            min="-180"
                            max="180"
                            value={beamFrameRotation}
                            onChange={(e) => setBeamFrameRotation(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer h-1.5"
                          />
                        </div>

                        {/* Độ đậm khung ảnh */}
                        <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-800">
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <span>Độ Đậm Khung Ảnh (Opacity):</span>
                            <NumberInput
                              value={beamFrameOpacity}
                              onChange={setBeamFrameOpacity}
                              min={10} max={100} step={1}
                              suffix="%"
                              className="w-16"
                            />
                          </div>
                          <input
                            type="range"
                            min="10"
                            max="100"
                            value={beamFrameOpacity}
                            onChange={(e) => setBeamFrameOpacity(Number(e.target.value))}
                            className="accent-sky-400 cursor-pointer h-1.5"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setBeamFrameScale(100);
                            setUseBeamFrameDimensions(false);
                            setBeamFrameOffsetX(0);
                            setBeamFrameOffsetY(0);
                            setBeamFrameRotation(0);
                          }}
                          className="py-1 px-2 text-[10px] rounded border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer text-center"
                        >
                          🔄 Đặt lại khung ảnh về tâm
                        </button>
                      </>
                    ) : (
                      <div className="p-3 rounded-lg border border-dashed border-slate-700 text-center text-xs text-slate-400">
                        💡 Chưa có ảnh khung PNG. Hãy tải lên ảnh viền kính lúp, đèn pin, hoặc khung viền tùy chọn.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: CÀI ĐẶT LỚP PHỦ CHE MÀU (COVER MODE) */}
          {gameMode === 'cover' && (activeSection === 'coverSettings' || (!activeSection && gameMode === 'cover')) && (
            <div className="bg-slate-900/60 rounded-xl border border-purple-500/40 p-3.5 flex flex-col gap-4 shadow-sm shrink-0">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-base">🎨</span>
                  <span className="text-xs font-bold text-purple-300">Cài Đặt Lớp Phủ Che Màu</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div
                    className="w-3.5 h-3.5 rounded-full border border-slate-500 shadow-sm"
                    style={{ backgroundColor: coverColor }}
                  />
                  <span className="text-[10px] text-slate-400 font-mono bg-slate-950/80 px-1.5 py-0.5 rounded border border-slate-800">
                    {radius}px • {SPOTLIGHT_SHAPES.find(s => s.id === coverShape)?.name || 'Tròn'}
                  </span>
                </div>
              </div>
              {/* 📌 CHECKBOX CỐ ĐỊNH VỊ TRÍ LỚP PHỦ VÀO TÂM */}
              <label className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all ${lockPointerToCenter
                  ? 'bg-amber-500/15 border-amber-500/60 text-amber-200 shadow-sm ring-1 ring-amber-500/30'
                  : 'bg-slate-950/60 border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500'
                }`}>
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={lockPointerToCenter}
                    onChange={(e) => setLockPointerToCenter(e.target.checked)}
                    className="accent-amber-400 cursor-pointer w-4 h-4 rounded"
                  />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-amber-300">
                      <span>📌</span> Cố định lớp phủ vào tâm
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Khóa lớp phủ ở giữa để dễ xem và tinh chỉnh
                    </span>
                  </div>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono ${lockPointerToCenter ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-400'
                  }`}>
                  {lockPointerToCenter ? 'Khóa Tâm' : 'Tự do'}
                </span>
              </label>

              {/* 📱 ĐỘ LỆCH VỆT SÁNG KHI CHẠM (MOBILE / IPAD) */}
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-700/80 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-sky-300 flex items-center gap-1.5">
                    <span>📱</span> Lệch Vệt Sáng Khi Chạm:
                  </span>
                  <button
                    type="button"
                    onClick={() => { setTouchOffsetX(0); setTouchOffsetY(-120); }}
                    className="text-[10px] text-sky-400 hover:text-sky-200 underline cursor-pointer"
                  >
                    Mặc định (Trên 120px)
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span>Lệch Ngang (X):</span>
                      <NumberInput
                        value={touchOffsetX}
                        onChange={setTouchOffsetX}
                        min={-300}
                        max={300}
                        step={5}
                        suffix="px"
                        className="w-16"
                      />
                    </div>
                    <input
                      type="range"
                      min="-300"
                      max="300"
                      step="5"
                      value={touchOffsetX}
                      onChange={(e) => setTouchOffsetX(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span>Lệch Dọc (Y):</span>
                      <NumberInput
                        value={touchOffsetY}
                        onChange={setTouchOffsetY}
                        min={-300}
                        max={300}
                        step={5}
                        suffix="px"
                        className="w-16"
                      />
                    </div>
                    <input
                      type="range"
                      min="-300"
                      max="300"
                      step="5"
                      value={touchOffsetY}
                      onChange={(e) => setTouchOffsetY(Number(e.target.value))}
                      className="accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>
                </div>
                <span className="text-[10px] text-slate-400">
                  Vệt sáng sẽ hiện lệch ra khỏi đầu ngón tay khi chạm trên Mobile / iPad (âm = lên trên / sang trái)
                </span>
              </div>

              {/* CHỌN HÌNH DÁNG LỚP PHỦ */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-purple-300 font-semibold">Hình Dáng Lớp Phủ:</label>
                <div className="grid grid-cols-6 gap-1">
                  {SPOTLIGHT_SHAPES.map((shape) => (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() => {
                        setCoverShape(shape.id);
                        if (shape.id === 'custom') {
                          setUseCoverDimensions(true);
                          if (!coverWidth || !coverHeight) {
                            setCoverWidth(radius * 2 || 160);
                            setCoverHeight(radius * 2 || 160);
                          }
                        }
                      }}
                      className={`flex flex-col items-center justify-center p-1.5 rounded-lg border transition-all cursor-pointer ${coverShape === shape.id
                          ? 'bg-purple-500/25 border-purple-400 text-purple-200 shadow-sm ring-1 ring-purple-400'
                          : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-750'
                        }`}
                      title={shape.name}
                    >
                      <span className="text-base">{shape.icon}</span>
                      <span className="text-[9px] mt-0.5 font-medium truncate w-full text-center">{shape.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* KÍCH THƯỚC LỚP PHỦ (BÁN KÍNH HOẶC RỘNG x CAO) */}
              <div className="flex flex-col gap-2.5 p-2.5 bg-slate-950/40 rounded-xl border border-purple-500/20">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-purple-300 font-semibold flex items-center gap-1.5">
                    <span>📏 Kích Thước Lớp Phủ:</span>
                  </label>
                  {/* Checkbox chuyển đổi: Kích thước đều / Rộng & Cao riêng */}
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={useCoverDimensions}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        setUseCoverDimensions(enabled);
                        if (enabled && (!coverWidth || !coverHeight)) {
                          setCoverWidth(radius * 2);
                          setCoverHeight(radius * 2);
                        }
                      }}
                      className="accent-purple-400 cursor-pointer w-3.5 h-3.5 rounded"
                    />
                    <span className={useCoverDimensions ? 'text-purple-300 font-bold' : 'text-slate-400'}>
                      Rộng & Cao riêng
                    </span>
                  </label>
                </div>

                {!useCoverDimensions ? (
                  /* CHẾ ĐỘ 1: KÍCH THƯỚC ĐỒNG ĐỀU (BÁN KÍNH) VỚI Ô NHẬP & NÚT TĂNG GIẢM NHANH */
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400 font-medium">Bán kính (R):</span>

                      {/* Bộ điều khiển: Nút giảm (-) | Ô nhập số | Nút tăng (+) */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setRadius((prev) => Math.max(10, prev - 10))}
                          className="w-6 h-6 flex items-center justify-center bg-slate-750 hover:bg-slate-700 active:bg-slate-650 text-slate-200 hover:text-white rounded border border-slate-600 font-bold text-xs transition-colors cursor-pointer"
                          title="Giảm 10px"
                        >
                          -
                        </button>
                        <NumberInput
                          min={10}
                          max={600}
                          value={radius}
                          onChange={(val) => setRadius(val)}
                          className="w-14 px-1.5 py-0.5 bg-slate-700 text-white rounded text-xs text-center border border-slate-600 focus:outline-none focus:border-purple-400 font-mono font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => setRadius((prev) => Math.min(500, prev + 10))}
                          className="w-6 h-6 flex items-center justify-center bg-slate-750 hover:bg-slate-700 active:bg-slate-650 text-slate-200 hover:text-white rounded border border-slate-600 font-bold text-xs transition-colors cursor-pointer"
                          title="Tăng 10px"
                        >
                          +
                        </button>
                        <span className="text-[11px] text-slate-400 ml-0.5 font-mono">px</span>
                      </div>
                    </div>

                    {/* Thanh trượt kéo thả */}
                    <input
                      type="range"
                      min="10"
                      max="300"
                      value={radius}
                      onChange={(e) => setRadius(Number(e.target.value))}
                      className="accent-purple-400 cursor-pointer h-1.5"
                    />

                    {/* Nút bấm nhanh các mức kích thước phổ biến */}
                    <div className="flex items-center gap-1 pt-0.5">
                      {[
                        { label: 'Nhỏ (50)', val: 50 },
                        { label: 'Vừa (80)', val: 80 },
                        { label: 'Lớn (120)', val: 120 },
                        { label: 'Cực đại (180)', val: 180 }
                      ].map((preset) => (
                        <button
                          key={preset.val}
                          type="button"
                          onClick={() => setRadius(preset.val)}
                          className={`flex-1 py-1 text-[10px] rounded border transition-colors cursor-pointer ${radius === preset.val
                              ? 'bg-purple-500/30 border-purple-400 text-purple-200 font-bold shadow'
                              : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-750'
                            }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  /* CHẾ ĐỘ 2: TÙY CHỌN NHẬP CHIỀU CAO & CHIỀU RỘNG ĐỘC LẬP */
                  <div className="flex flex-col gap-2.5 pt-1">
                    {/* Chiều rộng (Width) */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span className="text-[11px] text-slate-400">Chiều Rộng (W):</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setCoverWidth((prev) => Math.max(20, prev - 20))}
                            className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                            title="Giảm 20px"
                          >
                            -
                          </button>
                          <NumberInput
                            min={20}
                            max={800}
                            value={coverWidth}
                            onChange={(val) => setCoverWidth(val)}
                            className="w-14 px-1 py-0.5 bg-slate-700 text-white rounded text-xs text-center border border-slate-600 focus:outline-none focus:border-purple-400 font-mono font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => setCoverWidth((prev) => Math.min(800, prev + 20))}
                            className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                            title="Tăng 20px"
                          >
                            +
                          </button>
                          <span className="text-[10px] text-slate-400 font-mono">px</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min="20"
                        max="600"
                        value={coverWidth}
                        onChange={(e) => setCoverWidth(Number(e.target.value))}
                        className="accent-purple-400 cursor-pointer h-1.5"
                      />
                    </div>

                    {/* Chiều cao (Height) */}
                    <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-800">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span className="text-[11px] text-slate-400">Chiều Cao (H):</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setCoverHeight((prev) => Math.max(20, prev - 20))}
                            className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                            title="Giảm 20px"
                          >
                            -
                          </button>
                          <NumberInput
                            min={20}
                            max={800}
                            value={coverHeight}
                            onChange={(val) => setCoverHeight(val)}
                            className="w-14 px-1 py-0.5 bg-slate-700 text-white rounded text-xs text-center border border-slate-600 focus:outline-none focus:border-purple-400 font-mono font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => setCoverHeight((prev) => Math.min(800, prev + 20))}
                            className="w-5 h-5 flex items-center justify-center bg-slate-750 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 font-bold text-xs cursor-pointer"
                            title="Tăng 20px"
                          >
                            +
                          </button>
                          <span className="text-[10px] text-slate-400 font-mono">px</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min="20"
                        max="600"
                        value={coverHeight}
                        onChange={(e) => setCoverHeight(Number(e.target.value))}
                        className="accent-purple-400 cursor-pointer h-1.5"
                      />
                    </div>

                    {/* Tỉ lệ nhanh cho Rộng x Cao */}
                    <div className="flex items-center gap-1 pt-0.5">
                      {[
                        { label: 'Vuông (160x160)', w: 160, h: 160 },
                        { label: 'Ngang (240x140)', w: 240, h: 140 },
                        { label: 'Dọc (140x240)', w: 140, h: 240 },
                        { label: 'To (300x300)', w: 300, h: 300 }
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setCoverWidth(item.w);
                            setCoverHeight(item.h);
                          }}
                          className={`flex-1 py-1 text-[9px] rounded border transition-colors cursor-pointer ${coverWidth === item.w && coverHeight === item.h
                              ? 'bg-purple-500/30 border-purple-400 text-purple-200 font-bold shadow'
                              : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-750'
                            }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* CHỌN MÀU LỚP PHỦ */}
              <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-purple-300">Màu Sắc Lớp Phủ Che:</span>
                  <div className="flex items-center gap-1.5 bg-slate-950 px-2 py-1 rounded-lg border border-slate-700">
                    <input
                      type="color"
                      value={coverColor}
                      onChange={(e) => setCoverColor(e.target.value)}
                      className="w-5 h-5 rounded border border-slate-600 cursor-pointer bg-transparent p-0"
                    />
                    <span className="text-xs font-mono text-purple-300 uppercase font-bold">{coverColor}</span>
                  </div>
                </div>

                {/* Preset màu gợi ý */}
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[
                    { label: 'Đen Tuyệt Đối', color: '#000000' },
                    { label: 'Than Chì', color: '#1e293b' },
                    { label: 'Xanh Đêm', color: '#0f172a' },
                    { label: 'Đỏ Thẫm', color: '#881337' },
                    { label: 'Tím Đậm', color: '#4c1d95' },
                    { label: 'Xanh Rêu', color: '#064e3b' },
                    { label: 'Vàng Nghệ', color: '#d97706' },
                    { label: 'Trắng Sáng', color: '#ffffff' }
                  ].map((item) => (
                    <button
                      key={item.color}
                      type="button"
                      onClick={() => setCoverColor(item.color)}
                      className={`flex items-center gap-1.5 p-1 rounded-md border text-left transition-all cursor-pointer ${coverColor.toLowerCase() === item.color.toLowerCase()
                          ? 'bg-purple-950/80 border-purple-400 text-white ring-1 ring-purple-400'
                          : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-750'
                        }`}
                    >
                      <div
                        className="w-3.5 h-3.5 rounded border border-slate-600 shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-[10px] font-medium truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* KIỂU PHỦ / NHUỘM MÀU ẢNH */}
              <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-800/80">
                <label className="text-xs font-semibold text-purple-300 flex items-center justify-between">
                  <span>Hiệu Ứng Lớp Phủ Lên Ảnh:</span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    {coverBlendMode === 'color' ? 'Nhuộm màu' : coverBlendMode === 'tint-multiply' ? 'Nhuộm đậm' : coverBlendMode === 'image' ? 'Ảnh Phủ' : 'Che Đặc'}
                  </span>
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'color', label: '🎨 Nhuộm Màu', desc: 'Đổi màu ảnh giữ nét' },
                    { id: 'tint-multiply', label: '🌘 Nhuộm Đậm', desc: 'Đậm nét chi tiết' },
                    { id: 'solid', label: '⬛ Che Đặc', desc: 'Phủ kín 100%' },
                    { id: 'image', label: '🖼️ Ảnh Phủ', desc: 'Dùng ảnh phủ lên' }
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setCoverBlendMode(mode.id)}
                      className={`py-1.5 px-1 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${coverBlendMode === mode.id
                          ? 'bg-purple-500/25 border-purple-400 text-purple-200 ring-1 ring-purple-400 font-bold shadow-sm'
                          : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-750'
                        }`}
                    >
                      <span className="text-[11px] leading-tight">{mode.label}</span>
                      <span className="text-[8px] opacity-70 mt-0.5">{mode.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* ẢNH PHỦ LÊN UI */}
              {coverBlendMode === 'image' && (
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                      <span>🖼️</span> Ảnh Nền Phủ Lên (Cover Image):
                    </label>
                    <span className="text-[10px] text-purple-400 font-medium">Hỗ trợ kéo thả</span>
                  </div>
                  <div className="flex gap-2 items-center">
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayCover(true);
                      }}
                      onDragEnter={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayCover(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayCover(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayCover(false);
                        const file = e.dataTransfer?.files?.[0];
                        if (file && file.type.startsWith('image/')) {
                          processCoverOverlayFile(file);
                        }
                      }}
                      className={`flex-1 p-2.5 rounded-xl border-2 border-dashed transition-all cursor-pointer flex items-center gap-2.5 select-none ${isDraggingOverlayCover
                          ? 'border-purple-400 bg-purple-500/25 ring-4 ring-purple-400/40 scale-[1.02] shadow-lg shadow-purple-500/30 text-purple-200'
                          : 'border-purple-500/40 hover:border-purple-400 bg-purple-950/20 hover:bg-purple-950/40 text-purple-300'
                        }`}
                    >
                      <input type="file" accept="image/*" className="hidden" onChange={handleCoverOverlayUpload} />
                      {isDraggingOverlayCover ? (
                        <div className="w-full text-center text-xs font-bold text-purple-200 py-1 flex items-center justify-center gap-1.5 animate-pulse">
                          <Upload size={16} className="animate-bounce" />
                          <span>✨ Thả ảnh vào đây để nạp Lớp Phủ!</span>
                        </div>
                      ) : (
                        <>
                          {coverOverlayImg ? (
                            <div className="w-8 h-8 rounded-lg bg-slate-950 border border-purple-500/30 p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                              <img src={coverOverlayImg.src} alt="Cover Overlay" className="w-full h-full object-contain" />
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-purple-900/30 border border-purple-500/30 flex items-center justify-center shrink-0">
                              <Upload size={15} className="text-purple-400" />
                            </div>
                          )}
                          <div className="flex flex-col flex-1 min-w-0">
                            <span className="text-xs font-bold text-purple-200 truncate">
                              {coverOverlayImg ? 'Thay Ảnh Nền Phủ' : 'Chọn / Kéo Thả Ảnh Phủ'}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate">
                              Kéo thả ảnh từ máy tính hoặc bấm chọn
                            </span>
                          </div>
                        </>
                      )}
                    </label>
                    {coverOverlayImg && (
                      <button
                        type="button"
                        onClick={handleCoverOverlayClear}
                        className="p-2.5 rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 text-xs cursor-pointer transition-colors shadow-sm shrink-0"
                        title="Xóa ảnh phủ"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  {coverOverlayImg && (
                    <>
                      {/* Tự động giữ tỉ lệ gốc của ảnh phủ */}
                      <div className="flex items-center justify-between bg-purple-950/40 p-2 rounded-lg border border-purple-500/20">
                        <label className="text-[11px] text-purple-200 flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={coverOverlayKeepAspect}
                            onChange={(e) => setCoverOverlayKeepAspect(e.target.checked)}
                            className="accent-purple-500 rounded"
                          />
                          <span>🔒 Giữ tỉ lệ gốc ảnh phủ (Không bị bẹp ngang/dọc)</span>
                        </label>
                      </div>

                      {/* Kích thước tổng thể */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Kích Thước Tổng Thể:</span>
                          <NumberInput
                            value={coverOverlayScale}
                            onChange={setCoverOverlayScale}
                            min={20} max={300} step={1}
                            suffix="%"
                            className="w-16"
                          />
                        </div>
                        <input
                          type="range"
                          min="20"
                          max="300"
                          value={coverOverlayScale}
                          onChange={(e) => setCoverOverlayScale(Number(e.target.value))}
                          className="accent-purple-400 cursor-pointer h-1.5"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>20%</span><span>100% (chuẩn)</span><span>300%</span>
                        </div>
                      </div>

                      {/* Chỉnh Rộng & Cao riêng biệt */}
                      <div className="flex items-center justify-between pt-1">
                        <label className="text-xs text-slate-300 flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={coverOverlayUseCustomDim}
                            onChange={(e) => setCoverOverlayUseCustomDim(e.target.checked)}
                            className="accent-purple-500 rounded"
                          />
                          <span className="font-semibold text-purple-300">📐 Chỉnh Rộng & Cao riêng</span>
                        </label>
                        {coverOverlayUseCustomDim && (
                          <button
                            type="button"
                            onClick={() => { setCoverOverlayScaleX(100); setCoverOverlayScaleY(100); }}
                            className="text-[10px] text-purple-400 hover:text-purple-200 underline cursor-pointer"
                          >
                            Khôi phục 100%
                          </button>
                        )}
                      </div>

                      {coverOverlayUseCustomDim && (
                        <div className="flex flex-col gap-2 p-2.5 bg-slate-950/60 rounded-xl border border-purple-500/30">
                          {/* Chiều Rộng (W) */}
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-xs text-slate-300">
                              <span className="text-purple-200 font-medium">↔️ Chiều Rộng (W):</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleX(prev => Math.max(20, prev - 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-purple-300 rounded border border-slate-700 cursor-pointer"
                                  title="Giảm 5% rộng"
                                >
                                  -5%
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleX(prev => Math.min(300, prev + 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-purple-300 rounded border border-slate-700 cursor-pointer"
                                  title="Tăng 5% rộng"
                                >
                                  +5%
                                </button>
                                <NumberInput
                                  value={coverOverlayScaleX}
                                  onChange={setCoverOverlayScaleX}
                                  min={20} max={300} step={1}
                                  suffix="%"
                                  className="w-16"
                                />
                              </div>
                            </div>
                            <input
                              type="range"
                              min="20"
                              max="300"
                              value={coverOverlayScaleX}
                              onChange={(e) => setCoverOverlayScaleX(Number(e.target.value))}
                              className="accent-purple-400 cursor-pointer h-1.5"
                            />
                            <div className="flex justify-between text-[9px] text-slate-400">
                              <span>20% (hẹp)</span><span>100%</span><span>300% (rộng)</span>
                            </div>
                          </div>

                          {/* Chiều Cao (H) */}
                          <div className="flex flex-col gap-1 pt-1 border-t border-slate-800">
                            <div className="flex items-center justify-between text-xs text-slate-300">
                              <span className="text-purple-200 font-medium">↕️ Chiều Cao (H):</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleY(prev => Math.max(20, prev - 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-purple-300 rounded border border-slate-700 cursor-pointer"
                                  title="Giảm 5% cao"
                                >
                                  -5%
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleY(prev => Math.min(300, prev + 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-purple-300 rounded border border-slate-700 cursor-pointer"
                                  title="Tăng 5% cao"
                                >
                                  +5%
                                </button>
                                <NumberInput
                                  value={coverOverlayScaleY}
                                  onChange={setCoverOverlayScaleY}
                                  min={20} max={300} step={1}
                                  suffix="%"
                                  className="w-16"
                                />
                              </div>
                            </div>
                            <input
                              type="range"
                              min="20"
                              max="300"
                              value={coverOverlayScaleY}
                              onChange={(e) => setCoverOverlayScaleY(Number(e.target.value))}
                              className="accent-purple-400 cursor-pointer h-1.5"
                            />
                            <div className="flex justify-between text-[9px] text-slate-400">
                              <span>20% (thấp)</span><span>100%</span><span>300% (cao)</span>
                            </div>
                          </div>
                        </div>
                      )}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Vị Trí Ngang (X):</span>
                          <NumberInput
                            value={coverOverlayOffsetX}
                            onChange={setCoverOverlayOffsetX}
                            min={-400} max={400} step={1}
                            suffix="px"
                            className="w-16"
                          />
                        </div>
                        <input
                          type="range"
                          min="-400"
                          max="400"
                          value={coverOverlayOffsetX}
                          onChange={(e) => setCoverOverlayOffsetX(Number(e.target.value))}
                          className="accent-purple-400 cursor-pointer h-1.5"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Vị Trí Dọc (Y):</span>
                          <NumberInput
                            value={coverOverlayOffsetY}
                            onChange={setCoverOverlayOffsetY}
                            min={-400} max={400} step={1}
                            suffix="px"
                            className="w-16"
                          />
                        </div>
                        <input
                          type="range"
                          min="-400"
                          max="400"
                          value={coverOverlayOffsetY}
                          onChange={(e) => setCoverOverlayOffsetY(Number(e.target.value))}
                          className="accent-purple-400 cursor-pointer h-1.5"
                        />
                      </div>
                      {/* BỘ NÚT ĐIỀU HƯỚNG VỊ TRÍ ẢNH PHỦ (D-PAD) */}
                      <div className="flex flex-col gap-2 p-2 bg-slate-950/60 rounded-xl border border-purple-500/30">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-purple-300 flex items-center gap-1.5">
                            <span>🕹️</span> Nút Điều Hướng Vị Trí:
                          </span>
                          <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded border border-slate-700">
                            {[1, 5, 10, 20].map((step) => (
                              <button
                                key={step}
                                type="button"
                                onClick={() => setOverlayMoveStep(step)}
                                className={`px-1.5 py-0.5 text-[9px] font-mono rounded transition-colors cursor-pointer ${overlayMoveStep === step
                                    ? 'bg-purple-600 text-white font-bold shadow'
                                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                                  }`}
                              >
                                {step}px
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Cụm phím điều hướng D-Pad */}
                        <div className="flex items-center justify-center py-0.5">
                          <div className="grid grid-cols-3 gap-1.5 w-36">
                            {/* Hàng 1: Nút Lên */}
                            <div />
                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetY((prev) => Math.max(-400, prev - overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-purple-600/40 border border-slate-700 hover:border-purple-400 text-purple-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Lên ${overlayMoveStep}px (Phím ↑)`}
                            >
                              <span className="text-sm font-bold">▲</span>
                            </button>
                            <div />

                            {/* Hàng 2: Trái | Giữa (Reset) | Phải */}
                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetX((prev) => Math.max(-400, prev - overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-purple-600/40 border border-slate-700 hover:border-purple-400 text-purple-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Trái ${overlayMoveStep}px (Phím ←)`}
                            >
                              <span className="text-sm font-bold">◄</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => { setCoverOverlayOffsetX(0); setCoverOverlayOffsetY(0); }}
                              className="h-8 flex flex-col items-center justify-center rounded-lg bg-slate-850 hover:bg-slate-750 border border-slate-700 text-slate-400 hover:text-white active:scale-95 transition-all cursor-pointer"
                              title="Khớp chuẩn vị trí theo ảnh nhân vật"
                            >
                              <RotateCcw size={12} />
                              <span className="text-[8px] mt-0.5 font-mono">Gốc</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetX((prev) => Math.min(400, prev + overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-purple-600/40 border border-slate-700 hover:border-purple-400 text-purple-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Phải ${overlayMoveStep}px (Phím →)`}
                            >
                              <span className="text-sm font-bold">►</span>
                            </button>

                            {/* Hàng 3: Nút Xuống */}
                            <div />
                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetY((prev) => Math.min(400, prev + overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-purple-600/40 border border-slate-700 hover:border-purple-400 text-purple-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Xuống ${overlayMoveStep}px (Phím ↓)`}
                            >
                              <span className="text-sm font-bold">▼</span>
                            </button>
                            <div />
                          </div>
                        </div>

                        <div className="text-[9px] text-slate-400 text-center flex items-center justify-center gap-1.5 pt-0.5">
                          <span>Phím <kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">↑</kbd><kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">↓</kbd><kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">←</kbd><kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">→</kbd></span>
                          <span className="text-slate-500">•</span>
                          <span>Giữ <kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">Shift</kbd> = 10px</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setCoverOverlayScale(100);
                          setCoverOverlayScaleX(100);
                          setCoverOverlayScaleY(100);
                          setCoverOverlayOffsetX(0);
                          setCoverOverlayOffsetY(0);
                        }}
                        className="py-1 px-2 text-[10px] rounded border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                      >
                        🔄 Khớp vị trí & kích thước ảnh gốc
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowOriginalImage(!showOriginalImage)}
                        className={`w-full py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm ${showOriginalImage
                            ? 'bg-amber-500/25 text-amber-300 border-amber-400 ring-1 ring-amber-400/40 shadow-amber-500/20'
                            : 'bg-slate-800 text-slate-300 border-slate-600 hover:text-white hover:bg-slate-700'
                          }`}
                      >
                        {showOriginalImage ? <EyeOff size={14} /> : <Eye size={14} />}
                        <span>{showOriginalImage ? '👁️ Đang hiện ảnh gốc (Bấm để ẩn)' : '👁️ Hiện ảnh gốc mọi lúc (Để so khớp)'}</span>
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* ĐỘ ĐẬM LỚP PHỦ */}
              <div className="flex flex-col gap-1 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Độ Đậm Hiệu Ứng (Opacity):</span>
                  <NumberInput
                    value={coverOpacity}
                    onChange={setCoverOpacity}
                    min={10} max={100} step={1}
                    suffix="%"
                    className="w-16"
                  />
                </div>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={coverOpacity}
                  onChange={(e) => setCoverOpacity(Number(e.target.value))}
                  className="accent-purple-400 cursor-pointer h-1.5"
                />
                <div className="flex justify-between text-[9px] text-slate-400">
                  <span>Mờ (10%)</span>
                  <span>Kín 100% (Che chuẩn)</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MÀU NỀN BÓNG & LỚP PHỦ (CHỈ Ở CHẾ ĐỘ SOI ĐÈN) */}
          {gameMode === 'reveal' && activeSection === 'shadowStyle' && (
            <div className="bg-slate-900/60 rounded-xl border border-purple-500/30 p-3.5 flex flex-col gap-3.5 shadow-sm shrink-0">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-base">🎭</span>
                  <span className="text-xs font-bold text-purple-300">Màu Nền Bóng & Lớp Phủ</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div
                    className="w-3.5 h-3.5 rounded-full border border-slate-500 shadow-sm flex items-center justify-center overflow-hidden"
                    style={{
                      backgroundColor: shadowStyle === 'image' ? 'transparent' : shadowStyle === 'custom-color' ? customShadowColor : '#000000'
                    }}
                  >
                    {shadowStyle === 'image' && <span className="text-[10px]">🖼️</span>}
                  </div>
                  <span className="text-[10px] text-purple-300 font-medium">
                    {shadowStyle === 'image' ? 'Ảnh phủ' : 'Bóng màu'}
                  </span>
                </div>
              </div>
              {/* TAB CHUYỂN ĐỔI: BÓNG MÀU / HỌA TIẾT vs DÙNG ẢNH PHỦ */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/70 rounded-xl border border-slate-700/80">
                <button
                  type="button"
                  onClick={() => {
                    if (shadowStyle === 'image') setShadowStyle('pure-black');
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${shadowStyle !== 'image'
                      ? 'bg-sky-500/25 border border-sky-400 text-sky-200 shadow-sm ring-1 ring-sky-400'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                >
                  <span>🎨</span> Bóng Màu
                </button>
                <button
                  type="button"
                  onClick={() => setShadowStyle('image')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${shadowStyle === 'image'
                      ? 'bg-sky-500/25 border border-sky-400 text-sky-200 shadow-sm ring-1 ring-sky-400'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                >
                  <span>🖼️</span> Dùng Ảnh Phủ
                </button>
              </div>

              {shadowStyle !== 'image' ? (
                <ShadowStyleSettingsControl
                  shadowStyle={shadowStyle}
                  setShadowStyle={setShadowStyle}
                  shadowPattern={shadowPattern}
                  setShadowPattern={setShadowPattern}
                  customShadowColor={customShadowColor}
                  setCustomShadowColor={setCustomShadowColor}
                  shadowOpacity={shadowOpacity}
                  setShadowOpacity={setShadowOpacity}
                  themeColor="sky"
                />
              ) : (
                /* CÁC ĐIỀU KHIỂN ẢNH PHỦ (LÀM GIỐNG BÊN PHỦ MÀU CHE ẢNH) */
                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                      <span>🖼️</span> Ảnh Nền Phủ Lên (Cover Image):
                    </label>
                    <span className="text-[10px] text-sky-400 font-medium">Hỗ trợ kéo thả</span>
                  </div>
                  <div className="flex gap-2 items-center">
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayReveal(true);
                      }}
                      onDragEnter={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayReveal(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayReveal(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingOverlayReveal(false);
                        const file = e.dataTransfer?.files?.[0];
                        if (file && file.type.startsWith('image/')) {
                          processCoverOverlayFile(file);
                        }
                      }}
                      className={`flex-1 p-2.5 rounded-xl border-2 border-dashed transition-all cursor-pointer flex items-center gap-2.5 select-none ${isDraggingOverlayReveal
                          ? 'border-sky-400 bg-sky-500/25 ring-4 ring-sky-400/40 scale-[1.02] shadow-lg shadow-sky-500/30 text-sky-200'
                          : 'border-sky-500/40 hover:border-sky-400 bg-sky-950/20 hover:bg-sky-950/40 text-sky-300'
                        }`}
                    >
                      <input type="file" accept="image/*" className="hidden" onChange={handleCoverOverlayUpload} />
                      {isDraggingOverlayReveal ? (
                        <div className="w-full text-center text-xs font-bold text-sky-200 py-1 flex items-center justify-center gap-1.5 animate-pulse">
                          <Upload size={16} className="animate-bounce" />
                          <span>✨ Thả ảnh vào đây để nạp Lớp Phủ!</span>
                        </div>
                      ) : (
                        <>
                          {coverOverlayImg ? (
                            <div className="w-8 h-8 rounded-lg bg-slate-950 border border-sky-500/30 p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                              <img src={coverOverlayImg.src} alt="Cover Overlay" className="w-full h-full object-contain" />
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-sky-900/30 border border-sky-500/30 flex items-center justify-center shrink-0">
                              <Upload size={15} className="text-sky-400" />
                            </div>
                          )}
                          <div className="flex flex-col flex-1 min-w-0">
                            <span className="text-xs font-bold text-sky-200 truncate">
                              {coverOverlayImg ? 'Thay Ảnh Nền Phủ' : 'Chọn / Kéo Thả Ảnh Phủ'}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate">
                              Kéo thả ảnh từ máy tính hoặc bấm chọn
                            </span>
                          </div>
                        </>
                      )}
                    </label>
                    {coverOverlayImg && (
                      <button
                        type="button"
                        onClick={handleCoverOverlayClear}
                        className="p-2.5 rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 text-xs cursor-pointer transition-colors shadow-sm shrink-0"
                        title="Xóa ảnh phủ"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  {coverOverlayImg && (
                    <>
                      {/* Tự động giữ tỉ lệ gốc của ảnh phủ */}
                      <div className="flex items-center justify-between bg-sky-950/40 p-2 rounded-lg border border-sky-500/20">
                        <label className="text-[11px] text-sky-200 flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={coverOverlayKeepAspect}
                            onChange={(e) => setCoverOverlayKeepAspect(e.target.checked)}
                            className="accent-sky-500 rounded"
                          />
                          <span>🔒 Giữ tỉ lệ gốc ảnh phủ (Không bị bẹp ngang/dọc)</span>
                        </label>
                      </div>

                      {/* Kích thước tổng thể */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Kích Thước Tổng Thể:</span>
                          <NumberInput
                            value={coverOverlayScale}
                            onChange={setCoverOverlayScale}
                            min={20} max={300} step={1}
                            suffix="%"
                            className="w-16"
                          />
                        </div>
                        <input
                          type="range"
                          min="20"
                          max="300"
                          value={coverOverlayScale}
                          onChange={(e) => setCoverOverlayScale(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer h-1.5"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>20%</span><span>100% (chuẩn)</span><span>300%</span>
                        </div>
                      </div>

                      {/* Chỉnh Rộng & Cao riêng biệt */}
                      <div className="flex items-center justify-between pt-1">
                        <label className="text-xs text-slate-300 flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={coverOverlayUseCustomDim}
                            onChange={(e) => setCoverOverlayUseCustomDim(e.target.checked)}
                            className="accent-sky-500 rounded"
                          />
                          <span className="font-semibold text-sky-300">📐 Chỉnh Rộng & Cao riêng</span>
                        </label>
                        {coverOverlayUseCustomDim && (
                          <button
                            type="button"
                            onClick={() => { setCoverOverlayScaleX(100); setCoverOverlayScaleY(100); }}
                            className="text-[10px] text-sky-400 hover:text-sky-200 underline cursor-pointer"
                          >
                            Khôi phục 100%
                          </button>
                        )}
                      </div>

                      {coverOverlayUseCustomDim && (
                        <div className="flex flex-col gap-2 p-2.5 bg-slate-950/60 rounded-xl border border-sky-500/30">
                          {/* Chiều Rộng (W) */}
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-xs text-slate-300">
                              <span className="text-sky-200 font-medium">↔️ Chiều Rộng (W):</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleX(prev => Math.max(20, prev - 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-sky-300 rounded border border-slate-700 cursor-pointer"
                                  title="Giảm 5% rộng"
                                >
                                  -5%
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleX(prev => Math.min(300, prev + 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-sky-300 rounded border border-slate-700 cursor-pointer"
                                  title="Tăng 5% rộng"
                                >
                                  +5%
                                </button>
                                <NumberInput
                                  value={coverOverlayScaleX}
                                  onChange={setCoverOverlayScaleX}
                                  min={20} max={300} step={1}
                                  suffix="%"
                                  className="w-16"
                                />
                              </div>
                            </div>
                            <input
                              type="range"
                              min="20"
                              max="300"
                              value={coverOverlayScaleX}
                              onChange={(e) => setCoverOverlayScaleX(Number(e.target.value))}
                              className="accent-sky-400 cursor-pointer h-1.5"
                            />
                            <div className="flex justify-between text-[9px] text-slate-400">
                              <span>20% (hẹp)</span><span>100%</span><span>300% (rộng)</span>
                            </div>
                          </div>

                          {/* Chiều Cao (H) */}
                          <div className="flex flex-col gap-1 pt-1 border-t border-slate-800">
                            <div className="flex items-center justify-between text-xs text-slate-300">
                              <span className="text-sky-200 font-medium">↕️ Chiều Cao (H):</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleY(prev => Math.max(20, prev - 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-sky-300 rounded border border-slate-700 cursor-pointer"
                                  title="Giảm 5% cao"
                                >
                                  -5%
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCoverOverlayScaleY(prev => Math.min(300, prev + 5))}
                                  className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 text-sky-300 rounded border border-slate-700 cursor-pointer"
                                  title="Tăng 5% cao"
                                >
                                  +5%
                                </button>
                                <NumberInput
                                  value={coverOverlayScaleY}
                                  onChange={setCoverOverlayScaleY}
                                  min={20} max={300} step={1}
                                  suffix="%"
                                  className="w-16"
                                />
                              </div>
                            </div>
                            <input
                              type="range"
                              min="20"
                              max="300"
                              value={coverOverlayScaleY}
                              onChange={(e) => setCoverOverlayScaleY(Number(e.target.value))}
                              className="accent-sky-400 cursor-pointer h-1.5"
                            />
                            <div className="flex justify-between text-[9px] text-slate-400">
                              <span>20% (thấp)</span><span>100%</span><span>300% (cao)</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Offset X */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Vị Trí Ngang (X):</span>
                          <NumberInput
                            value={coverOverlayOffsetX}
                            onChange={setCoverOverlayOffsetX}
                            min={-400} max={400} step={1}
                            suffix="px"
                            className="w-16"
                          />
                        </div>
                        <input
                          type="range"
                          min="-400"
                          max="400"
                          value={coverOverlayOffsetX}
                          onChange={(e) => setCoverOverlayOffsetX(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer h-1.5"
                        />
                      </div>

                      {/* Offset Y */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Vị Trí Dọc (Y):</span>
                          <NumberInput
                            value={coverOverlayOffsetY}
                            onChange={setCoverOverlayOffsetY}
                            min={-400} max={400} step={1}
                            suffix="px"
                            className="w-16"
                          />
                        </div>
                        <input
                          type="range"
                          min="-400"
                          max="400"
                          value={coverOverlayOffsetY}
                          onChange={(e) => setCoverOverlayOffsetY(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer h-1.5"
                        />
                      </div>

                      {/* D-Pad điều hướng */}
                      <div className="flex flex-col gap-2 p-2 bg-slate-950/60 rounded-xl border border-sky-500/30">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                            <span>🕹️</span> Nút Điều Hướng Vị Trí:
                          </span>
                          <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded border border-slate-700">
                            {[1, 5, 10, 20].map((step) => (
                              <button
                                key={step}
                                type="button"
                                onClick={() => setOverlayMoveStep(step)}
                                className={`px-1.5 py-0.5 text-[9px] font-mono rounded transition-colors cursor-pointer ${overlayMoveStep === step
                                    ? 'bg-sky-600 text-white font-bold shadow'
                                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                                  }`}
                              >
                                {step}px
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-center py-0.5">
                          <div className="grid grid-cols-3 gap-1.5 w-36">
                            <div />
                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetY((prev) => Math.max(-400, prev - overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Lên ${overlayMoveStep}px (Phím ↑)`}
                            >
                              <span className="text-sm font-bold">▲</span>
                            </button>
                            <div />

                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetX((prev) => Math.max(-400, prev - overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Trái ${overlayMoveStep}px (Phím ←)`}
                            >
                              <span className="text-sm font-bold">◄</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => { setCoverOverlayOffsetX(0); setCoverOverlayOffsetY(0); }}
                              className="h-8 flex flex-col items-center justify-center rounded-lg bg-slate-850 hover:bg-slate-750 border border-slate-700 text-slate-400 hover:text-white active:scale-95 transition-all cursor-pointer"
                              title="Khớp chuẩn vị trí theo ảnh nhân vật"
                            >
                              <RotateCcw size={12} />
                              <span className="text-[8px] mt-0.5 font-mono">Gốc</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetX((prev) => Math.min(400, prev + overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Phải ${overlayMoveStep}px (Phím →)`}
                            >
                              <span className="text-sm font-bold">►</span>
                            </button>

                            <div />
                            <button
                              type="button"
                              onClick={() => setCoverOverlayOffsetY((prev) => Math.min(400, prev + overlayMoveStep))}
                              className="h-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-sky-600/40 border border-slate-700 hover:border-sky-400 text-sky-300 active:scale-95 transition-all shadow-sm cursor-pointer"
                              title={`Dịch Xuống ${overlayMoveStep}px (Phím ↓)`}
                            >
                              <span className="text-sm font-bold">▼</span>
                            </button>
                            <div />
                          </div>
                        </div>

                        <div className="text-[9px] text-slate-400 text-center flex items-center justify-center gap-1.5 pt-0.5">
                          <span>Phím <kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">↑</kbd><kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">↓</kbd><kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">←</kbd><kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">→</kbd></span>
                          <span className="text-slate-500">•</span>
                          <span>Giữ <kbd className="px-1 py-0.5 bg-slate-850 rounded border border-slate-700 text-slate-300">Shift</kbd> = 10px</span>
                        </div>
                      </div>

                      {/* Nút đặt lại */}
                      <button
                        type="button"
                        onClick={() => {
                          setCoverOverlayScale(100);
                          setCoverOverlayScaleX(100);
                          setCoverOverlayScaleY(100);
                          setCoverOverlayOffsetX(0);
                          setCoverOverlayOffsetY(0);
                        }}
                        className="py-1 px-2 text-[10px] rounded border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                      >
                        🔄 Khớp vị trí & kích thước ảnh gốc
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowOriginalImage(!showOriginalImage)}
                        className={`w-full py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm ${showOriginalImage
                            ? 'bg-amber-500/25 text-amber-300 border-amber-400 ring-1 ring-amber-400/40 shadow-amber-500/20'
                            : 'bg-slate-800 text-slate-300 border-slate-600 hover:text-white hover:bg-slate-700'
                          }`}
                      >
                        {showOriginalImage ? <EyeOff size={14} /> : <Eye size={14} />}
                        <span>{showOriginalImage ? '👁️ Đang hiện ảnh gốc (Bấm để ẩn)' : '👁️ Hiện ảnh gốc mọi lúc (Để so khớp)'}</span>
                      </button>

                      {/* Độ đậm */}
                      <div className="flex flex-col gap-1 pt-2 border-t border-slate-800/80">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Độ Đậm Hiệu Ứng (Opacity):</span>
                          <NumberInput
                            value={coverOpacity}
                            onChange={setCoverOpacity}
                            min={10} max={100} step={1}
                            suffix="%"
                            className="w-16"
                          />
                        </div>
                        <input
                          type="range"
                          min="10"
                          max="100"
                          value={coverOpacity}
                          onChange={(e) => setCoverOpacity(Number(e.target.value))}
                          className="accent-sky-400 cursor-pointer h-1.5"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>Mờ (10%)</span>
                          <span>Kín 100% (Che chuẩn)</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            <div className="mt-2 pt-2.5 border-t border-slate-800 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setEnableBluePanel((v) => !v)}
                className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-between cursor-pointer transition-all ${
                  enableBluePanel
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span>🟦</span> Nền xanh sau nhân vật (giống Tách Que)
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900/80">
                  {enableBluePanel ? 'Đang bật' : 'Tắt'}
                </span>
              </button>

              {enableBluePanel && (
                <div className="bg-slate-950/60 border border-sky-500/30 rounded-xl p-2.5 flex flex-col gap-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-300">Màu khung nền</span>
                    <div className="flex items-center gap-1.5">
                      {['#0585ce', '#0f766e', '#15803d', '#b45309', '#be123c', '#6d28d9', '#1e293b'].map((clr) => (
                        <button
                          key={clr}
                          type="button"
                          onClick={() => {
                            setBluePanel((p) => ({ ...p, color: clr }));
                            setBlueBgImage(null);
                            removeLocalImage('flashlight_blue_bg_img');
                          }}
                          className={`w-5 h-5 rounded-full border cursor-pointer ${
                            !blueBgImage && bluePanel.color.toLowerCase() === clr ? 'ring-2 ring-white border-white' : 'border-slate-500'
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
                          removeLocalImage('flashlight_blue_bg_img');
                        }}
                        className="w-6 h-6 rounded bg-transparent border border-slate-600 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-1.5 rounded-xl border border-dashed border-slate-700 bg-slate-900/50">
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
                          const url = await saveLocalImage('flashlight_blue_bg_img', file);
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
                          removeLocalImage('flashlight_blue_bg_img');
                        }}
                        className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 text-slate-300 hover:text-rose-300 font-bold cursor-pointer shrink-0"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  {blueBgImage && (
                    <div className="flex flex-col gap-1 text-slate-300">
                      <div className="flex justify-between text-[11px]">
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
                      removeLocalImage('flashlight_blue_bg_img');
                    }}
                  />
                  <BluePanelFrameSettings value={bluePanel} onChange={setBluePanel} />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1 text-slate-300">
                      <div className="flex items-center justify-between gap-1">
                        <span>Rộng (px)</span>
                        <NumberInput
                          value={bluePanel.width}
                          onChange={(v) => setBluePanel((p) => ({ ...p, width: Math.max(20, Math.min(540, v)) }))}
                          min={20}
                          max={540}
                          className="w-14 text-center bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-sky-300 font-bold"
                        />
                      </div>
                      <input
                        type="range"
                        min="20"
                        max="540"
                        value={bluePanel.width}
                        onChange={(e) => setBluePanel((p) => ({ ...p, width: Number(e.target.value) }))}
                        className="accent-sky-400 cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-col gap-1 text-slate-300">
                      <div className="flex items-center justify-between gap-1">
                        <span>Cao (px)</span>
                        <NumberInput
                          value={bluePanel.height}
                          onChange={(v) => setBluePanel((p) => ({ ...p, height: Math.max(20, Math.min(960, v)) }))}
                          min={20}
                          max={960}
                          className="w-14 text-center bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-sky-300 font-bold"
                        />
                      </div>
                      <input
                        type="range"
                        min="20"
                        max="960"
                        value={bluePanel.height}
                        onChange={(e) => setBluePanel((p) => ({ ...p, height: Number(e.target.value) }))}
                        className="accent-sky-400 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 items-center">
                    <div className="flex flex-col gap-1 text-slate-300">
                      <div className="flex items-center justify-between gap-1">
                        <span>X</span>
                        <NumberInput
                          value={bluePanel.x}
                          onChange={(v) => setBluePanel((p) => ({ ...p, x: Math.max(-270, Math.min(270, v)) }))}
                          min={-270}
                          max={270}
                          className="w-14 text-center bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-amber-300 font-bold"
                        />
                      </div>
                      <input
                        type="range"
                        min="-270"
                        max="270"
                        value={bluePanel.x}
                        onChange={(e) => setBluePanel((p) => ({ ...p, x: Number(e.target.value) }))}
                        className="accent-amber-400 cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-col gap-1 text-slate-300">
                      <div className="flex items-center justify-between gap-1">
                        <span>Y</span>
                        <NumberInput
                          value={bluePanel.y}
                          onChange={(v) => setBluePanel((p) => ({ ...p, y: Math.max(-480, Math.min(480, v)) }))}
                          min={-480}
                          max={480}
                          className="w-14 text-center bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-amber-300 font-bold"
                        />
                      </div>
                      <input
                        type="range"
                        min="-480"
                        max="480"
                        value={bluePanel.y}
                        onChange={(e) => setBluePanel((p) => ({ ...p, y: Number(e.target.value) }))}
                        className="accent-amber-400 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setLayoutEditMode((m) => (m === 'bluePanel' ? null : 'bluePanel'))}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        activeLayoutEdit === 'bluePanel'
                          ? 'bg-sky-500 text-slate-950 border-sky-300'
                          : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border-sky-500/40'
                      }`}
                    >
                      {activeLayoutEdit === 'bluePanel' ? '✓ Xong chỉnh nền' : '✋ Kéo & đổi cỡ trên sân khấu'}
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setBluePanel((p) => ({ ...p, x: 0, y: 0 }))}
                        className="text-[11px] text-slate-300 hover:text-white hover:underline cursor-pointer"
                      >
                        Căn giữa
                      </button>
                      <button
                        type="button"
                        onClick={() => setBluePanel((p) => ({ ...p, width: 410, height: 575, x: 0, y: 120 }))}
                        className="text-[11px] text-sky-300 hover:underline cursor-pointer"
                      >
                        Mặc định (410×575)
                      </button>
                    </div>
                  </div>
                  <BluePanelCornerTextSettings value={cornerText} onChange={setCornerText} />
                </div>
              )}
            </div>
            </div>
          )}

          {/* TAB 4: PHỤ TRỢ (CON TRỎ & DẤU HỎI ?) */}
          {(activeSection === 'extras' || activeSection === 'pointer' || activeSection === 'questionMarks') && (
            <div className="flex flex-col gap-3 shrink-0">
              {/* CON TRỎ BÀN TAY / EMOJI */}
              <PointerSettingsControl
                isOpen={pointerAccordionOpen}
                onToggle={() => setPointerAccordionOpen(!pointerAccordionOpen)}
                isAccordion={true}
                pointerEmoji={pointerEmoji}
                setPointerEmoji={setPointerEmoji}
                pointerSize={handSize}
                setPointerSize={setHandSize}
                pointerRotation={pointerRotation}
                setPointerRotation={setPointerRotation}
                pointerOffsetX={pointerOffsetX}
                setPointerOffsetX={setPointerOffsetX}
                pointerOffsetY={pointerOffsetY}
                setPointerOffsetY={setPointerOffsetY}
                pointerAnchor={pointerAnchor}
                setPointerAnchor={setPointerAnchor}
                enablePointer={enablePointer}
                setEnablePointer={setEnablePointer}
                lockPointerToCenter={lockPointerToCenter}
                setLockPointerToCenter={setLockPointerToCenter}
                themeColor="amber"
              />

              {/* DẤU HỎI CHẤM TRÊN BÓNG ĐEN (?) */}
              <div className="bg-slate-900/60 rounded-xl border border-rose-500/30 overflow-hidden shadow-sm shrink-0">
                <button
                  type="button"
                  onClick={() => setQmAccordionOpen(!qmAccordionOpen)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between bg-slate-800/80 hover:bg-slate-750 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base text-rose-400 font-black">❓</span>
                    <span className="text-xs font-bold text-rose-300">Dấu Hỏi Chấm (?) Trên Bóng</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${enableQuestionMarks ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-700 text-slate-400'}`}>
                      {enableQuestionMarks ? `${questionMarks.length} dấu` : 'Tắt'}
                    </span>
                    {qmAccordionOpen ? <ChevronUp size={15} className="text-slate-400" /> : <ChevronDown size={15} className="text-slate-400" />}
                  </div>
                </button>

                {qmAccordionOpen && (
                  <div className="p-3.5 border-t border-slate-800">
                    <QuestionMarkSettingsControl
                      enableQuestionMarks={enableQuestionMarks}
                      setEnableQuestionMarks={setEnableQuestionMarks}
                      questionMarks={questionMarks}
                      setQuestionMarksWithHistory={setQuestionMarksWithHistory}
                      canUndo={qmHistoryIndex > 0}
                      canRedo={qmHistoryIndex < qmHistory.length - 1}
                      onUndo={handleUndoQm}
                      onRedo={handleRedoQm}
                      qmColor={qmColor}
                      setQmColor={setQmColor}
                      qmDefaultSize={qmDefaultSize}
                      setQmDefaultSize={setQmDefaultSize}
                      qmRandomColor={qmRandomColor}
                      setQmRandomColor={setQmRandomColor}
                      qmRandomSize={qmRandomSize}
                      setQmRandomSize={setQmRandomSize}
                      qmMinSize={qmMinSize}
                      setQmMinSize={setQmMinSize}
                      qmMaxSize={qmMaxSize}
                      setQmMaxSize={setQmMaxSize}
                      qmBgShape={qmBgShape}
                      setQmBgShape={setQmBgShape}
                      qmBgColor={qmBgColor}
                      setQmBgColor={setQmBgColor}
                      qmBgOpacity={qmBgOpacity}
                      setQmBgOpacity={setQmBgOpacity}
                      qmBgScale={qmBgScale}
                      setQmBgScale={setQmBgScale}
                      isPlacingQm={isPlacingQm}
                      setIsPlacingQm={setIsPlacingQm}
                      onClearAll={handleClearAllQm}
                      themeColor="rose"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Nút Reset: Xóa Hết Hình Ảnh & Dấu ? */}
          <button
            type="button"
            onClick={handleResetSettings}
            className="mt-2 p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 hover:border-slate-600 font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-98 shrink-0"
            title="Xóa hết hình ảnh và dấu ? trên sân khấu, giữ nguyên toàn bộ thông số đèn pin"
          >
            <RotateCcw size={15} className="text-amber-400" /> Reset (Xóa Ảnh & Dấu ?)
          </button>

        </div>
      )}

      {/* KHUNG HIỂN THỊ KHU VỰC SÂN KHẤU (LUÔN LUÔN HIỂN THỊ GIỐNG KHI ĐANG CHẠY) */}
      <div
        ref={stageWrapperRef}
        className={`flex items-center justify-center overflow-hidden ${is916Mode ? 'fixed inset-0 w-full h-[100dvh] z-50 bg-slate-950 pt-[max(28px,env(safe-area-inset-top))] md:pt-[env(safe-area-inset-top)]' : 'flex-1 min-h-0 w-full relative bg-slate-950 p-1.5 sm:p-4'
          }`}
      >
        {/* NÚT THOÁT CHẾ ĐỘ KHỞI CHẠY DÀNH CHO MOBILE / IPAD (KHÔNG CÓ PHÍM ESC) */}
        {is916Mode && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIs916Mode(false);
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              setIs916Mode(false);
            }}
            className="hidden [@media(pointer:coarse)]:flex fixed top-[max(32px,calc(env(safe-area-inset-top)+8px))] md:top-[max(12px,calc(env(safe-area-inset-top)+8px))] right-3 z-[60] p-2 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white border border-white/20 backdrop-blur-sm opacity-25 hover:opacity-100 active:opacity-100 transition-opacity cursor-pointer items-center justify-center shadow-lg"
            title="Thoát chế độ Khởi Chạy (hoặc nhấn ESC trên PC)"
            aria-label="Thoát"
          >
            <X size={15} />
          </button>
        )}

        {/* CONTAINER KHUNG NỀN SÂN KHẤU (KÍCH THƯỚC BẰNG 100% VỚI PHẦN CANVAS) */}
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={handleStageClick}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingStage(true);
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setIsDraggingStage(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
              setIsDraggingStage(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingStage(false);
            const file = e.dataTransfer?.files?.[0];
            if (file && file.type.startsWith('image/')) {
              if (stageDropTarget === 'overlay') {
                processCoverOverlayFile(file);
              } else {
                processCharacterFile(file);
              }
            }
          }}
          className={`relative overflow-hidden ${activeLayoutEdit ? 'cursor-default' : 'cursor-none'} touch-none select-none ${is916Mode
            ? 'w-full h-full bg-white flex items-center justify-center'
            : 'transition-all duration-300 bg-white rounded-2xl border border-slate-700 shadow-2xl flex items-center justify-center'
            }`}
          style={is916Mode ? undefined : {
            width: `${Math.round((isPortraitStage ? 540 : 960) * stageScale)}px`,
            height: `${Math.round((isPortraitStage ? 960 : 540) * stageScale)}px`
          }}
        >
          {/* LỚP PHỦ HƯỚNG DẪN KÉO THẢ FILE TRỰC TIẾP LÊN SÂN KHẤU */}
          {isDraggingStage && (
            <div className="absolute inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 border-4 border-dashed border-sky-400 animate-fade-in pointer-events-auto">
              {isCoverImageMode ? (
                <div className="grid grid-cols-2 gap-4 w-full h-full max-w-2xl">
                  {/* Nửa trái: Thả làm ảnh nhân vật */}
                  <div
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setStageDropTarget('character'); }}
                    className={`flex flex-col items-center justify-center gap-3 p-6 rounded-2xl border-2 border-dashed transition-all cursor-pointer ${stageDropTarget === 'character'
                        ? 'border-emerald-400 bg-emerald-500/20 ring-4 ring-emerald-400/40 scale-102 shadow-2xl shadow-emerald-500/30'
                        : 'border-slate-700 bg-slate-900/60 opacity-70 hover:opacity-100'
                      }`}
                  >
                    <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 flex items-center justify-center text-3xl shadow">
                      👤
                    </div>
                    <span className="text-base font-bold text-emerald-300 text-center">
                      Thả vào đây: Đổi Ảnh Nhân Vật Gốc
                    </span>
                    <span className="text-xs text-slate-300 text-center">
                      Tự động căn chuẩn khít 100% nhân vật trên sân khấu
                    </span>
                  </div>

                  {/* Nửa phải: Thả làm ảnh nền phủ */}
                  <div
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setStageDropTarget('overlay'); }}
                    className={`flex flex-col items-center justify-center gap-3 p-6 rounded-2xl border-2 border-dashed transition-all cursor-pointer ${stageDropTarget === 'overlay'
                        ? 'border-purple-400 bg-purple-500/20 ring-4 ring-purple-400/40 scale-102 shadow-2xl shadow-purple-500/30'
                        : 'border-slate-700 bg-slate-900/60 opacity-70 hover:opacity-100'
                      }`}
                  >
                    <div className="w-16 h-16 rounded-2xl bg-purple-500/20 flex items-center justify-center text-3xl shadow">
                      🖼️
                    </div>
                    <span className="text-base font-bold text-purple-300 text-center">
                      Thả vào đây: Đổi Ảnh Nền Phủ (Overlay)
                    </span>
                    <span className="text-xs text-slate-300 text-center">
                      Áp dụng làm lớp ảnh phủ phía trên để soi đèn hé lộ
                    </span>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => { e.preventDefault(); setStageDropTarget('character'); }}
                  className="flex flex-col items-center justify-center gap-3 p-8 rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-500/20 ring-4 ring-emerald-400/40 shadow-2xl shadow-emerald-500/30"
                >
                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 flex items-center justify-center text-3xl shadow animate-bounce">
                    👤
                  </div>
                  <span className="text-lg font-bold text-emerald-300 text-center">
                    ✨ Thả ảnh vào đây để nạp Ảnh Nhân Vật Gốc!
                  </span>
                  <span className="text-xs text-slate-300 text-center">
                    Hỗ trợ file PNG trong suốt, JPG, WebP. Tự động căn vừa khít 100%
                  </span>
                </div>
              )}
            </div>
          )}
          {/* BANNER HƯỚNG DẪN KHI ĐANG BẬT CHẾ ĐỘ ĐẶT DẤU HỎI ? */}
          {isPlacingQm && !is916Mode && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-rose-950/90 text-rose-200 text-xs font-semibold px-4 py-2 rounded-full border border-rose-500/50 shadow-2xl backdrop-blur-sm z-40 pointer-events-none flex items-center gap-2">
              <span className="animate-ping w-2 h-2 rounded-full bg-rose-400"></span>
              <span>Đang bật chế độ đặt dấu <b>?</b>: Nhấp lên vị trí bóng đen để thêm, nhấp vào dấu <b>?</b> đã có để xóa</span>
            </div>
          )}

          {/* BANNER THÔNG BÁO KHI ĐANG CỐ ĐỊNH CON TRỎ Ở TÂM */}
          {lockPointerToCenter && !is916Mode && !isPlacingQm && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-amber-950/90 text-amber-200 text-xs font-semibold px-3.5 py-1.5 rounded-full border border-amber-500/50 shadow-2xl backdrop-blur-sm z-40 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
              <span>Đang cố định con trỏ ở tâm</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setLockPointerToCenter(false); }}
                className="ml-1 text-[10px] px-2 py-0.5 bg-amber-800 hover:bg-amber-700 text-white rounded cursor-pointer transition-colors"
                title="Bấm để mở khóa theo chuột"
              >
                Mở khóa
              </button>
            </div>
          )}

          {/* BANNER THÔNG BÁO KHI ĐANG BẬT HIỆN ẢNH GỐC ĐỂ CĂN CHỈNH */}
          {showOriginalImage && !is916Mode && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-amber-950/95 text-amber-200 text-xs font-semibold px-4 py-1.5 rounded-full border border-amber-500/60 shadow-2xl backdrop-blur-sm z-40 flex items-center gap-2">
              <Eye size={14} className="text-amber-400 animate-pulse" />
              <span>Đang hiện ảnh gốc mọi lúc để so khớp viền</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setShowOriginalImage(false); }}
                className="ml-2 px-2.5 py-0.5 bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold rounded-full transition-colors cursor-pointer shadow"
                title="Bấm để ẩn ảnh gốc và trở lại chế độ chơi"
              >
                Đã khớp • Ẩn ảnh gốc
              </button>
            </div>
          )}
          {/* Lớp nền sân khấu linh hoạt (thay đổi theo cài đặt người dùng) */}
          <StageBackgroundOverlay />

          {/* CANVAS XOAY THEO CHIỀU MÀN HÌNH (PC/Ngang: -90deg | Mobile/iPad Dọc khi Khởi chạy: 0deg) */}
          <div
            className="relative z-10"
            style={{
              transform: `rotate(${isPortraitStage ? 0 : -90}deg) scale(${stageScale})`,
              transformOrigin: 'center center',
              width: '540px',
              height: '960px'
            }}
          >
            {enableBluePanel && (
              <>
                <div
                  className="pointer-events-none absolute overflow-hidden"
                  style={{
                    left: `${270 + bluePanel.x - bluePanel.width / 2}px`,
                    top: `${480 + bluePanel.y - bluePanel.height / 2}px`,
                    width: `${bluePanel.width}px`,
                    height: `${bluePanel.height}px`,
                    backgroundColor: blueBgImage ? 'transparent' : bluePanel.color,
                    ...getBluePanelFrameStyle(bluePanel, enableBluePanel)
                  }}
                >
                  {blueBgImage && <img src={blueBgImage} alt="" className="w-full h-full object-cover select-none" style={{ opacity: blueBgOpacity / 100 }} />}
                </div>
                <div
                  className="pointer-events-none absolute z-20 overflow-hidden"
                  style={{
                    left: `${270 + bluePanel.x - bluePanel.width / 2}px`,
                    top: `${480 + bluePanel.y - bluePanel.height / 2}px`,
                    width: `${bluePanel.width}px`,
                    height: `${bluePanel.height}px`,
                  }}
                >
                  <BluePanelCornerTextOverlay
                    config={cornerText}
                    zIndexClass="z-20"
                    is916Mode={is916Mode}
                    onStartEdit={() => {
                      if (gameMode === 'reveal') {
                        setActiveSection('shadowStyle');
                        setTimeout(() => {
                          document.getElementById('corner-text-settings')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }, 50);
                      }
                    }}
                    onChangeText={(text) => setCornerText((prev) => ({ ...prev, text }))}
                  />
                </div>
              </>
            )}
            <canvas
              ref={canvasRef}
              width={540}
              height={960}
              className="relative z-10 block"
            />

            {/* HAI ẢNH & EMOJI PHÍA TRÊN (GIỐNG TÁCH QUE) */}
            {showChoices &&
              topItems.map(
                (item, i) =>
                  item.visible && (
                    <div
                      key={i}
                      className="absolute z-[5] pointer-events-none grid place-items-center"
                      style={topItemStyle(i, item)}
                    >
                      {i < 2 ? (
                        <img
                          className="absolute inset-0 w-full h-full object-contain"
                          src={choices[i] || imageSrc}
                          alt={FLASHLIGHT_TOP_ITEMS[i].name}
                        />
                      ) : (
                        <span style={{ fontSize: (37 * item.size) / 100, lineHeight: 1 }}>
                          {item.icon || FLASHLIGHT_TOP_ITEMS[i].icon}
                        </span>
                      )}
                    </div>
                  )
              )}

            {/* KHUNG KÉO & ĐỔI CỠ TRỰC TIẾP TRÊN SÂN KHẤU */}
            {activeLayoutEdit === 'choices_all' &&
              (() => {
                const gb = getTopGroupBounds(topItems);
                return (
                  <div
                    className="absolute inset-0 z-40 cursor-move touch-none"
                    onPointerDown={(e) => beginLayoutDrag(e, undefined, true)}
                  >
                    {topItems.map(
                      (item, i) =>
                        item.visible && (
                          <div
                            key={i}
                            className="absolute pointer-events-none"
                            style={{ ...topItemStyle(i, item), outline: '1px dashed #34d39980' }}
                          />
                        )
                    )}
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

            {activeLayoutEdit === 'choices' &&
              topItems.map(
                (item, i) =>
                  item.visible && (
                    <div
                      key={i}
                      className="absolute z-40 cursor-move touch-none"
                      style={{
                        ...topItemStyle(i, item),
                        outline: selectedTopIndex === i ? '2px dashed #38bdf8' : '1px dashed #ffffff80',
                      }}
                      onPointerDown={(e) => beginLayoutDrag(e, i)}
                    >
                      {selectedTopIndex === i && (
                        <span
                          data-resize="true"
                          className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize"
                        >
                          ↘
                        </span>
                      )}
                    </div>
                  )
              )}

            {(activeLayoutEdit === 'character' || activeLayoutEdit === 'bluePanel') && (() => {
              const charMetrics = getCharacterDrawMetrics();
              const boxStyle =
                activeLayoutEdit === 'bluePanel'
                  ? {
                      left: 270 + bluePanel.x - bluePanel.width / 2,
                      top: 480 + bluePanel.y - bluePanel.height / 2,
                      width: bluePanel.width,
                      height: bluePanel.height,
                    }
                  : {
                      left: charMetrics.drawX,
                      top: charMetrics.drawY,
                      width: charMetrics.drawW,
                      height: charMetrics.drawH,
                    };
              return (
                <div
                  className="absolute inset-0 z-40 cursor-move touch-none"
                  onPointerDown={(e) => beginLayoutDrag(e)}
                >
                  <div
                    className="absolute border-2 border-dashed border-sky-300 outline outline-slate-900/50"
                    style={boxStyle}
                  >
                    <span
                      data-resize="true"
                      className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 w-7 h-7 rounded-md bg-sky-600 text-white border-2 border-white grid place-items-center cursor-nwse-resize"
                    >
                      ↘
                    </span>
                  </div>
                </div>
              );
            })()}

          </div>

          {activeLayoutEdit && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-900/95 border border-sky-500/40 text-white text-xs shadow-2xl whitespace-nowrap"
            >
              <span>
                Kéo{' '}
                {activeLayoutEdit === 'bluePanel'
                  ? 'nền xanh'
                  : activeLayoutEdit === 'character'
                    ? 'ảnh nhân vật'
                    : 'ảnh hoặc emoji'}{' '}
                để di chuyển · Kéo góc ↘ để phóng to/thu nhỏ
              </span>
              <button
                type="button"
                onClick={() => setLayoutEditMode(null)}
                className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 font-bold cursor-pointer"
              >
                Xong
              </button>
            </div>
          )}

          {/* HAND / EMOJI CURSOR OVERLAY (Chỉ hiển thị khi bật và KHÔNG ở chế độ đặt dấu hỏi ? để tiện quan sát vị trí đặt) */}
          {enablePointer && !activeLayoutEdit && (!isPlacingQm || is916Mode) && (
            <div
              className="absolute pointer-events-none select-none z-30 transition-none"
              style={getPointerStyle({
                x: cursorPos.rawX,
                y: cursorPos.rawY,
                size: handSize,
                rotation: isPortraitStage ? (pointerRotation || 0) + 90 : pointerRotation,
                offsetX: pointerOffsetX,
                offsetY: pointerOffsetY,
                anchor: pointerAnchor
              })}
            >
              {pointerEmoji || '👆'}
            </div>
          )}

          {/* CON TRỎ DẤU HỎI + NỀN HIỆN TẠI KHI ĐANG BẬT CHẾ ĐỘ ĐẶT DẤU ? */}
          {isPlacingQm && !is916Mode && (
            <QuestionMarkCursorOverlay
              x={cursorPos.rawX}
              y={cursorPos.rawY}
              size={qmDefaultSize}
              color={qmColor}
              bgShape={qmBgShape}
              bgColor={qmBgColor}
              bgOpacity={qmBgOpacity}
              bgScale={qmBgScale}
              stageScale={stageScale}
              rotation={isPortraitStage ? 0 : -90}
            />
          )}
        </div>
      </div>
    </div>
  );
}
