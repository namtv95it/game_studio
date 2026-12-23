import React from 'react';

const panelBgModules = import.meta.glob('../assets/panel-backgrounds/*.{webp,png,jpg,jpeg}', {
  eager: true,
  import: 'default',
});

export const PANEL_BG_PRESETS = Object.entries(panelBgModules)
  .map(([filePath, url]) => {
    const fileName = filePath.split('/').pop() || filePath;
    const id = fileName.replace(/\.[^.]+$/, '');
    return { id, fileName, url };
  })
  .sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' }));

/**
 * Displays auto-discovered panel background presets from src/assets/panel-backgrounds.
 */
export function PanelBgPresetGrid({ selectedUrl, onSelect }) {
  if (!PANEL_BG_PRESETS.length) {
    return (
      <p className="text-[10px] text-slate-500 italic">
        Thêm ảnh vào <code className="text-slate-400">src/assets/panel-backgrounds</code> để hiện mẫu tại đây.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1 min-w-0 w-full">
      <span className="text-[10px] font-semibold text-slate-400">
        Ảnh nền mẫu ({PANEL_BG_PRESETS.length})
      </span>
      <div className="grid grid-cols-5 gap-1.5 max-h-36 overflow-y-auto pr-0.5 min-w-0">
        {PANEL_BG_PRESETS.map((p) => {
          const active = selectedUrl === p.url;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p.url)}
              className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer transition-all bg-slate-800 ${
                active ? 'border-sky-400 ring-2 ring-sky-400/40' : 'border-slate-700 hover:border-slate-500'
              }`}
            >
              <img src={p.url} alt="" className="w-full h-full object-cover" loading="lazy" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default PanelBgPresetGrid;
