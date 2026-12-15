import { loadAudioClip } from './localImageStorage';

export async function scheduleStoryAudio(context, audio, timeline, offset, target) {
  if (!audio.enabled || !context) return () => {};
  const events = [];
  const add = (name, at, volume) => {
    if (audio.enabledMap[name]) events.push({ url: audio.sounds[name], at, volume });
  };
  for (const scene of timeline.scenes) {
    if (scene.end <= offset || scene.sound === 'silent') continue;
    const volume = scene.volume / 100;
    const last = scene.index === timeline.scenes.length - 1;
    if (scene.sound === 'custom' && scene.clip) {
      events.push({ key: scene.clip.key, at: scene.start, end: scene.end, volume });
    } else if (scene.sound === 'auto') {
      if (scene.index > 0) add(last ? 'mergeComplete' : 'foldMatch', scene.start, volume);
      if (!last && scene.transition !== 'fade') {
        add(scene.transition === 'pull' ? 'paperMove' : 'foldStart', scene.turnStart, volume);
      }
    } else if (audio.sounds[scene.sound]) {
      events.push({ url: audio.sounds[scene.sound], at: scene.start, volume });
    }
  }
  const buffers = await Promise.all(events.map(async event => {
    if (event.url) return audio.load(event.url);
    const clip = await loadAudioClip(event.key);
    if (!clip) throw new Error('Không tìm thấy tệp tiếng. Hãy chọn lại âm thanh của cảnh.');
    const audioBuf = await context.decodeAudioData(await clip.arrayBuffer());
    return { audioBuf, offset: 0, duration: audioBuf.duration };
  }));
  const sources = [];
  const startTime = context.currentTime;
  for (const [i, event] of events.entries()) {
    const sound = buffers[i];
    if (!sound || event.volume <= 0) continue;
    const skip = Math.max(0, offset - event.at);
    const duration = Math.min(sound.duration, (event.end ?? timeline.duration) - event.at) - skip;
    if (duration <= 0) continue;
    const when = startTime + Math.max(0, event.at - offset);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sound.audioBuf;
    source.connect(gain);
    gain.connect(target ?? context.destination);
    gain.gain.setValueAtTime(event.volume, when);
    gain.gain.setValueAtTime(event.volume, when + Math.max(0, duration - 0.025));
    gain.gain.linearRampToValueAtTime(0, when + duration);
    source.start(when, sound.offset + skip, duration);
    sources.push(source);
  }
  return () => {
    for (const source of sources) {
      source.stop();
      source.disconnect();
    }
  };
}

export function getMp4Type(withSound) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
  const types = withSound
    ? ['video/mp4;codecs=avc1.42002a,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2',
       'video/mp4;codecs=avc1,opus', 'video/mp4;codecs=vp9,opus']
    : ['video/mp4;codecs=avc1.42002a', 'video/mp4;codecs=avc1', 'video/mp4;codecs=vp9'];
  return types.find(type => MediaRecorder.isTypeSupported(type));
}

export function startMovieRecorder(canvas, destination, onResult, onError) {
  const mimeType = getMp4Type(Boolean(destination));
  if (!mimeType) throw new Error('Trình duyệt chưa hỗ trợ xuất MP4. Hãy mở bằng Chrome hoặc Edge trên máy tính.');
  const stream = canvas.captureStream(30);
  const closeStream = () => stream.getTracks().forEach(track => track.stop());
  if (destination) stream.addTrack(destination.stream.getAudioTracks()[0]);
  const chunks = [];
  let save = false;
  let recorder;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 9_000_000,
      audioBitsPerSecond: 160_000,
    });
    recorder.ondataavailable = ({ data }) => {
      if (data.size) chunks.push(data);
    };
    recorder.onerror = () => {
      save = false;
      closeStream();
      onError('Bộ mã hóa bị gián đoạn. Vui lòng thử xuất lại.');
    };
    recorder.onstop = () => {
      closeStream();
      if (!save) return;
      if (chunks.length === 0) {
        onError('Trình duyệt chưa tạo được dữ liệu video.');
        return;
      }
      onResult(new Blob(chunks, { type: 'video/mp4' }));
    };
    recorder.start(1000);
  } catch (error) {
    closeStream();
    throw error;
  }
  return (complete) => {
    save = complete;
    if (recorder.state !== 'inactive') recorder.stop();
  };
}
