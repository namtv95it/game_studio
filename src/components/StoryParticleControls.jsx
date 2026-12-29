import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ban, ChevronDown, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import {
  createStoryParticles, getParticleSprite, PARTICLE_DEFAULTS, PARTICLE_RESOLUTION, PARTICLE_STYLES,
} from '../utils/storyParticles';

function ParticleIcon({ kind }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const ctx = ref.current.getContext('2d');
    const { colors } = PARTICLE_STYLES[kind];
    ctx.clearRect(0, 0, 80, 44);
    [[39, 23, 60], [65, 14, 32], [14, 29, 26]].forEach(([x, y, size], i) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(i === 1 ? 0.5 : -0.25);
      ctx.drawImage(getParticleSprite(kind, colors[i]), -size / 2, -size / 2, size, size);
      ctx.restore();
    });
  }, [kind]);
  return <canvas aria-hidden="true" ref={ref} width={80} height={44} className="w-10 h-[22px]" />;
}

export function ParticleControls({ type, onSelect, settings, onChange, individual = false }) {
  return (
    <div className="flex flex-col gap-2 border-y border-slate-800 py-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-amber-300">{individual ? 'Hiệu ứng khi tẩy ảnh này' : 'Hạt bay chung'}</span>
        {type !== 'off' && (
          <button
            type="button"
            className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
            onClick={() => onChange(PARTICLE_DEFAULTS)}
            title="Đặt lại mật độ, kích thước và độ bay xa"
          >
            <RotateCcw size={11} /> Mặc định
          </button>
        )}
      </div>
      {!individual && (
        <p className="text-[11px] text-slate-400">Áp dụng cho các ảnh chưa đặt hiệu ứng riêng.</p>
      )}
      <div className="grid grid-cols-4 gap-1.5">
        {['off', ...Object.keys(PARTICLE_STYLES)].map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={type === kind}
            onClick={() => onSelect(kind)}
            className={`flex flex-col items-center gap-0.5 py-1 rounded-lg border font-semibold cursor-pointer transition-colors ${
              individual ? 'text-[11px]' : 'text-[10px]'
            } ${
              type === kind
                ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            {kind === 'off' ? <Ban size={16} className="my-[3px]" /> : <ParticleIcon kind={kind} />}
            {PARTICLE_STYLES[kind]?.label ?? 'Tắt'}
          </button>
        ))}
      </div>
      {type !== 'off' && [
        ['density', 'Mật độ'],
        ['size', 'Cỡ hạt'],
        ['range', 'Độ bay xa'],
      ].map(([key, label]) => (
        <label key={key} className="flex gap-2 items-center text-[11px] text-slate-300">
          <span className="w-14">{label}</span>
          <input
            type="range"
            min={25}
            max={200}
            step={5}
            value={settings[key]}
            aria-label={label}
            onChange={(e) => onChange({ ...settings, [key]: Number(e.target.value) })}
            className={`flex-1 min-w-0 accent-amber-400 cursor-pointer ${individual ? 'h-7' : ''}`}
          />
          <span className="w-8 font-mono text-right text-amber-300">{settings[key]}%</span>
        </label>
      ))}
    </div>
  );
}

export function SlideParticleButton({ index, type, custom, onOpen }) {
  const label = PARTICLE_STYLES[type]?.label ?? 'Tắt';
  const scope = custom ? 'Riêng' : 'Chung';
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`Hạt bay ảnh ${index + 1}, ${scope}, ${label}`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      className={`flex w-full items-center gap-1 rounded-lg border mt-1 px-1 h-8 cursor-pointer text-[10px] font-semibold hover:border-amber-300 ${
        custom ? 'border-amber-400/50 bg-amber-400/10 text-amber-200' : 'border-slate-600 bg-slate-950/50 text-slate-300'
      }`}
    >
      <span className="w-6 flex items-center justify-center shrink-0 [&>canvas]:w-6 [&>canvas]:h-auto">
        {type === 'off' ? <Ban size={14} /> : <ParticleIcon kind={type} />}
      </span>
      <span className="truncate">{scope} · {label}</span>
      <ChevronDown size={13} className="ml-auto shrink-0" />
    </button>
  );
}

function ParticlePreview({ src, type, settings, brushSize }) {
  const canvasRef = useRef(null);
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    if (type === 'off') return;
    const fx = createStoryParticles(canvasRef.current, type);
    const start = performance.now();
    let last;
    let frame;
    const sweep = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / 850));
      const point = { x: 48 + t * 344, y: 80 + Math.sin(t * Math.PI * 2) * 23 };
      fx.emit(last ?? point, point, brushSize, settings, !last);
      last = point;
      if (t < 1) frame = requestAnimationFrame(sweep);
    };
    frame = requestAnimationFrame(sweep);
    return () => {
      cancelAnimationFrame(frame);
      fx.clear();
    };
  }, [src, type, settings, brushSize, replay]);

  return (
    <button
      type="button"
      className="relative w-full aspect-[11/4] block overflow-hidden rounded-xl bg-slate-950 enabled:cursor-pointer"
      onClick={() => setReplay(n => n + 1)}
      disabled={type === 'off'}
    >
      {src && (
        <>
          <img className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-40" alt="" src={src} />
          <img className="absolute inset-0 w-full h-full object-contain opacity-80" alt="" src={src} />
        </>
      )}
      <canvas
        ref={canvasRef}
        width={440 * PARTICLE_RESOLUTION}
        height={160 * PARTICLE_RESOLUTION}
        className="absolute inset-0 w-full h-full"
      />
      <span className="absolute bottom-2 right-2 flex gap-1 items-center rounded-full px-2.5 py-1 bg-slate-950/80 text-white text-[11px]">
        {type === 'off' ? 'Đã tắt hạt' : <><RotateCcw size={12} /> Xem lại</>}
      </span>
    </button>
  );
}

export function SlideParticleDialog({
  slide, index, count, src, defaults, brushSize, onChange, onNavigate, onClose,
}) {
  const dialog = useRef(null);
  const { type, settings } = slide.particles ?? defaults;
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label="Hạt bay theo ảnh"
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto w-[min(420px,94vw)] max-h-[92dvh] overflow-y-auto rounded-2xl border border-slate-600 bg-slate-900 text-slate-100 shadow-2xl backdrop:bg-slate-950/75"
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Cài ảnh trước" disabled={index === 0}
            className="size-10 shrink-0 grid place-items-center rounded-xl bg-slate-800 enabled:cursor-pointer disabled:opacity-30"
            onClick={() => onNavigate(index - 1)}>
            <ChevronLeft size={18} />
          </button>
          <div className="flex-1 min-w-0 text-center" aria-live="polite">
            <p className="text-[11px] text-amber-300 font-semibold">Hạt bay · Ảnh {index + 1} / {count}</p>
            <h2 className="truncate text-sm font-bold">{slide.name}</h2>
          </div>
          <button type="button" aria-label="Cài ảnh sau" disabled={index === count - 1}
            className="size-10 shrink-0 grid place-items-center rounded-xl bg-slate-800 enabled:cursor-pointer disabled:opacity-30"
            onClick={() => onNavigate(index + 1)}>
            <ChevronRight size={18} />
          </button>
        </div>
        <ParticlePreview src={src} type={type} settings={settings} brushSize={brushSize} />
        {index === count - 1 && (
          <p className="text-xs text-slate-300">Ảnh cuối chỉ tẩy được khi có thêm ảnh phía sau.</p>
        )}
        <ParticleControls
          individual
          type={type}
          settings={settings}
          onSelect={(kind) => onChange({ type: kind, settings })}
          onChange={(next) => onChange({ type, settings: next })}
        />
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <button type="button" disabled={!slide.particles} onClick={() => onChange(undefined)}
            className="h-10 px-3 rounded-xl bg-slate-800 text-slate-200 enabled:cursor-pointer enabled:hover:bg-slate-700 disabled:text-slate-400">
            {slide.particles ? 'Dùng lại cài đặt chung' : 'Đang dùng cài đặt chung'}
          </button>
          <button type="button" onClick={onClose}
            className="h-10 px-6 rounded-xl bg-amber-300 hover:bg-amber-200 text-slate-950 cursor-pointer">
            Xong
          </button>
        </div>
      </div>
    </dialog>
  );
}
