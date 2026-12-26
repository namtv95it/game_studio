const marioAudioModules = import.meta.glob('../assets/sound/super-mario/*.mp3', {
  eager: true,
  import: 'default',
});

const TRACK_LABELS = {
  'Super Mario Bros (NES) Music - Overworld Theme': 'Overworld Theme (NES)',
  'Super Mario Bros. Theme Song': 'Theme Song (Classic)',
  'Overworld Theme - Super Mario- World': 'Overworld (Super Mario World)',
  'Super Mario Bros. Underground Theme': 'Underground Theme',
  'Super Mario Bros. - Castle Theme': 'Castle Theme (Boss)',
  'Super Mario Bros. - HURRY (Overworld Theme)': 'Hurry! Overworld',
  'Super Mario Bros. - HURRY (Underground Theme)': 'Hurry! Underground',
  'Super Mario Bros (NES) Music - Level Clear': 'Level Clear (Thắng)',
  'World Clear - Super Mario Bros. Soundtrack': 'World Clear (Thắng lớn)',
  'SUPER MARIO - game over - sound effect': 'Game Over (Thua)',
  'Super Mario Bros - Fireball': 'Fireball (Đánh Boss)',
};

const SFX_IDS = new Set([
  'Super Mario Bros (NES) Music - Level Clear',
  'World Clear - Super Mario Bros. Soundtrack',
  'SUPER MARIO - game over - sound effect',
  'Super Mario Bros - Fireball',
]);

export const MARIO_AUDIO_BY_ID = Object.fromEntries(
  Object.entries(marioAudioModules).map(([fp, url]) => {
    const id = fp.split('/').pop().replace(/\.mp3$/i, '');
    return [id, url];
  })
);

export const MARIO_BGM_TRACKS = Object.entries(MARIO_AUDIO_BY_ID)
  .filter(([id]) => !SFX_IDS.has(id))
  .map(([id, url]) => ({
    id,
    label: TRACK_LABELS[id] || id,
    url,
  }));

export const DEFAULT_MARIO_BGM_ID =
  MARIO_AUDIO_BY_ID['Super Mario Bros (NES) Music - Overworld Theme']
    ? 'Super Mario Bros (NES) Music - Overworld Theme'
    : MARIO_BGM_TRACKS[0]?.id || '';

export const MARIO_LEVEL_CLEAR_URL =
  MARIO_AUDIO_BY_ID['Super Mario Bros (NES) Music - Level Clear'] || null;

export const MARIO_GAME_OVER_URL =
  MARIO_AUDIO_BY_ID['SUPER MARIO - game over - sound effect'] || null;

export const MARIO_FIREBALL_URL =
  MARIO_AUDIO_BY_ID['Super Mario Bros - Fireball'] || null;

export const MARIO_HURRY_OVERWORLD_ID =
  'Super Mario Bros. - HURRY (Overworld Theme)';

export const MARIO_HURRY_UNDERGROUND_ID =
  'Super Mario Bros. - HURRY (Underground Theme)';

export function playMarioClip(url, volume = 0.7) {
  if (!url) return null;
  try {
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume));
    audio.play().catch(() => {});
    return audio;
  } catch {
    return null;
  }
}

let sharedAudioCtx = null;
function getAudioCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleSquareNotes(notes, gainPeak = 0.14) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const base = ctx.currentTime + 0.01;
  notes.forEach(({ freq, endFreq, start, dur, type = 'square', gain = gainPeak }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, base + start);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), base + start + dur);
    }
    g.gain.setValueAtTime(0.0001, base + start);
    g.gain.linearRampToValueAtTime(gain, base + start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, base + start + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(base + start);
    osc.stop(base + start + dur + 0.02);
  });
}

