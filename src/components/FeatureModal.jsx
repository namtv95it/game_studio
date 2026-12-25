import React from 'react';
import { Scissors } from 'lucide-react';
import { Flashlight, Ghost, FileText, Puzzle, BookOpen, Columns2, Sparkles, Cable, Heart, Swords, X, ArrowRight } from 'lucide-react';

export const GAME_FEATURES = [
  {
    id: 'flashlight',
    title: 'Soi Đèn Pin',
    subtitle: 'Flashlight Reveal',
    description: 'Trải nghiệm bí ẩn, soi quầng sáng đèn pin để bộc lộ ảnh đầy màu sắc bên dưới.',
    icon: Flashlight,
    color: 'from-sky-500 to-blue-600',
    badge: 'Chức năng 1 (Shorts)',
    active: true
  },
  {
    id: 'shadow',
    title: 'Đoán Bóng',
    subtitle: 'Shadow Match',
    description: 'Thử thách tìm và kéo ghép hình ảnh chính xác vào bóng đen silhouette nhân vật.',
    icon: Ghost,
    color: 'from-purple-500 to-indigo-600',
    badge: 'Chức năng 2 (Shorts)',
    active: true
  },
  {
    id: 'folded_paper',
    title: 'Tờ Giấy Gập Bí Mật',
    subtitle: 'Folded Paper Reveal',
    description: 'Hiệu ứng tờ giấy gập giấu ảnh bí mật, bấm Space để hé mở khe giấy tò mò và mở toang bất ngờ.',
    icon: FileText,
    color: 'from-amber-500 via-orange-500 to-rose-500',
    badge: 'Chức năng 3 (Shorts)',
    active: true
  },
  {
    id: 'missing_piece',
    title: 'Mảnh Ghép Bí Mật',
    subtitle: 'Missing Piece Puzzle',
    description: 'Bôi đen vùng khuyết trên ảnh, hiển thị 3 mảnh ghép để kéo thả thử thách tìm đáp án đúng.',
    icon: Puzzle,
    color: 'from-rose-500 via-pink-500 to-violet-600',
    badge: 'Chức năng 4 (Shorts)',
    active: true
  },
  {
    id: 'accordion_story',
    title: 'Gấp Giấy Ghép Ảnh',
    subtitle: 'Progressive Half-Fold Story',
    description: 'Ban đầu hiện đủ Ảnh 1 và nửa dưới các ảnh sau. Mỗi lần gấp sẽ ẩn ảnh trên và ghép nửa trên của ảnh tiếp theo thành ảnh đầy đủ (Mobile & PC).',
    icon: BookOpen,
    color: 'from-emerald-500 via-teal-500 to-sky-500',
    badge: 'Chức năng 5 (Shorts)',
    active: true
  },
  {
    id: 'dual_bar_reveal',
    title: 'Tách Que Soi Ảnh',
    subtitle: 'Dual Bar Reveal',
    description: 'Tách 2 que ra 2 bên để lộ vùng ảnh đầy màu sắc ở giữa, lớp phủ ngoài vẫn giữ nét vẽ hoặc màu tối (tương tự Soi Đèn Pin).',
    icon: Columns2,
    color: 'from-sky-500 via-cyan-500 to-indigo-500',
    badge: 'Chức năng 6 (Shorts)',
    active: true
  },
  {
    id: 'scratch_card',
    title: 'Kính Mờ Hơi Nước',
    subtitle: 'Frosted Glass Wipe',
    description: 'Di chuyển chuột hoặc ngón tay đến đâu, lớp kính mờ tan biến để lộ ảnh bên dưới đến đó rồi từ từ mờ trở lại.',
    icon: Sparkles,
    color: 'from-sky-400 via-cyan-300 to-slate-300',
    badge: 'Chức năng 7 (Shorts)',
    active: true
  },
  {
    id: 'skeleton_puzzle',
    title: 'Ghép Hình Khung Xương',
    subtitle: 'Skeleton Puzzle',
    description: 'Tải bộ ảnh đã tách sẵn, dùng nhíp gắp từng mảnh vào khung xương.',
    icon: Puzzle,
    color: 'from-teal-500 to-cyan-600',
    badge: 'Chức năng 8 (Shorts)',
    active: true
  },
  {
    id: 'string_half_match',
    title: 'Nối Dây Ghép Ảnh',
    subtitle: 'String Half-Image Match',
    description: 'Hiển thị 1 nửa ảnh trái và các mảnh cắt rời bên phải. Kéo sợi dây nối để kéo mảnh ghép vào đúng vị trí.',
    icon: Cable,
    color: 'from-rose-500 via-orange-500 to-amber-500',
    badge: 'Chức năng 10 (Shorts)',
    active: true
  },
  {
    id: 'string_item_fetch',
    title: 'Nối Dây Biến Hình',
    subtitle: 'String Item Transform',
    description: 'Kéo sợi dây qua mê cung để lấy vật phẩm thưởng/phạt và biến hình nhân vật.',
    icon: Cable,
    color: 'from-emerald-500 via-teal-500 to-sky-500',
    badge: 'Chức năng 11 (Shorts)',
    active: true
  },
  {
    id: 'maze_rescue',
    title: 'Giải Cứu Mê Cung',
    subtitle: 'Maze Rescue (3 Hearts)',
    description: 'Kéo dây tìm đường giải cứu nhân vật bị trói trong mê cung, tránh cạm bẫy trừ máu.',
    icon: Heart,
    color: 'from-rose-500 via-pink-500 to-orange-500',
    badge: 'Chức năng 12 (Shorts)',
    active: true
  },
  {
    id: 'maze_boss_battle',
    title: 'Nâng Cấp Đánh Boss',
    subtitle: 'Maze Boss Battle',
    description: 'Vẽ đường cho nhân vật nhỏ nhặt đủ 3 nâng cấp trong mê cung để hạ Boss chặn đường.',
    icon: Swords,
    color: 'from-purple-500 via-indigo-500 to-sky-500',
    badge: 'Chức năng 13 (Shorts)',
    active: true
  },
  {
    id: 'paper_pivot',
    title: 'Xoay Giấy Chọn Đáp Án',
    subtitle: 'Paper Pivot',
    description: 'Dùng nhíp xoay nhân vật quanh chốt để chọn một trong ba đáp án.',
    icon: Sparkles,
    color: 'from-orange-500 to-rose-600',
    badge: 'Chức năng 9 (Shorts)',
    active: true
  },
  {
    id: 'tool_challenge',
    title: 'Chọn sai dụng cụ',
    subtitle: 'Combo làm đẹp',
    description: 'Làm sạch bùn, gỡ tóc rối, cạo râu và đánh bóng giày cho Rumi.',
    icon: Scissors,
    color: 'from-fuchsia-500 to-orange-400',
    badge: 'Chức năng 12 (Shorts)',
    active: true
  }
];

