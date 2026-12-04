import React, { useState, useEffect } from 'react';
import FlashlightReveal from './components/FlashlightReveal';
import MultiFlashlightReveal from './components/MultiFlashlightReveal';
import ShadowMatch from './components/ShadowMatch';
import MultiShadowMatch from './components/MultiShadowMatch';
import LuckyWheel from './components/LuckyWheel';
import ImageBlend from './components/ImageBlend';
import RedemptionEffect from './components/RedemptionEffect';
import BombRevealStudio from './components/BombRevealStudio';
import FoldedPaperReveal from './components/FoldedPaperReveal';
import MissingPiecePuzzle from './components/MissingPiecePuzzle';
import FireBurnReveal from './components/FireBurnReveal';
import ShadowClueQuiz from './components/ShadowClueQuiz';
import AccordionStoryStudio from './components/AccordionStoryStudio';
import FeatureModal, { GAME_FEATURES } from './components/FeatureModal';
import BackgroundSelectorModal from './components/BackgroundSelectorModal';
import { StageBackgroundProvider } from './context/StageBackgroundContext';
import { LayoutGrid, Palette, Play, Image as ImageIcon, Sparkles } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem('game_studio_active_tab') || 'flashlight';
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBgModalOpen, setIsBgModalOpen] = useState(false);
  const [bgModalTab, setBgModalTab] = useState('colors');
  const [is916Mode, setIs916Mode] = useState(false);

  useEffect(() => {
    localStorage.setItem('game_studio_active_tab', activeTab);
  }, [activeTab]);

  const currentFeature = GAME_FEATURES.find(f => f.id === activeTab);

  return (
    <StageBackgroundProvider>
      <div className="w-full h-[100dvh] max-w-full flex flex-col bg-slate-900 overflow-hidden relative">
        {/* HEADER NAVIGATION (Ẩn hoàn toàn khi ở chế độ Khởi chạy 9:16) */}
        {!is916Mode && (
          <header className="w-full max-w-full min-h-14 pt-[max(28px,env(safe-area-inset-top))] pb-1.5 md:pt-[max(6px,env(safe-area-inset-top))] bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 px-3 sm:px-6 z-40 shrink-0 overflow-hidden">
            <div className="hidden md:flex items-center gap-2 sm:gap-3 shrink-0">
              <span className="text-base sm:text-xl font-bold bg-gradient-to-r from-sky-400 via-purple-400 to-pink-400 bg-clip-text text-transparent whitespace-nowrap">
                🎮 GAME STUDIO
              </span>

              {currentFeature && (
                <span className="inline-block text-xs font-semibold px-2.5 py-1 bg-slate-800 text-sky-400 border border-slate-700 rounded-full whitespace-nowrap">
                  {currentFeature.title}
                </span>
              )}
            </div>

            {/* CÁC NÚT ĐIỀU HƯỚNG HEADER */}
            <div className="flex items-center justify-between md:justify-end gap-1.5 sm:gap-2.5 min-w-0 flex-1 overflow-x-auto no-scrollbar py-0.5">
              <button
                onClick={() => {
                  setBgModalTab('colors');
                  setIsBgModalOpen(true);
                }}
                className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 hover:border-slate-500 font-semibold text-xs rounded-xl shadow-md transition-all hover:scale-105 cursor-pointer whitespace-nowrap shrink-0"
                title="Thay đổi màu sắc hoặc hoa văn nền sân khấu"
              >
                <Palette size={15} className="text-amber-400 shrink-0" />
                <span className="hidden md:inline">Đổi Nền Sân Khấu</span>
                <span className="md:hidden">Nền</span>
              </button>

              <button
                onClick={() => {
                  setBgModalTab('image');
                  setIsBgModalOpen(true);
                }}
                className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-slate-800 hover:bg-slate-750 text-purple-300 border border-purple-500/40 hover:border-purple-400 font-semibold text-xs rounded-xl shadow-md transition-all hover:scale-105 cursor-pointer whitespace-nowrap shrink-0"
                title="Chọn hình ảnh làm nền sân khấu (xoay, chỉnh sửa ảnh và xem trước)"
              >
                <ImageIcon size={15} className="text-purple-400 shrink-0" />
                <span className="hidden md:inline">Ảnh Nền Sân Khấu</span>
                <span className="md:hidden">Ảnh Nền</span>
              </button>

              <button
                onClick={() => {
                  setBgModalTab('animated');
                  setIsBgModalOpen(true);
                }}
                className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-slate-800 hover:bg-slate-750 text-amber-300 border border-amber-500/40 hover:border-amber-400 font-semibold text-xs rounded-xl shadow-md transition-all hover:scale-105 cursor-pointer whitespace-nowrap shrink-0"
                title="Chọn hiệu ứng nền động (mưa, bong bóng, tuyết rơi, ánh sáng xoay tâm...)"
              >
                <Sparkles size={15} className="text-amber-400 shrink-0" />
                <span className="hidden md:inline">Ảnh Nền Động</span>
                <span className="md:hidden">Nền Động</span>
              </button>

              <button
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 hover:border-slate-500 font-semibold text-xs rounded-xl shadow-md transition-all hover:scale-105 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LayoutGrid size={15} className="shrink-0" />
                <span className="hidden sm:inline">Kho Tính Năng</span>
              </button>

              <button
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('app:launch-916'));
                  setIs916Mode(true);
                }}
                className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-500/25 transition-all hover:scale-105 active:scale-98 cursor-pointer ring-1 ring-emerald-400/40 whitespace-nowrap shrink-0"
                title="Khởi chạy chế độ quay video (Nhấn ESC để thoát)"
              >
                <Play size={15} className="fill-white shrink-0" /> Khởi Chạy
              </button>
            </div>
          </header>
        )}

        {/* DYNAMIC SCREEN CONTENT */}
        <main className={`flex-1 relative ${is916Mode ? '' : 'overflow-hidden'}`}>
          {activeTab === 'flashlight' && (
            <FlashlightReveal is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'multi_flashlight' && (
            <MultiFlashlightReveal is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'shadow' && (
            <ShadowMatch is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'multi_shadow' && (
            <MultiShadowMatch is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'luckywheel' && (
            <LuckyWheel is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'imageblend' && (
            <ImageBlend is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'redemption' && (
            <RedemptionEffect is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'bomb_reveal' && (
            <BombRevealStudio is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'folded_paper' && (
            <FoldedPaperReveal is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'missing_piece' && (
            <MissingPiecePuzzle is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'fire_burn' && (
            <FireBurnReveal is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'shadow_quiz' && (
            <ShadowClueQuiz is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'accordion_story' && (
            <AccordionStoryStudio is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
        </main>

        {/* BANNER THÔNG TIN KHI ĐANG Ở CHẾ ĐỘ KHỞI CHẠY (Đã ẩn theo yêu cầu) */}

        {/* POPUP MODAL KHO TÍNH NĂNG */}
        <FeatureModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSelectFeature={(id) => setActiveTab(id)}
        />

        {/* POPUP MODAL CHỌN MẪU NỀN SÂN KHẤU (MÀU SẮC, HOA VĂN, HÌNH ẢNH NỀN) */}
        <BackgroundSelectorModal
          isOpen={isBgModalOpen}
          onClose={() => setIsBgModalOpen(false)}
          initialTab={bgModalTab}
          onLaunchPreview={() => {
            setIsBgModalOpen(false);
            window.dispatchEvent(new CustomEvent('app:launch-916'));
            setIs916Mode(true);
          }}
        />
      </div>
    </StageBackgroundProvider>
  );
}