// +Lv: Super Mario Power-Up rising arpeggio
export function playMarioLevelUpSound() {
  const freqs = [523.25, 392.0, 523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
  const notes = freqs.map((freq, idx) => ({
    freq,
    start: idx * 0.048,
    dur: idx === freqs.length - 1 ? 0.14 : 0.055,
    type: 'square',
    gain: 0.12,
  }));
  scheduleSquareNotes(notes);
}

// +HP: Super Mario 1-Up bright chime
export function playMarioHealSound() {
  const seq = [659.25, 783.99, 1318.51, 1046.5, 1174.66, 1567.98];
  const notes = seq.map((freq, idx) => ({
    freq,
    start: idx * 0.075,
    dur: idx === seq.length - 1 ? 0.18 : 0.08,
    type: 'square',
    gain: 0.13,
  }));
  scheduleSquareNotes(notes);
}

// -Lv: Super Mario Pipe / Shrink descending steps
export function playMarioLoseLevelSound() {
  scheduleSquareNotes([
    { freq: 587.33, endFreq: 392.0, start: 0, dur: 0.09, type: 'sawtooth', gain: 0.13 },
    { freq: 440.0, endFreq: 261.63, start: 0.095, dur: 0.09, type: 'sawtooth', gain: 0.13 },
    { freq: 329.63, endFreq: 164.81, start: 0.19, dur: 0.14, type: 'sawtooth', gain: 0.12 },
  ]);
}

// -HP: Super Mario Damage / Hit thud
export function playMarioLoseHeartSound() {
  scheduleSquareNotes([
    { freq: 310, endFreq: 110, start: 0, dur: 0.12, type: 'sawtooth', gain: 0.16 },
    { freq: 180, endFreq: 75, start: 0.08, dur: 0.18, type: 'triangle', gain: 0.2 },
  ]);
}

// Boss battle: play Fireball SFX 3 times during the 920ms dust-cloud fight
export function playMarioBossBattleSound(volume = 0.75) {
  if (!MARIO_FIREBALL_URL) return;
  [0, 260, 520].forEach((delayMs) => {
    setTimeout(() => {
      playMarioClip(MARIO_FIREBALL_URL, volume);
    }, delayMs);
  });
}

// Intro Wave 0: Traps & rewards appear together (Power-Up Appears style)
export function playMarioIntroItemsSound() {
  scheduleSquareNotes([
    { freq: 330, endFreq: 440, start: 0, dur: 0.06, type: 'square', gain: 0.1 },
    { freq: 440, endFreq: 587, start: 0.055, dur: 0.06, type: 'square', gain: 0.11 },
    { freq: 587, endFreq: 784, start: 0.11, dur: 0.07, type: 'square', gain: 0.11 },
    { freq: 784, endFreq: 1046, start: 0.175, dur: 0.1, type: 'square', gain: 0.12 },
  ]);
}

// Intro Wave 1: Rescue target appears (bright Mario jump/sprout chirp)
export function playMarioIntroRescueSound() {
  scheduleSquareNotes([
    { freq: 523.25, endFreq: 987.77, start: 0, dur: 0.14, type: 'square', gain: 0.11 },
    { freq: 1174.66, start: 0.11, dur: 0.09, type: 'triangle', gain: 0.12 },
  ]);
}

// Intro Wave 2: Boss appears (heavy Thwomp / Boss stomp)
export function playMarioIntroBossSound() {
  scheduleSquareNotes([
    { freq: 160, endFreq: 52, start: 0, dur: 0.24, type: 'sawtooth', gain: 0.16 },
    { freq: 110, endFreq: 45, start: 0.02, dur: 0.26, type: 'triangle', gain: 0.22 },
  ]);
}

// Dialogue bubble pop-in (distinct pitch per speaker)
export function playMarioDialogueBlip(speaker = 'hero') {
  if (speaker === 'boss') {
    scheduleSquareNotes([
      { freq: 240, endFreq: 185, start: 0, dur: 0.08, type: 'sawtooth', gain: 0.1 },
    ]);
  } else if (speaker === 'rescue') {
    scheduleSquareNotes([
      { freq: 880, endFreq: 1244, start: 0, dur: 0.08, type: 'square', gain: 0.09 },
    ]);
  } else {
    scheduleSquareNotes([
      { freq: 587, endFreq: 880, start: 0, dur: 0.08, type: 'square', gain: 0.095 },
    ]);
  }
}
