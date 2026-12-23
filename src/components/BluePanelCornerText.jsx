import React, { useState, useEffect, useRef } from 'react';

export const DEFAULT_CORNER_TEXT = {
  enabled: false,
  text: 'SpeedyFlip',
  corner: 'top-left', // 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  offsetX: 14,
  offsetY: 12,
  fontSize: 18,
  color: '#ffffff',
  bold: true,
  uppercase: false,
  shadow: true,
  bgEnabled: false,
  bgColor: '#000000',
  bgOpacity: 45,
};

const CORNER_OPTIONS = [
  { id: 'top-left', label: '↖ Trên trái' },
  { id: 'top-right', label: '↗ Trên phải' },
  { id: 'bottom-left', label: '↙ Dưới trái' },
  { id: 'bottom-right', label: '↘ Dưới phải' },
];

const TEXT_COLOR_PRESETS = ['#ffffff', '#000000', '#facc15', '#38bdf8', '#f43f5e', '#4ade80'];

function hexToRgba(hex, opacityPct) {
  const clean = (hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return `rgba(0,0,0,${(opacityPct ?? 45) / 100})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(100, opacityPct ?? 45)) / 100})`;
}

/**
 * Renders optional corner text inside the blue panel bounds.
 */
export function BluePanelCornerTextOverlay({ config, zIndexClass = 'z-[25]', onChangeText, onStartEdit, is916Mode = false }) {
  const cfg = { ...DEFAULT_CORNER_TEXT, ...(config || {}) };
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(cfg.text);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isEditing) setDraft(cfg.text);
  }, [cfg.text, isEditing]);

  useEffect(() => {
    if (is916Mode && isEditing) setIsEditing(false);
  }, [is916Mode, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  if (!cfg.enabled || (!cfg.text?.trim() && !isEditing)) return null;

  const canEdit = Boolean(onChangeText) && !is916Mode;
  const isTop = cfg.corner.startsWith('top');
  const isLeft = cfg.corner.endsWith('left');

  const commitEdit = () => {
    const next = draft.trim() ? draft : cfg.text;
    setDraft(next);
    if (onChangeText && next !== cfg.text) {
      onChangeText(next);
    }
    setIsEditing(false);
  };

  const posStyle = {
    ...(isTop ? { top: `${cfg.offsetY}px` } : { bottom: `${cfg.offsetY}px` }),
    ...(isLeft ? { left: `${cfg.offsetX}px`, textAlign: 'left' } : { right: `${cfg.offsetX}px`, textAlign: 'right' }),
    fontSize: `${cfg.fontSize}px`,
    color: cfg.color,
    fontWeight: cfg.bold ? 800 : 500,
    textTransform: cfg.uppercase ? 'uppercase' : 'none',
    lineHeight: 1.05,
    textShadow: cfg.shadow ? '0 2px 6px rgba(0,0,0,0.65)' : 'none',
    backgroundColor: cfg.bgEnabled ? hexToRgba(cfg.bgColor, cfg.bgOpacity) : 'transparent',
    ...(cfg.bgEnabled ? { padding: '0.26em 0.55em 0.34em' } : {}),
  };

  if (isEditing) {
    return (
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className={`pointer-events-auto absolute inline-flex items-center ${zIndexClass} max-w-[92%] ${
          cfg.bgEnabled ? 'rounded-lg backdrop-blur-[2px]' : 'px-1.5 py-0.5 rounded bg-slate-950/75'
        } ring-2 ring-sky-400`}
        style={posStyle}
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              commitEdit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setDraft(cfg.text);
              setIsEditing(false);
            }
          }}
          size={Math.max(8, draft.length + 1)}
          className="bg-transparent outline-none border-none text-inherit font-inherit uppercase-inherit min-w-[60px] max-w-full"
          style={{
            fontSize: 'inherit',
            fontWeight: 'inherit',
            color: 'inherit',
            textTransform: 'inherit',
            textAlign: isLeft ? 'left' : 'right',
          }}
        />
      </div>
    );
  }

  return (
    <div
      onPointerDown={(e) => {
        if (canEdit) e.stopPropagation();
      }}
      onMouseDown={(e) => {
        if (canEdit) e.stopPropagation();
      }}
      onClick={(e) => {
        if (!canEdit) return;
        e.stopPropagation();
        setDraft(cfg.text);
        setIsEditing(true);
        onStartEdit?.();
      }}
      title={canEdit ? 'Nhấp để sửa văn bản (Enter để hoàn tất)' : undefined}
      className={`${
        canEdit ? 'pointer-events-auto cursor-text hover:ring-1 hover:ring-sky-300/80 rounded' : 'pointer-events-none'
      } select-none absolute inline-flex items-center ${zIndexClass} max-w-[90%] whitespace-pre-wrap break-words ${
        cfg.bgEnabled ? 'rounded-lg backdrop-blur-[2px]' : ''
      }`}
      style={posStyle}
    >
      {cfg.text}
    </div>
  );
}

