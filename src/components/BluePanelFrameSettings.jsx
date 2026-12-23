import React from 'react';

const BORDER_STYLES = [
  { id: 'solid', label: 'Liền' },
  { id: 'dashed', label: 'Nét đứt' },
  { id: 'dotted', label: 'Chấm' },
  { id: 'double', label: 'Đôi' },
];

const BORDER_COLOR_PRESETS = ['#ffffff', '#000000', '#38bdf8', '#facc15', '#fb7185', '#34d399'];

export function getBluePanelFrameStyle(panel, enabled = true) {
  if (!enabled || !panel) return {};
  const radius = Number(panel.borderRadius || 0);
  const bw = Number(panel.borderWidth || 0);
  return {
    borderRadius: radius > 0 ? `${radius}px` : undefined,
    border: bw > 0 ? `${bw}px ${panel.borderStyle || 'solid'} ${panel.borderColor || '#ffffff'}` : undefined,
    boxShadow: panel.shadow ? '0 14px 34px rgba(0, 0, 0, 0.45)' : undefined,
  };
}

/**
 * Controls for blue panel corner radius, border width/style/color, and drop shadow.
 */
export function BluePanelFrameSettings({ value, onChange }) {
  const panel = value || {};
  const radius = Number(panel.borderRadius || 0);
  const bw = Number(panel.borderWidth || 0);
  const borderColor = panel.borderColor || '#ffffff';
  const borderStyle = panel.borderStyle || 'solid';
  const shadow = Boolean(panel.shadow);

  const patch = (next) => onChange({ ...panel, ...next });

  return (
    <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs min-w-0 w-full">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-200 text-[11px]">Bo góc &amp; Viền khung</span>
        {(radius > 0 || bw > 0 || shadow) && (
          <button
            type="button"
            onClick={() => patch({ borderRadius: 0, borderWidth: 0, borderColor: '#ffffff', borderStyle: 'solid', shadow: false })}
            className="text-[10px] text-sky-300 hover:underline cursor-pointer"
          >
            Đặt lại
          </button>
        )}
      </div>

      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex justify-between text-[11px] text-slate-300">
          <span>Bo góc</span>
          <span className="font-mono text-sky-300">{radius}px</span>
        </div>
        <input
          type="range"
          min={0}
          max={120}
          value={radius}
          onChange={(e) => patch({ borderRadius: Number(e.target.value) })}
          className="w-full min-w-0 accent-sky-400 cursor-pointer"
        />
      </div>

      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex justify-between text-[11px] text-slate-300">
          <span>Độ dày viền</span>
          <span className="font-mono text-sky-300">{bw}px</span>
        </div>
        <input
          type="range"
          min={0}
          max={20}
          value={bw}
          onChange={(e) => patch({ borderWidth: Number(e.target.value) })}
          className="w-full min-w-0 accent-sky-400 cursor-pointer"
        />
      </div>

      {bw > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span className="text-[11px] text-slate-300">Màu viền</span>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {BORDER_COLOR_PRESETS.map((clr) => (
                <button
                  key={clr}
                  type="button"
                  onClick={() => patch({ borderColor: clr })}
                  style={{ backgroundColor: clr }}
                  className={`w-5 h-5 rounded-full border cursor-pointer ${
                    borderColor.toLowerCase() === clr ? 'ring-2 ring-sky-400 border-white' : 'border-slate-600'
                  }`}
                />
              ))}
              <input
                type="color"
                value={borderColor}
                onChange={(e) => patch({ borderColor: e.target.value })}
                className="w-6 h-6 rounded bg-transparent cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {BORDER_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => patch({ borderStyle: st.id })}
                className={`py-1 px-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                  borderStyle === st.id
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </>
      )}

      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer pt-0.5">
        <input
          type="checkbox"
          checked={shadow}
          onChange={(e) => patch({ shadow: e.target.checked })}
          className="accent-sky-400 cursor-pointer"
        />
        <span>Đổ bóng khung nền</span>
      </label>
    </div>
  );
}

export default BluePanelFrameSettings;
