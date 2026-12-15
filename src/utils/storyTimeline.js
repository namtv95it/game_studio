export const DEFAULT_SCENE = {
  hold: 2.4,
  turn: 0.6,
  transition: 'fold',
  zoom: 1,
  focusX: 50,
  focusY: 40,
  weather: 'none',
  sound: 'auto',
  volume: 80,
};

export const TRANSITIONS = {
  fold: 'Gấp xuống',
  pull: 'Kéo lên',
  book: 'Lật sang trái',
  open: 'Mở hai cánh',
  fade: 'Hòa tan',
};

export const WEATHER = {
  none: 'Không thêm',
  rain: 'Mưa rơi',
  snow: 'Tuyết rơi',
  light: 'Nắng xuyên qua',
};

export const SOUNDS = {
  auto: 'Theo thao tác gấp',
  silent: 'Im lặng',
  foldStart: 'Gấp giấy',
  foldMatch: 'Gập khớp',
  paperMove: 'Kéo giấy',
  mergeComplete: 'Hoàn tất',
};

export function buildTimeline(panels, settings) {
  let time = 0;
  const scenes = panels.map((panel, index) => {
    const scene = {
      ...DEFAULT_SCENE,
      hold: panel.isBlank ? 0.4 : panel.isChannelIntro ? 0.9 : DEFAULT_SCENE.hold,
      ...settings[panel.id],
    };
    const start = time;
    const turnStart = start + scene.hold;
    time = turnStart + (index === panels.length - 1 ? 0 : scene.turn);
    return { ...scene, panel, index, start, turnStart, end: time };
  });
  return { scenes, duration: time };
}

export function sceneAt(scenes, time) {
  return scenes.find(scene => time < scene.end) ?? scenes.at(-1);
}

export function formatTime(time) {
  const tenths = Math.round(time * 10);
  const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, '0');
  return Math.floor(tenths / 600) + ':' + seconds + '.' + tenths % 10;
}