/**
 * Settings panel for configuring the 4-corner text on the blue panel.
 */
export function BluePanelCornerTextSettings({ value, onChange }) {
  const cfg = { ...DEFAULT_CORNER_TEXT, ...(value || {}) };
  const update = (patch) => onChange({ ...cfg, ...patch });

  return (
    <div id="corner-text-settings" className="scroll-mt-3 flex flex-col gap-2.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs min-w-0 w-full">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 font-semibold text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="accent-sky-400 cursor-pointer"
          />
          <span>Chữ góc nền xanh</span>
        </label>
        {cfg.enabled && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_CORNER_TEXT, enabled: true })}
            className="text-[11px] text-sky-300 hover:underline cursor-pointer"
          >
            Đặt lại
          </button>
        )}
      </div>

      {cfg.enabled && (
        <div className="flex flex-col gap-2.5 pt-1 border-t border-slate-800/80">
          <input
            type="text"
            value={cfg.text}
            onChange={(e) => update({ text: e.target.value })}
            placeholder="Nhập văn bản hiển thị..."
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-400"
          />

          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">Vị trí góc nền xanh</span>
            <div className="grid grid-cols-2 gap-1.5">
              {CORNER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ corner: opt.id })}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    cfg.corner === opt.id
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] text-slate-300">
              <span>Cỡ chữ</span>
              <span className="font-mono text-sky-300">{cfg.fontSize}px</span>
            </div>
            <input
              type="range"
              min={10}
              max={64}
              value={cfg.fontSize}
              onChange={(e) => update({ fontSize: Number(e.target.value) })}
              className="w-full min-w-0 accent-sky-400 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 min-w-0">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Cách mép ngang</span>
                <span className="font-mono text-amber-300">{cfg.offsetX}px</span>
              </div>
              <input
                type="range"
                min={-60}
                max={200}
                value={cfg.offsetX}
                onChange={(e) => update({ offsetX: Number(e.target.value) })}
                className="w-full min-w-0 accent-amber-400 cursor-pointer"
              />
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Cách mép dọc</span>
                <span className="font-mono text-amber-300">{cfg.offsetY}px</span>
              </div>
              <input
                type="range"
                min={-60}
                max={200}
                value={cfg.offsetY}
                onChange={(e) => update({ offsetY: Number(e.target.value) })}
                className="w-full min-w-0 accent-amber-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span className="text-[11px] text-slate-300">Màu chữ</span>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {TEXT_COLOR_PRESETS.map((clr) => (
                <button
                  key={clr}
                  type="button"
                  onClick={() => update({ color: clr })}
                  style={{ backgroundColor: clr }}
                  className={`w-5 h-5 rounded-full border cursor-pointer ${
                    cfg.color.toLowerCase() === clr ? 'ring-2 ring-sky-400 border-white' : 'border-slate-600'
                  }`}
                />
              ))}
              <input
                type="color"
                value={cfg.color}
                onChange={(e) => update({ color: e.target.value })}
                className="w-6 h-6 rounded bg-transparent cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {[
              { key: 'bold', label: 'Đậm' },
              { key: 'uppercase', label: 'IN HOA' },
              { key: 'shadow', label: 'Bóng' },
              { key: 'bgEnabled', label: 'Nền chữ' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => update({ [t.key]: !cfg[t.key] })}
                className={`py-1 px-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                  cfg[t.key]
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {cfg.bgEnabled && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="color"
                value={cfg.bgColor}
                onChange={(e) => update({ bgColor: e.target.value })}
                className="w-6 h-6 rounded bg-transparent cursor-pointer shrink-0"
              />
              <span className="text-[11px] text-slate-400 shrink-0">Độ đậm nền:</span>
              <input
                type="range"
                min={10}
                max={100}
                value={cfg.bgOpacity}
                onChange={(e) => update({ bgOpacity: Number(e.target.value) })}
                className="flex-1 accent-sky-400 cursor-pointer"
              />
              <span className="font-mono text-[11px] text-sky-300 w-8 text-right">{cfg.bgOpacity}%</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
