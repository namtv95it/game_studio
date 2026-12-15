import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, Film, Hand, Maximize, Minimize, Music2, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useStageBackground } from '../context/StageBackgroundContext';
import StageAnimatedBackground from './StageAnimatedBackground';
import { buildTimeline, DEFAULT_SCENE, formatTime, sceneAt, SOUNDS, TRANSITIONS, WEATHER } from '../utils/storyTimeline';
import { drawStory, HEIGHT, prepareStory, WIDTH } from '../utils/storyCanvas';
import { getMp4Type, scheduleStoryAudio, startMovieRecorder } from '../utils/storyPlayback';
import { saveAudioClip } from '../utils/localImageStorage';
import './StoryMovieStudio.css';

function Slider({ label, value, unit, min, max, step, onChange }) {
  return (
    <label className="movie-slider">
      <span>{label}<output>{Number(value.toFixed(2))}{unit}</output></span>
      <input type="range" min={min} max={max} step={step} value={value}
        aria-label={label} onChange={event => onChange(Number(event.target.value))} />
    </label>
  );
}

function Menu({ label, value, items, onChange }) {
  return (
    <label className="movie-menu">
      {label}
      <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
        {Object.entries(items).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

function sceneLabel(scene) {
  if (scene.panel.isBlank) return 'Bìa trắng';
  if (scene.panel.isChannelIntro) return 'Giới thiệu';
  return 'Ảnh ' + scene.panel.number;
}

export default function StoryMovieStudio({ panels, style, audio, preferences, onChange, onClose, saveFailed }) {
  const background = useStageBackground();
  // Freeze the stage while editing the movie. Only timing and effects change in this view.
  const [stage] = useState(() => ({
    panels,
    style: { ...style, bgAngle: (background.stageBgAnimatedSettings?.direction || 0) + (background.stageBgImageSettings?.rotation || 0) },
    background,
  }));
  const timeline = useMemo(() => buildTimeline(stage.panels, preferences.scenes), [stage, preferences.scenes]);
  const [story, setStory] = useState(null);
  const [time, setTime] = useState(0);
  const [status, setStatus] = useState('idle');
  const [theater, setTheater] = useState(false);
  const [message, setMessage] = useState('');
  const [movieUrl, setMovieUrl] = useState('');
  const [soundOn, setSoundOn] = useState(audio.enabled);
  const [loadingClip, setLoadingClip] = useState(false);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef(null);
  const backgroundRef = useRef(null);
  const playRef = useRef(null);
  const stripRef = useRef(null);
  const scene = sceneAt(timeline.scenes, time);
  const last = scene.index === timeline.scenes.length - 1;
  const exporting = status === 'exporting' || status === 'finishing';
  const playing = status === 'playing';
  const idle = status === 'idle';
  const canExport = useMemo(() => getMp4Type(soundOn), [soundOn]);

  useEffect(() => {
    let disposed = false;
    prepareStory(stage.panels, stage.style, stage.background)
      .then(loaded => { if (!disposed) setStory(loaded); })
      .catch(() => { if (!disposed) setMessage('Không đọc được ảnh. Hãy kiểm tra ảnh nền và ảnh của từng cảnh.'); });
    return () => { disposed = true; };
  }, [stage]);

  useEffect(() => () => { if (movieUrl) URL.revokeObjectURL(movieUrl); }, [movieUrl]);

  useEffect(() => {
    stripRef.current?.children[scene.index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [scene.index]);

  const draw = useCallback(at => {
    if (story && canvasRef.current) {
      drawStory(canvasRef.current, story, timeline, at, preferences.hand, backgroundRef.current?.querySelector('canvas'));
    }
  }, [story, timeline, preferences.hand]);

  useEffect(() => {
    if (idle) draw(time);
  }, [draw, time, idle]);

  const cancel = useCallback(() => {
    const run = playRef.current;
    playRef.current = null;
    if (!run) return;
    cancelAnimationFrame(run.frame);
    run.stopAudio?.();
    run.stopRecorder?.(false);
    run.destination?.stream.getTracks().forEach(track => track.stop());
  }, []);

  useEffect(() => cancel, [cancel]);

  const pause = () => {
    cancel();
    setStatus('idle');
  };

  const seek = at => {
    pause();
    setTime(at);
  };

  const play = async (record = false) => {
    if (!story || movieUrl || playRef.current || loadingClip) return;
    const start = record || time >= timeline.duration ? 0 : time;
    const run = {};
    playRef.current = run;
    setMessage('');
    setTime(start);
    setStatus(record ? 'exporting' : 'playing');
    const fail = reason => {
      if (playRef.current !== run) return;
      pause();
      setMessage(reason);
    };
    try {
      const context = soundOn ? audio.context() : null;
      if (soundOn && !context) throw new Error('Trình duyệt chưa hỗ trợ âm thanh. Hãy tắt tiếng và thử lại.');
      if (context?.state === 'suspended') await context.resume();
      if (playRef.current !== run) return;
      if (record && context) run.destination = context.createMediaStreamDestination();
      const stopAudio = await scheduleStoryAudio(context, { ...audio, enabled: soundOn }, timeline, start, run.destination);
      if (playRef.current !== run) {
        stopAudio();
        return;
      }
      run.stopAudio = stopAudio;
      draw(start);
      if (record) {
        run.stopRecorder = startMovieRecorder(canvasRef.current, run.destination, blob => {
          if (playRef.current !== run) return;
          playRef.current = null;
          setMovieUrl(URL.createObjectURL(blob));
          setStatus('idle');
        }, fail);
      }
      const origin = performance.now();
      let lastDraw = -1;
      const tick = now => {
        if (playRef.current !== run) return;
        const at = Math.min(timeline.duration, start + Math.max(0, now - origin) / 1000);
        if (at - lastDraw >= 1 / 32 || at >= timeline.duration) {
          draw(at);
          lastDraw = at;
          setTime(at);
        }
        if (at < timeline.duration) {
          run.frame = requestAnimationFrame(tick);
        } else if (record) {
          setStatus('finishing');
          run.stopAudio();
          run.stopRecorder(true);
        } else {
          pause();
        }
      };
      run.frame = requestAnimationFrame(tick);
    } catch (error) {
      fail(error.message || 'Không thể bắt đầu phát. Vui lòng thử lại.');
    }
  };

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden || !playRef.current || status === 'finishing') return;
      pause();
      if (exporting) setMessage('Đã hủy lần xuất vì tab bị ẩn. Hãy giữ tab này mở khi xuất video.');
    };
    const onKeyDown = event => {
      if (movieUrl) {
        if (event.key === 'Escape') setMovieUrl('');
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        if (exporting) pause();
        else if (theater) setTheater(false);
        else if (!loadingClip) onClose();
      } else if (event.code === 'Space' && !event.target.matches('input,select,button,textarea') && !exporting) {
        event.preventDefault();
        if (event.repeat) return;
        if (playing) pause();
        else play();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });

  const edit = patch => {
    const id = scene.panel.id;
    const scenes = { ...preferences.scenes, [id]: { ...preferences.scenes[id], ...patch } };
    const next = buildTimeline(stage.panels, scenes).scenes[scene.index];
    setTime(next.start + next.hold * 0.5);
    setCopied(false);
    setMovieUrl('');
    onChange({ ...preferences, scenes });
  };

  const applyToAll = () => {
    const scenes = { ...preferences.scenes };
    const values = { ...DEFAULT_SCENE, ...scenes[scene.panel.id] };
    delete values.clip;
    if (values.sound === 'custom') delete values.sound;
    for (const panel of stage.panels) {
      if (!panel.isBlank && !panel.isChannelIntro) {
        scenes[panel.id] = { ...scenes[panel.id], ...values };
      }
    }
    const next = buildTimeline(stage.panels, scenes).scenes[scene.index];
    setTime(next.start + next.hold / 2);
    setMovieUrl('');
    onChange({ ...preferences, scenes });
    setCopied(true);
  };

  const uploadClip = async file => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setMessage('Chọn tệp âm thanh dưới 15 MB cho mỗi cảnh.');
      return;
    }
    setLoadingClip(true);
    setMessage('');
    try {
      const key = 'fold-audio-' + crypto.randomUUID();
      const buffer = await file.arrayBuffer();
      await audio.context().decodeAudioData(buffer);
      await saveAudioClip(key, file);
      edit({ clip: { key, name: file.name }, sound: 'custom' });
    } catch {
      setMessage('Không lưu được âm thanh. Kiểm tra dung lượng hoặc thử tệp MP3, WAV.');
    } finally {
      setLoadingClip(false);
    }
  };

  const setFocus = event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const percent = n => Math.min(100, Math.max(0, Math.round(n * 100)));
    edit({
      focusX: event.detail ? percent((event.clientX - rect.left) / rect.width) : 50,
      focusY: event.detail ? percent((event.clientY - rect.top) / rect.height) : 50,
      zoom: Math.max(scene.zoom, 1.25),
    });
  };

  const progress = Math.round(100 * time / timeline.duration);
  return (
    <div className={'story-movie' + (theater ? ' theater' : '')} role="dialog" aria-modal="true" aria-label="Dựng Shorts">
      <header className="movie-head" inert={!!movieUrl}>
        <button type="button" onClick={onClose} disabled={exporting || loadingClip} aria-label="Về bàn gấp"><ArrowLeft size={18}/> <span>Về bàn gấp</span></button>
        <div><Film size={18}/> Dựng Shorts <small>1080 × 1920</small></div>
        {exporting
          ? <button type="button" onClick={pause}><X size={16}/> Hủy xuất · {progress}%</button>
          : <button type="button" className="movie-primary" disabled={!idle || !story || loadingClip || !canExport} onClick={() => play(true)}>
              <Download size={16}/> Xuất MP4
            </button>}
      </header>
      <div className="movie-workspace" inert={!!movieUrl}>
        <section className="movie-view">
          <div className="movie-screen">
            <div ref={backgroundRef} className="movie-particles">
              <StageAnimatedBackground effect={background.stageBgAnimatedEffect} settings={background.stageBgAnimatedSettings} />
            </div>
            <canvas width={WIDTH * 2} height={HEIGHT * 2} ref={canvasRef} aria-label="Bản xem trước 9:16" />
            {!story && !message && <p>Đang chuẩn bị ảnh…</p>}
            {exporting && <p role="status">{status === 'finishing' ? 'Đang đóng gói MP4…' : 'Đang xuất ' + progress + '% · Giữ tab này mở'}</p>}
          </div>
          <div className="movie-transport">
            <input aria-label="Tua video" type="range" min="0" max={timeline.duration} step="0.01" value={time}
              disabled={exporting || loadingClip} onChange={event => seek(Number(event.target.value))} />
            <div>
              <button type="button" aria-label="Về đầu" title="Về đầu" disabled={exporting || loadingClip} onClick={() => seek(0)}><RotateCcw size={16}/></button>
              <button type="button" className="movie-primary" disabled={exporting || !story || loadingClip} onClick={playing ? pause : () => play()}>
                {playing ? <Pause size={16}/> : <Play size={16}/>} {playing ? 'Tạm dừng' : 'Tự phát'}
              </button>
              <output>{formatTime(time)} / {formatTime(timeline.duration)}</output>
              <button type="button" aria-label={soundOn ? 'Tắt tiếng phim' : 'Bật tiếng phim'} disabled={!idle}
                title={soundOn ? 'Tắt tiếng phim' : 'Bật tiếng phim'} onClick={() => { setSoundOn(!soundOn); setMovieUrl(''); }}>
                {soundOn ? <Volume2 size={17}/> : <VolumeX size={17}/>}
              </button>
              <button type="button" aria-label={theater ? 'Thu nhỏ' : 'Phóng to bản xem trước'} disabled={exporting} onClick={() => setTheater(!theater)}>
                {theater ? <Minimize size={16}/> : <Maximize size={16}/>}
              </button>
            </div>
          </div>
          {message && <p className="movie-notice" role="alert">{message}</p>}
          {saveFailed && <p className="movie-notice" role="alert">Bộ nhớ trình duyệt đầy. Cài đặt mới chỉ dùng được trong phiên này.</p>}
          {!canExport && <p className="movie-notice">Để xuất MP4, mở bằng Chrome hoặc Edge trên máy tính.</p>}
        </section>

        <aside className="movie-inspector">
          <div className="movie-row">
            <h2>{sceneLabel(scene)}</h2>
            <button type="button" disabled={!idle || loadingClip} aria-pressed={preferences.hand}
              onClick={() => { setMovieUrl(''); onChange({ ...preferences, hand: !preferences.hand }); }}>
              <Hand size={15}/> {preferences.hand ? 'Hiện tay' : 'Ẩn tay'}
            </button>
          </div>
          <fieldset disabled={!idle || loadingClip}>
            <Slider label="Giữ ảnh" value={scene.hold} unit=" giây" min={0.2} max={12} step={0.1} onChange={hold => edit({ hold })} />
            {!last && <>
              <Menu label="Chuyển sang cảnh sau" value={scene.transition} items={TRANSITIONS} onChange={transition => edit({ transition })} />
              <Slider label="Thời gian chuyển" value={scene.turn} unit=" giây" min={0.2} max={2.5} step={0.1} onChange={turn => edit({ turn })} />
            </>}
            {!scene.panel.isBlank && <>
              <h3>Máy quay</h3>
              <Slider label="Phóng tới" value={scene.zoom} unit="×" min={1} max={2.5} step={0.05} onChange={zoom => edit({ zoom })} />
              {scene.panel.image && (
                <div className="movie-focus">
                  <button type="button" aria-label="Chọn điểm phóng to" style={{ aspectRatio: stage.style.aspect }} onClick={setFocus}>
                    <img src={scene.panel.image} alt="" draggable={false}/>
                    <i style={{ left: scene.focusX + '%', top: scene.focusY + '%' }}/>
                  </button>
                  <div>
                    <label>Điểm phóng to</label>
                    <span>Chạm vào chi tiết muốn nhấn mạnh.</span>
                    <button type="button" onClick={() => edit({ focusX: 50, focusY: 50 })}>Căn giữa</button>
                  </div>
                </div>
              )}
            </>}
            <Menu label="Hiệu ứng cảnh" value={scene.weather} items={WEATHER} onChange={weather => edit({ weather })} />
            <h3>Âm thanh</h3>
            <Menu label="Tiếng của cảnh" value={scene.sound}
              items={scene.clip ? { ...SOUNDS, custom: scene.clip.name } : SOUNDS}
              onChange={sound => edit({ sound })} />
            <div className="movie-row">
              <label className="movie-file">
                <Music2 size={14}/> {loadingClip ? 'Đang tải…' : scene.clip ? 'Đổi tệp tiếng' : 'Thêm tệp tiếng'}
                <input type="file" accept="audio/*" disabled={!idle || loadingClip}
                  onChange={event => { uploadClip(event.target.files[0]); event.target.value = ''; }} />
              </label>
              {scene.clip && <button type="button" onClick={() => edit({ clip: null, sound: 'auto' })}>Bỏ tệp</button>}
            </div>
            {scene.sound !== 'silent' && <Slider label="Âm lượng" unit="%" min={0} max={100} step={5}
              value={scene.volume} onChange={volume => edit({ volume })} />}
            {!scene.panel.isChannelIntro && !scene.panel.isBlank &&
              <button type="button" className="movie-apply" onClick={applyToAll} title="Giữ tệp tiếng riêng của từng cảnh">
                {copied && <Check size={14}/>} {copied ? 'Đã áp dụng cho các ảnh' : 'Áp dụng thiết lập cho mọi ảnh'}
              </button>}
          </fieldset>
        </aside>
        <nav className="movie-strip" ref={stripRef} aria-label="Các cảnh phim">
          {timeline.scenes.map(item => (
            <button type="button" key={item.panel.id} aria-current={item.index === scene.index ? 'true' : undefined}
              disabled={exporting || loadingClip} onClick={() => { setCopied(false); seek(item.start); }}>
              {item.panel.image ? <img src={item.panel.image} alt=""/> : <span className="movie-cover">{item.panel.isBlank ? '' : 'Aa'}</span>}
              <span>{sceneLabel(item)}<small>{(item.end - item.start).toFixed(1)} giây</small></span>
            </button>
          ))}
        </nav>
      </div>
      {movieUrl && (
        <div className="movie-result">
          <section>
            <div className="movie-row">
              <h2>Video đã sẵn sàng</h2>
              <button type="button" onClick={() => setMovieUrl('')} aria-label="Đóng video"><X size={17}/></button>
            </div>
            <video src={movieUrl} controls playsInline preload="metadata" />
            <a className="movie-primary" href={movieUrl} download="SpeedyFlip.mp4"><Download size={16}/> Tải MP4 về máy</a>
          </section>
        </div>
      )}
    </div>
  );
}
