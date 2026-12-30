import React, { useState, useEffect } from 'react';
import FlashlightReveal from './components/FlashlightReveal';
import MultiFlashlightReveal from './components/MultiFlashlightReveal';
import ShadowMatch from './components/ShadowMatch';
import MultiShadowMatch from './components/MultiShadowMatch';
import LuckyWheel from './components/LuckyWheel';
import ImageBlend from './components/ImageBlend';
import RedemptionEffect from './components/RedemptionEffect';
import BombRevealStudio from './components/BombRevealStudio';
import MissingPiecePuzzle from './components/MissingPiecePuzzle';
import FireBurnReveal from './components/FireBurnReveal';
import ShadowClueQuiz from './components/ShadowClueQuiz';
import AccordionStoryStudio from './components/AccordionStoryStudio';
import DualBarReveal from './components/DualBarReveal';
import ScratchCardReveal from './components/ScratchCardReveal';
import SkeletonPuzzle from './components/SkeletonPuzzle';
import ToolChallenge from './components/ToolChallenge';
import PaperPivot from './components/PaperPivot';
import StringHalfMatch from './components/StringHalfMatch';
import StringItemFetch from './components/StringItemFetch';
import MazeRescue from './components/MazeRescue';
import StoryEraser from './components/StoryEraser';
import EvolutionRunner from './components/runner/EvolutionRunner';
import FeatureModal, { GAME_FEATURES } from './components/FeatureModal';
import BackgroundSelectorModal from './components/BackgroundSelectorModal';
import AuthGate from './components/AuthGate';
import AdminPanelModal from './components/AdminPanelModal';
import { StageBackgroundProvider } from './context/StageBackgroundContext';
import { LayoutGrid, Palette, Play, ShieldCheck, LogOut, RotateCw } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem('game_studio_active_tab') || 'flashlight';
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBgModalOpen, setIsBgModalOpen] = useState(false);
  const [is916Mode, setIs916Mode] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('game_studio_active_tab', activeTab);
  }, [activeTab]);

  const currentFeature = GAME_FEATURES.find(f => f.id === activeTab);

  return (
    <AuthGate>
      {({ user, isAdmin, pendingCount, handleSignOut }) => (
        <StageBackgroundProvider>
          <div className="w-full h-[100dvh] max-w-full flex flex-col bg-slate-900 overflow-hidden relative">
        {/* HEADER NAVIGATION (Ẩn hoàn toàn khi ở chế độ Khởi chạy 9:16) */}
        {!is916Mode && (
          <header className="w-full max-w-full min-h-14 pt-[max(28px,env(safe-area-inset-top))] pb-1.5 md:pt-[max(6px,env(safe-area-inset-top))] bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 px-3 sm:px-6 z-40 shrink-0 overflow-hidden">
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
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

              {isAdmin && (
                <button
                  onClick={() => setIsAdminModalOpen(true)}
                  className="relative flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-750 text-emerald-300 border border-emerald-500/40 hover:border-emerald-400 font-semibold text-xs rounded-xl shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
                  title="Quản lý & cấp quyền người dùng"
                >
                  <ShieldCheck size={14} className="shrink-0" />
                  <span className="hidden lg:inline">Phân Quyền</span>
                  {pendingCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none">
                      {pendingCount}
                    </span>
                  )}
                </button>
              )}

              <button
                onClick={() => setIsLogoutConfirmOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-500/40 font-semibold text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                title={`Đăng xuất (${user?.email || ''})`}
              >
                <LogOut size={14} className="shrink-0" />
                <span className="hidden xl:inline">Đăng Xuất</span>
              </button>
            </div>

            {/* CÁC NÚT ĐIỀU HƯỚNG HEADER */}
            <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0 flex-1 overflow-x-auto md:overflow-visible no-scrollbar py-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="md:hidden flex items-center justify-center p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 hover:border-slate-500 rounded-xl shadow-md transition-colors cursor-pointer shrink-0"
                title="Tải lại trang"
                aria-label="Tải lại trang"
              >
                <RotateCw size={15} className="text-sky-400 shrink-0" />
              </button>

              <button
                onClick={() => {
                  setIsBgModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-2.5 md:px-3 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 hover:border-slate-500 font-semibold text-xs rounded-xl shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
                title="Đổi màu nền, ảnh nền và hiệu ứng nền động sân khấu"
                aria-label="Nền Sân Khấu"
              >
                <Palette size={15} className="text-amber-400 shrink-0" />
                <span className="hidden md:inline">Nền Sân Khấu</span>
              </button>

              <button
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-1.5 md:gap-2 px-2.5 md:px-3.5 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 hover:border-slate-500 font-semibold text-xs rounded-xl shadow-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Kho Tính Năng"
                aria-label="Kho Tính Năng"
              >
                <LayoutGrid size={15} className="shrink-0" />
                <span className="hidden md:inline">Kho Tính Năng</span>
              </button>

              <div className="hidden md:block h-6 w-px bg-slate-700/80 mx-1 shrink-0" />

              <button
                onClick={() => {
                  if (window.dispatchEvent(new CustomEvent('app:launch-916', {cancelable:true}))) setIs916Mode(true);
                }}
                className="flex items-center gap-1.5 md:gap-2 px-2.5 md:px-4 py-2 bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-500/25 transition-colors active:scale-98 cursor-pointer ring-1 ring-emerald-400/40 whitespace-nowrap shrink-0"
                title="Khởi chạy chế độ quay video (Nhấn ESC để thoát)"
                aria-label="Khởi Chạy"
              >
                <Play size={15} className="fill-white shrink-0" />
                <span className="hidden md:inline">Khởi Chạy</span>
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
          {activeTab === 'dual_bar_reveal' && (
            <DualBarReveal is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'paper_pivot' && (
            <PaperPivot is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'tool_challenge' && (
            <ToolChallenge is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'skeleton_puzzle' && (
            <SkeletonPuzzle is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'scratch_card' && (
            <ScratchCardReveal is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'string_half_match' && (
            <StringHalfMatch is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'string_item_fetch' && (
            <StringItemFetch is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'maze_rescue' && (
            <MazeRescue is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'evolution_runner' && (
            <EvolutionRunner key={user?.uid} userId={user?.uid} is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
          )}
          {activeTab === 'story_eraser' && (
            <StoryEraser is916Mode={is916Mode} setIs916Mode={setIs916Mode} />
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
          onLaunchPreview={() => {
            setIsBgModalOpen(false);
            if (window.dispatchEvent(new CustomEvent('app:launch-916', {cancelable:true}))) setIs916Mode(true);
          }}
        />
        {/* POPUP MODAL QUẢN LÝ PHÂN QUYỀN ADMIN */}
        {isAdmin && (
          <AdminPanelModal
            isOpen={isAdminModalOpen}
            onClose={() => setIsAdminModalOpen(false)}
            currentUserUid={user?.uid}
          />
        )}

        {/* POPUP XÁC NHẬN ĐĂNG XUẤT */}
        {isLogoutConfirmOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsLogoutConfirmOpen(false)}
          >
            <div
              className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
                  <LogOut size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Xác nhận đăng xuất</h3>
                  <p className="text-xs text-slate-400">
                    Bạn có chắc muốn đăng xuất khỏi <span className="text-slate-200 font-medium">{user?.email}</span>?
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsLogoutConfirmOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsLogoutConfirmOpen(false);
                    handleSignOut();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
                >
                  Đăng Xuất
                </button>
              </div>
            </div>
          </div>
        )}
          </div>
        </StageBackgroundProvider>
      )}
    </AuthGate>
  );
}
