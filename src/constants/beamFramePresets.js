// Danh sách các khung WebP (đã tối ưu nén từ PNG, giữ nguyên nền trong suốt) theo 2 mục: Kính Lúp và Khung Ngang
const rawFrames = import.meta.glob('../assets/khung/{kinh-lup,khung-ngang}/*.{webp,png}', { eager: true, import: 'default' });
const rawThumbs = import.meta.glob('../assets/khung/thumbs/**/*.{webp,png}', { eager: true, import: 'default' });

// Sắp xếp tự nhiên theo số (1, 2, 3... 10, 11)
function naturalSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function getThumbUrl(framePath) {
  const thumbPath = framePath.replace('/assets/khung/', '/assets/khung/thumbs/');
  return rawThumbs[thumbPath] || rawFrames[framePath];
}

const kinhLupPaths = Object.keys(rawFrames)
  .filter((p) => p.includes('/kinh-lup/'))
  .sort(naturalSort);

const khungNgangPaths = Object.keys(rawFrames)
  .filter((p) => p.includes('/khung-ngang/'))
  .sort(naturalSort);

function getKinhLupFrameName(path, idx) {
  if (path.includes('tay-that')) return 'Tay Nam 1';
  const nuMatch = path.match(/tay-nu(?:-(\d+))?/);
  if (nuMatch) return `Tay Nữ ${nuMatch[1] || 1}`;
  return `Kính Lúp ${idx + 1}`;
}

export const KINH_LUP_FRAMES = kinhLupPaths.map((p, idx) => ({
  id: `kinh-lup-${idx + 1}`,
  name: getKinhLupFrameName(p, idx),
  src: rawFrames[p],
  thumbUrl: getThumbUrl(p),
  category: 'kinh-lup',
  defaultShape: 'circle'
}));

export const KHUNG_NGANG_FRAMES = khungNgangPaths.map((p, idx) => ({
  id: `khung-ngang-${idx + 1}`,
  name: `Khung Ngang ${idx + 1}`,
  src: rawFrames[p],
  thumbUrl: getThumbUrl(p),
  category: 'khung-ngang',
  defaultShape: 'custom' // Khung chữ nhật/ngang
}));

export const BEAM_FRAME_CATEGORIES = [
  { id: 'kinh-lup', name: '🔍 Kính Lúp', count: KINH_LUP_FRAMES.length, frames: KINH_LUP_FRAMES },
  { id: 'khung-ngang', name: '🖼️ Khung Ngang', count: KHUNG_NGANG_FRAMES.length, frames: KHUNG_NGANG_FRAMES }
];