export default function FeatureModal({ isOpen, onClose, onSelectFeature }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div 
        className="relative w-full max-w-5xl bg-slate-900 border border-slate-700/80 rounded-3xl p-6 md:p-8 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CLOSE BUTTON */}
        <button 
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
        >
          <X size={20} />
        </button>

        {/* MODAL HEADER */}
        <div className="text-center mb-6 shrink-0">
          <h2 className="text-2xl md:text-3xl font-extrabold bg-gradient-to-r from-sky-400 via-purple-400 to-pink-400 bg-clip-text text-transparent mb-1.5">
            🎮 KHO TÍNH NĂNG GAME STUDIO
          </h2>
          <p className="text-slate-400 text-xs md:text-sm max-w-lg mx-auto">
            Chọn một chức năng để sáng tạo nội dung quay video YouTube Shorts hoặc Video Dài.
          </p>
        </div>

        {/* FEATURES GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 overflow-y-auto pr-1">
          {GAME_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div 
                key={feature.id}
                onClick={() => {
                  if (feature.active) {
                    onSelectFeature(feature.id);
                    onClose();
                  }
                }}
                className="group relative bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 transition-all duration-300 flex flex-col hover:border-sky-500/50 hover:shadow-xl hover:shadow-sky-500/10 hover:-translate-y-1 cursor-pointer"
              >
                {/* Badge Header */}
                <div className="flex justify-between items-center mb-3">
                  <div className={`p-2.5 rounded-xl bg-gradient-to-br ${feature.color} text-white shadow-md`}>
                    <Icon size={20} />
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-slate-700/80 text-sky-300 border-slate-600">
                    {feature.badge}
                  </span>
                </div>

                {/* Title & Description */}
                <h3 className="text-base font-bold text-white mb-0.5 group-hover:text-sky-300 transition-colors">
                  {feature.title}
                </h3>
                <p className="text-[11px] font-medium text-slate-400 mb-2">{feature.subtitle}</p>
                <p className="text-slate-300 text-xs leading-relaxed mb-4 line-clamp-3">
                  {feature.description}
                </p>

                {/* Action Link */}
                <div className="flex items-center text-xs font-semibold text-sky-400 group-hover:text-sky-300 gap-1 mt-auto">
                  <span>Mở chức năng</span>
                  <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
